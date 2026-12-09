/* Products, stock, offers and photos in Supabase.
 *
 * Load after auth.js. Call YaoCatalogue.sync() after YaoAuth.init():
 *  - Customer website: reads get_catalogue(): the price of a carton and of a
 *    bottle, in stock yes/no, offers and photos. Basket prices come from
 *    quote(), so the wholesale price, the wholesale threshold and stock
 *    levels never reach the website.
 *  - Company web app: reads the full products, offers and settings tables.
 *    Stock changes (new stock, counts, bottles per carton) go to the server
 *    functions, which log them against the signed-in user. Stock is counted
 *    in bottles (cartons while the bottles per carton are not known).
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
      id: r.id, cat: r.cat, sub: r.sub, name: r.name, pack: r.pack, perCarton: r.per_carton || null,
      r: r.price != null ? Number(r.price) : null, w: null, bottlePrice: r.bottle_price != null ? Number(r.bottle_price) : null,
      stock: r.in_stock ? 999999 : 0, threshold: 0, // the real number stays on the server
      photos: r.photos || [], photo: (r.photos || [])[0] || null,
      offer: r.offer_price != null ? { price: Number(r.offer_price), bottlePrice: r.offer_bottle_price != null ? Number(r.offer_bottle_price) : null, label: r.offer_label, ends: r.offer_ends } : null,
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
      bottle: r.bottle, bottlePrice: r.bottle_price != null ? Number(r.bottle_price) : null, perCarton: r.per_carton || null,
      check: r.price_check, photos: r.photos || [], photo: (r.photos || [])[0] || null,
      stock: r.stock, threshold: r.threshold, active: r.active,
    }));
    db.offers = err(offers).map((o) => ({ id: o.id, productId: o.product_id, price: Number(o.offer_price), label: o.label, starts: o.starts_on, ends: o.ends_on, active: o.active, createdBy: o.created_by, created: o.created_at }));
    const st = err(settings);
    if (st) Object.assign(db.settings, { wholesaleMinCartons: st.wholesale_min, defaultThreshold: st.default_threshold, warehouseAddress: st.warehouse_address, warehouseLat: st.warehouse_lat, warehouseLng: st.warehouse_lng });
    S.refreshOffers(db);
    // low-stock alerts follow the shared stock figures
    db.alerts = db.alerts.filter((a) => a.resolved || (old[a.productId] && db.products.find((p) => p.id === a.productId)));
    db.products.forEach((p) => {
      const open = db.alerts.find((a) => a.productId === p.id && !a.resolved);
      if (p.stock <= p.threshold * (p.perCarton || 1)) { if (open) { open.qty = p.stock; open.level = p.stock === 0 ? "Out of stock" : "Low stock"; } else db.alerts.unshift({ id: S.uid("A"), productId: p.id, level: p.stock === 0 ? "Out of stock" : "Low stock", qty: p.stock, created: new Date().toISOString(), resolved: false }); }
      else if (open) { open.resolved = true; open.resolvedAt = new Date().toISOString(); }
    });
    S.save(db); return { mode: "supabase", products: db.products.length };
  }

  // ---------- company: stock changes go to the server ----------
  // units = bottles (cartons while the bottles per carton are not known).
  async function restock(productId, units, userId, ref) {
    if (!on()) return S.restock(productId, units, userId, ref);
    const done = err(await sb().rpc("restock", { p_product: productId, p_units: units, p_ref: ref || null })) || [];
    await syncCompany(); if (window.YaoOrders) await window.YaoOrders.sync();
    return { product: S.product(productId), fulfilled: done.map((d) => ({ id: d.preorder, orderId: d.order })) };
  }
  async function countStock(productId, newUnits, userId, reason) {
    if (!on()) return S.adjustStock(productId, newUnits, userId, reason);
    const p = S.product(productId);
    err(await sb().rpc("adjust_stock", { p_product: productId, p_change: newUnits - p.stock, p_reason: "Count correction", p_ref: reason || null }));
    await syncCompany(); return S.product(productId);
  }
  async function setPerCarton(productId, n, userId) {
    if (!on()) return S.setPerCarton(productId, n, userId);
    err(await sb().rpc("set_per_carton", { p_product: productId, p_per_carton: n ? Number(n) : null }));
    await syncCompany(); return S.product(productId);
  }
  const flushed = () => Promise.resolve();

  // ---------- company: products, offers, photos, rules ----------
  async function updateProduct(id, patch, userId) {
    const p = S.updateProduct(id, patch, userId);
    if (!on()) return p;
    const row = {}; const map = { name: "name", pack: "pack", cat: "cat", sub: "sub", w: "wholesale", r: "retail", bottlePrice: "bottle_price", check: "price_check", threshold: "threshold" };
    Object.keys(map).forEach((k) => { if (k in patch) row[map[k]] = patch[k] === "" ? null : patch[k]; });
    row.updated_at = new Date().toISOString();
    err(await sb().from("products").update(row).eq("id", id));
    return p;
  }
  async function addProduct(info, userId) {
    if (!on()) return S.addProduct(info, userId);
    const db = S.load(); const id = "P" + String(Math.max(0, ...db.products.map((x) => parseInt(String(x.id).slice(1), 10) || 0)) + 1).padStart(3, "0");
    err(await sb().from("products").insert({ id, cat: info.cat, sub: info.sub || "", name: info.name, pack: info.pack || "", wholesale: info.w, retail: info.r, bottle_price: info.bottlePrice != null ? info.bottlePrice : null,
      per_carton: info.perCarton || null, threshold: info.threshold != null ? info.threshold : db.settings.defaultThreshold, photos: [] }));
    if (info.stock) err(await sb().rpc("restock", { p_product: id, p_units: info.stock, p_ref: "Opening stock" }));
    await syncCompany(); return S.product(id);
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
  function shrink(file, max) {
    max = max || 1200;
    return new Promise((resolve, reject) => {
      const img = new Image(); const url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement("canvas");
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

  // ---------- prices and stock for a basket ----------
  // items: [{ productId, qty, per: "carton" | "bottle" }] → [{ productId, qty, per, unit, subtotal, available }]
  async function quote(items) {
    if (!on()) return S.priceLines(items).map((l, i) => ({ productId: l.productId, qty: l.qty, per: l.per, unit: l.unit, subtotal: l.subtotal, available: l.available && !!l.unit, priced: !!l.unit }));
    const rows = err(await sb().rpc("quote", { p_items: items.map((i) => ({ id: i.productId, qty: i.qty, per: i.per || "carton" })) }));
    return items.map((it, i) => { const r = rows[i] || {}; return { productId: it.productId, qty: it.qty, per: it.per || "carton", unit: Number(r.unit_price) || 0, subtotal: Number(r.subtotal) || 0, available: !!r.available && r.unit_price != null, priced: r.unit_price != null }; });
  }
  async function saveWarehouse(address, lat, lng) {
    const db = S.load(); Object.assign(db.settings, { warehouseAddress: address, warehouseLat: lat, warehouseLng: lng }); S.save(db);
    if (on()) err(await sb().from("settings").update({ warehouse_address: address, warehouse_lat: lat, warehouse_lng: lng, updated_at: new Date().toISOString() }).eq("id", 1));
  }

  window.YaoCatalogue = {
    get online() { return on(); }, sync, quote, flushed, restock, countStock, setPerCarton, saveWarehouse,
    updateProduct, addProduct, addOffer, endOffer, saveRules, setPhotos, uploadPhoto, shrink,
    onMessage: (f) => listeners.push(f),
  };
})();
