/* Products, stock, offers and photos in Supabase.
 *
 * Load after auth.js. Call YaoCatalogue.sync() after YaoAuth.init():
 *  - Customer website: reads get_catalogue(), which has one price per carton,
 *    in stock yes/no, offers and photos. Basket prices come from quote(), so
 *    the wholesale price, the wholesale threshold and stock levels never
 *    reach the website. Online orders take stock with reserve_stock().
 *  - Company web app: reads the full products, offers and settings tables.
 *    Every local stock movement (restock, count, order, cancellation) is sent
 *    to adjust_stock(), which logs it against the signed-in user.
 * Without Supabase everything falls back to the local demo data.
 */
(function () {
  "use strict";
  const S = window.YaoStore, A = window.YaoAuth;
  const on = () => !!(A && A.enabled && A.client());
  const sb = () => A.client();
  let app = null;
  const err = (res) => { if (res.error) throw new Error(res.error.message.replace(/^.*?: /, "")); return res.data; };
  const listeners = [];
  const emit = (msg) => listeners.forEach((f) => f(msg));

  // ---------- read ----------
  async function sync(which) {
    app = which || app;
    if (!on()) { const db = S.load(); S.refreshOffers(db); S.save(db); return { mode: "local" }; }
    try { return app === "company" ? await syncCompany() : await syncWebsite(); }
    catch (e) { console.warn("Catalogue not loaded from Supabase:", e.message); return { mode: "offline", error: e.message }; }
  }

  async function syncWebsite() {
    const rows = err(await sb().rpc("get_catalogue"));
    const db = S.load();
    db.products = rows.map((r) => ({
      id: r.id, cat: r.cat, sub: r.sub, name: r.name, pack: r.pack,
      r: r.price != null ? Number(r.price) : null, w: null,
      stock: r.in_stock ? 999999 : 0, threshold: 0, // the real number stays on the server
      photos: r.photos || [], photo: (r.photos || [])[0] || null,
      offer: r.offer_price != null ? { price: Number(r.offer_price), label: r.offer_label, ends: r.offer_ends } : null,
    }));
    S.save(db); return { mode: "supabase", products: rows.length };
  }

  async function syncCompany() {
    if (!S.currentUser("staff")) return { mode: "supabase" };
    const [prods, offers, settings] = await Promise.all([
      sb().from("products").select("*").order("id").range(0, 4999),
      sb().from("offers").select("*").eq("active", true),
      sb().from("settings").select("*").eq("id", 1).maybeSingle(),
    ]);
    const db = S.load();
    const old = Object.fromEntries(db.products.map((p) => [p.id, p]));
    db.products = err(prods).map((r) => Object.assign(old[r.id] || {}, {
      id: r.id, cat: r.cat, sub: r.sub, name: r.name, pack: r.pack,
      w: r.wholesale != null ? Number(r.wholesale) : null, r: r.retail != null ? Number(r.retail) : null,
      bottle: r.bottle, check: r.price_check, photos: r.photos || [], photo: (r.photos || [])[0] || null,
      stock: r.stock, threshold: r.threshold, active: r.active,
    }));
    db.offers = err(offers).map((o) => ({ id: o.id, productId: o.product_id, price: Number(o.offer_price), label: o.label, starts: o.starts_on, ends: o.ends_on, active: o.active, createdBy: o.created_by, created: o.created_at }));
    const st = err(settings);
    if (st) { db.settings.wholesaleMinCartons = st.wholesale_min; db.settings.defaultThreshold = st.default_threshold; }
    S.refreshOffers(db);
    // low-stock alerts follow the shared stock figures
    db.alerts = db.alerts.filter((a) => a.resolved || (old[a.productId] && db.products.find((p) => p.id === a.productId)));
    db.products.forEach((p) => {
      const open = db.alerts.find((a) => a.productId === p.id && !a.resolved);
      if (p.stock <= p.threshold) { if (open) { open.qty = p.stock; open.level = p.stock === 0 ? "Out of stock" : "Low stock"; } else db.alerts.unshift({ id: S.uid("A"), productId: p.id, level: p.stock === 0 ? "Out of stock" : "Low stock", qty: p.stock, created: new Date().toISOString(), resolved: false }); }
      else if (open) { open.resolved = true; open.resolvedAt = new Date().toISOString(); }
    });
    S.save(db); return { mode: "supabase", products: db.products.length };
  }

  // ---------- company: stock changes go to the server ----------
  let queue = Promise.resolve();
  function pushStock(m) {
    if (!on() || app !== "company") return;
    queue = queue.then(async () => {
      const res = await sb().rpc("adjust_stock", { p_product: m.productId, p_change: m.delta, p_reason: m.type, p_ref: m.ref });
      if (res.error) { emit("Stock change not saved online: " + res.error.message + ". Refreshing stock…"); await syncCompany(); }
    }).catch(() => {});
  }
  S.hooks.onStock = pushStock;
  const flushed = () => queue;

  // ---------- company: products, offers, photos, rules ----------
  async function updateProduct(id, patch, userId) {
    const p = S.updateProduct(id, patch, userId);
    if (!on()) return p;
    const row = {}; const map = { name: "name", pack: "pack", cat: "cat", sub: "sub", w: "wholesale", r: "retail", check: "price_check", threshold: "threshold" };
    Object.keys(map).forEach((k) => { if (k in patch) row[map[k]] = patch[k] === "" ? null : patch[k]; });
    row.updated_at = new Date().toISOString();
    err(await sb().from("products").update(row).eq("id", id));
    return p;
  }
  async function addProduct(info, userId) {
    const p = S.addProduct(info, userId);
    if (!on()) return p;
    err(await sb().from("products").insert({ id: p.id, cat: p.cat, sub: p.sub || "", name: p.name, pack: p.pack || "", wholesale: p.w, retail: p.r, threshold: p.threshold, photos: [] }));
    if (p.stock) await sb().rpc("adjust_stock", { p_product: p.id, p_change: p.stock, p_reason: "Opening stock", p_ref: null });
    return p;
  }
  async function addOffer(info, userId) {
    if (!on()) return S.addOffer(info, userId);
    const price = Number(info.price); if (!(price > 0)) throw new Error("Enter the offer price per carton.");
    const uid = (await sb().auth.getUser()).data.user.id;
    err(await sb().from("offers").insert({ product_id: info.productId, offer_price: price, label: (info.label || "Offer").trim() || "Offer", starts_on: info.starts || undefined, ends_on: info.ends || null, created_by: uid }));
    await syncCompany();
  }
  async function endOffer(id) {
    if (!on()) return S.endOffer(id);
    err(await sb().from("offers").update({ active: false }).eq("id", id));
    await syncCompany();
  }
  async function saveRules(wholesaleMin, defaultThreshold) {
    const db = S.load(); db.settings.wholesaleMinCartons = wholesaleMin; db.settings.defaultThreshold = defaultThreshold; S.save(db);
    if (on()) err(await sb().from("settings").update({ wholesale_min: wholesaleMin, default_threshold: defaultThreshold, updated_at: new Date().toISOString() }).eq("id", 1));
  }
  async function setPhotos(productId, photos) {
    const db = S.load(); const p = db.products.find((x) => x.id === productId);
    const removed = (p.photos || []).filter((x) => !photos.includes(x));
    p.photos = photos; p.photo = photos[0] || null; S.save(db);
    if (!on()) return;
    err(await sb().rpc("set_product_photos", { p_product: productId, p_photos: photos.map(String) }));
    // delete files that were uploaded here and are no longer used
    const mark = "/object/public/product-photos/";
    const paths = removed.map(String).filter((x) => x.includes(mark)).map((x) => decodeURIComponent(x.split(mark)[1]));
    if (paths.length) await sb().storage.from("product-photos").remove(paths);
  }
  // Resize in the browser (max 1200 px, JPEG) before uploading.
  function shrink(file) {
    return new Promise((resolve, reject) => {
      const img = new Image(); const url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, 1200 / Math.max(img.width, img.height)); const c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        c.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not read the image."))), "image/jpeg", 0.85);
      };
      img.onerror = () => reject(new Error("That file is not a picture we can use (use JPG, PNG or WebP).")); img.src = url;
    });
  }
  async function uploadPhoto(productId, file) {
    if (!/^image\//.test(file.type)) throw new Error("Choose a photo (JPG, PNG or WebP).");
    const blob = await shrink(file);
    const p = S.product(productId); const photos = (p.photos && p.photos.length ? p.photos : p.photo ? [p.photo] : []).slice();
    if (!on()) {
      const dataUrl = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
      photos.unshift(dataUrl); await setPhotos(productId, photos); return; // demo mode: kept in this browser only
    }
    const path = `${productId}/${Date.now()}.jpg`;
    err(await sb().storage.from("product-photos").upload(path, blob, { contentType: "image/jpeg", upsert: false }));
    const url = sb().storage.from("product-photos").getPublicUrl(path).data.publicUrl;
    photos.unshift(url); await setPhotos(productId, photos);
  }

  // ---------- website: prices and stock for a basket ----------
  async function quote(items) {
    if (!on()) {
      const db = S.load();
      return items.map(({ productId, qty }) => { const p = S.product(productId); const l = S.lineFor(p, qty); return { productId, qty, unit: l.unit, subtotal: l.subtotal, available: qty <= p.stock }; });
    }
    const rows = err(await sb().rpc("quote", { p_items: items.map((i) => ({ id: i.productId, qty: i.qty })) }));
    return items.map(({ productId, qty }) => { const r = rows.find((x) => x.product_id === productId && x.qty === qty) || rows.find((x) => x.product_id === productId); return { productId, qty, unit: Number(r.unit_price), subtotal: Number(r.subtotal), available: r.available }; });
  }
  async function reserve(items) {
    if (!on()) return null;
    const ref = "WEB-" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
    err(await sb().rpc("reserve_stock", { p_items: items.map((i) => ({ id: i.productId, qty: i.qty })), p_ref: ref }));
    return ref;
  }
  async function release(ref) { if (on() && ref) err(await sb().rpc("release_stock", { p_ref: ref })); }

  window.YaoCatalogue = {
    get online() { return on(); }, sync, quote, reserve, release, flushed,
    updateProduct, addProduct, addOffer, endOffer, saveRules, setPhotos, uploadPhoto,
    onMessage: (f) => listeners.push(f),
  };
})();
