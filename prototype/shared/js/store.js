/* Yao Consult prototype — shared data store and business rules.
 *
 * Everything is kept in the browser (localStorage) so the customer website
 * and the company web app share one "database" during a demo. In the real
 * system these functions become the service layer of the REST API
 * (OrderService, StockService, PreOrderService, PaymentService,
 * DeliveryService, AlertService, AuthService) over a MySQL database.
 */
(function () {
  "use strict";
  const KEY = "yao-proto-db-v2"; // v2: stock in bottles, drivers and deliveries
  const SESSION_KEYS = { customer: "yao-session-customer", staff: "yao-session-staff" };

  // ---------- helpers ----------
  const nowISO = () => new Date().toISOString();
  const uid = (prefix) => prefix + Math.random().toString(36).slice(2, 8).toUpperCase();
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const fmt = (n) => (n == null ? "—" : "GH₵ " + Number(n).toLocaleString("en-GH", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // ---------- cartons and bottles ----------
  // p.perCarton = bottles (or cans) per carton; null = not known yet, so the
  // product is sold by the carton only and its stock is counted in cartons.
  const perCarton = (p) => (p && p.perCarton) || null;
  const unitsOf = (p, qty, per) => qty * (per === "bottle" ? 1 : perCarton(p) || 1);
  const plural = (n, one, many) => n + " " + (n === 1 ? one : many);
  function stockText(p, units) {
    const u = units == null ? p.stock : units; const n = perCarton(p);
    if (!n) return plural(u, "ctn", "ctn");
    const c = Math.floor(u / n), b = u % n;
    return b ? `${c} ctn + ${b} btl` : `${c} ctn`;
  }
  const qtyText = (qty, per) => plural(qty, per === "bottle" ? "bottle" : "carton", per === "bottle" ? "bottles" : "cartons");
  const PACK_RE = /^\s*(\d+)\s*[*xX×]/;
  const dt = (iso) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");

  async function hash(password, salt) {
    // NFR1: passwords are never stored in plain text (salted SHA-256 here;
    // the production API should use bcrypt or Argon2).
    const data = new TextEncoder().encode(salt + ":" + password);
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest("SHA-256", data);
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
    }
    let h = 0; for (const b of data) h = (h * 31 + b) >>> 0; return "x" + h.toString(16); // file:// fallback
  }

  // ---------- seed ----------
  const VEHICLES = [
    ["GT 4521-24", "Isuzu NPR truck"], ["GT 7810-23", "Isuzu NPR truck"], ["GR 2290-22", "Tata 709 truck"],
    ["GR 6612-24", "Tata 709 truck"], ["GW 1188-23", "Mitsubishi Canter"], ["GW 3045-25", "Mitsubishi Canter"],
    ["GT 9902-22", "Hyundai HD72 truck"], ["GN 5521-24", "Hyundai HD72 truck"], ["GR 7734-23", "Kia K2700 pickup"],
    ["GT 1450-25", "Kia K2700 pickup"], ["GW 8820-24", "Toyota Hilux pickup"], ["GN 3318-22", "Toyota Hilux pickup"],
    ["GR 9001-25", "Isuzu FVR truck"], ["GT 6677-23", "Isuzu FVR truck"], ["GW 2201-24", "Nissan Cabstar"],
  ].map(([reg, desc], i) => ({ id: "V" + String(i + 1).padStart(2, "0"), reg, desc }));

  async function seed() {
    const products = clone(window.YAO_PRODUCTS).map((p) => {
      const m = String(p.pack || "").match(PACK_RE); const n = m && +m[1] >= 1 && +m[1] <= 1000 ? +m[1] : null;
      const b = n && /^\s*[0-9][0-9,]*(\.[0-9]+)?\s*$/.test(String(p.bottle || "")) ? Number(String(p.bottle).replace(/,/g, "")) : null;
      return Object.assign(p, { perCarton: n, bottlePrice: b, stock: p.stock * (n || 1) });
    });
    const pById = Object.fromEntries(products.map((p) => [p.id, p]));
    const salt = () => Math.random().toString(36).slice(2, 10);
    const mkUser = async (u, pw) => { const s = salt(); return Object.assign({ id: uid("U"), salt: s, hash: await hash(pw, s), active: true, created: nowISO() }, u); };
    const users = [
      await mkUser({ type: "staff", role: "admin", name: "Yaw Owusu", email: "admin@yao.demo", phone: "0244099138" }, "admin123"),
      await mkUser({ type: "staff", role: "staff", name: "Ama Kusi", email: "staff@yao.demo", phone: "0201112233" }, "staff123"),
      await mkUser({ type: "staff", role: "driver", name: "Kwame Asare", email: "driver@yao.demo", phone: "0557778899" }, "driver123"),
      await mkUser({ type: "staff", role: "driver", name: "Yaw Boateng", email: "driver2@yao.demo", phone: "0541234567" }, "driver123"),
      await mkUser({ type: "customer", name: "Kofi Mensah", business: "Kofi's Cold Store, Madina", email: "kofi@example.com", phone: "0249876543", address: "Madina Zongo Junction, Accra" }, "demo1234"),
    ];
    const db = {
      version: 1, created: nowISO(),
      settings: { wholesaleMinCartons: 4, defaultThreshold: 80, openingHours: "8:00 am – 6:30 pm", phone: "0244 099 138", warehouseAddress: "Main Warehouse, Tantra Hills, Accra", warehouseLat: null, warehouseLng: null },
      products, users, vehicles: VEHICLES, drivers: [], presence: {}, offers: [], orders: [], preorders: [], movements: [], alerts: [], notifications: [],
    };
    // A few historic orders so dashboards are not empty.
    const kofi = users[4], ama = users[1], kwame = users[2], yaw = users[3];
    db.drivers = [{ id: kwame.id, vehicleId: "V01", photo: null }, { id: yaw.id, vehicleId: "V05", photo: null }];
    const find = (re) => products.find((p) => re.test(p.name) && p.w);
    const mk = (cust, src, items, fulfil, method, status, payStatus, hoursAgo, extra) => {
      const created = new Date(Date.now() - hoursAgo * 3600e3).toISOString();
      const lines = items.map(([p, q]) => lineFor(db, p, q, "carton"));
      const o = Object.assign({ id: "YC-" + (1840 + db.orders.length), customerId: cust ? cust.id : null, customerName: cust ? (cust.business || cust.name) : extra.walkIn, phone: cust ? cust.phone : extra.phone, source: src, createdBy: src === "Online" ? null : ama.id, lines, total: lines.reduce((s, l) => s + l.subtotal, 0), orderType: orderType(lines), fulfilment: fulfil, address: fulfil === "Delivery" ? (extra && extra.address) || (cust && cust.address) : null, payment: { method, status: payStatus, clearedAt: payStatus === "Cleared" || payStatus === "Paid" ? created : null }, status, created }, extra || {});
      db.orders.push(o);
      return o;
    };
    const hen = find(/^Hennessy VS$/i), moet = find(/Moet Nectar Rose/i), malta = find(/MALTA GUINNESS \(GH\)/i), verna = find(/Verna Water/i), jw = find(/JW Black Label/i), coke = find(/Coke\/fante\/sprite Pet/i), belaire = find(/Belaire Rare Rose/i), guin = find(/GUINNESS Stout CAN/i);
    mk(kofi, "Online", [[malta, 10], [verna, 20], [coke, 6]], "Delivery", "MoMo", "Out for delivery", "Paid", 3);
    mk(null, "Phone", [[hen, 2], [moet, 1]], "Pickup", "Bank cheque", "Awaiting payment", "Pending clearance", 20, { walkIn: "Osu Lounge & Bar", phone: "0302775511" });
    mk(null, "Walk-in", [[guin, 5], [jw, 2]], "Pickup", "Cash", "Collected", "Paid", 26, { walkIn: "Walk-in customer", phone: "" });
    mk(kofi, "Online", [[belaire, 4]], "Delivery", "Bank transfer", "Delivered", "Paid", 50);
    mk(null, "Phone", [[malta, 40], [verna, 60]], "Delivery", "Bank cheque", "Awaiting payment", "Pending clearance", 6, { walkIn: "Tema Community 1 Supermarket", phone: "0244551122", address: "Community 1, Tema" });
    const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();
    db.orders[3].delivery = { id: "D1", vehicleId: "V03", driverId: kwame.id, status: "Delivered", assignedAt: ago(49), respondedAt: ago(48.9), startedAt: ago(48), deliveredAt: ago(46), lat: 5.6806, lng: -0.1657, note: "Madina Zongo Junction, Accra", receivedBy: "Kofi" };
    db.orders[0].delivery = { id: "D2", vehicleId: "V01", driverId: kwame.id, status: "On the way", assignedAt: ago(2.5), respondedAt: ago(2.4), startedAt: ago(2), deliveredAt: null };
    Object.assign(db.orders[0], { lat: 5.6806, lng: -0.1657, landmark: "Opposite the Zongo Junction mosque" });
    db.orders[3].deliveries = [db.orders[3].delivery]; db.orders[0].deliveries = [db.orders[0].delivery];
    // Pending pre-orders for out-of-stock products.
    const oos = products.filter((p) => p.stock === 0 && p.w).slice(0, 3);
    oos.forEach((p, i) => db.preorders.push({ id: "PO-" + (301 + i), customerId: i === 0 ? kofi.id : null, customerName: i === 0 ? kofi.business : ["Labadi Beach Events", "East Legon Wines"][i - 1], phone: i === 0 ? kofi.phone : "0240000000", productId: p.id, qty: [3, 6, 2][i], per: "carton", status: "Pending", created: new Date(Date.now() - (i + 1) * 26 * 3600e3).toISOString() }));
    // Alerts for products already at/below threshold.
    products.filter((p) => p.stock <= p.threshold * (p.perCarton || 1)).forEach((p) => db.alerts.push({ id: uid("A"), productId: p.id, level: p.stock === 0 ? "Out of stock" : "Low stock", qty: p.stock, created: db.created, resolved: false }));
    save(db);
    return db;
  }

  // Other layers (catalogue.js) listen to stock changes here.
  const hooks = {};

  // ---------- persistence ----------
  let cache = null;
  function load() { if (cache) return cache; try { cache = JSON.parse(localStorage.getItem(KEY)); } catch (e) { cache = null; } return cache; }
  function save(db) { cache = db; localStorage.setItem(KEY, JSON.stringify(db)); window.dispatchEvent(new Event("yao-db")); }
  async function ready() {
    const db = load(); if (!db) return seed();
    if (!db.offers) { db.offers = []; save(db); } // data saved by an older version
    if (!db.drivers) { db.drivers = []; db.presence = {}; save(db); }
    return db;
  }
  async function reset() { localStorage.removeItem(KEY); Object.values(SESSION_KEYS).forEach((k) => localStorage.removeItem(k)); cache = null; return seed(); }
  window.addEventListener("storage", (e) => { if (e.key === KEY) { cache = null; window.dispatchEvent(new Event("yao-db")); } });

  // ---------- pricing rules (Strategy: change in one place, OI1) ----------
  // per = "carton" or "bottle"; units = all bottles of this product in the order,
  // so bottles count toward the wholesale rule. Same rules as private.price_for in Supabase.
  function unitPrice(db, p, per, units) {
    const n = perCarton(p) || 1; per = per === "bottle" ? "bottle" : "carton";
    const wholesale = (units || 0) >= db.settings.wholesaleMinCartons * n;
    let carton = wholesale ? (p.w != null ? p.w : p.r) : (p.r != null ? p.r : p.w);
    if (carton == null) return { price: null, tier: "Retail" };
    const off = activeOffer(p);
    const round = (x) => Math.round(x * 100) / 100;
    if (per === "carton") {
      if (off && off.price < carton) return { price: off.price, tier: "Offer" };
      return { price: carton, tier: wholesale && p.w != null && p.r != null && p.w < p.r ? "Wholesale" : "Retail" };
    }
    if (!perCarton(p)) return { price: null, tier: "Retail" };
    const retailB = p.bottlePrice != null ? p.bottlePrice : round((p.r != null ? p.r : p.w) / n);
    let price = retailB, tier = "Retail";
    if (wholesale && p.w != null && round(p.w / n) < price) { price = round(p.w / n); tier = "Wholesale"; }
    if (off && round(off.price / n) < price) { price = round(off.price / n); tier = "Offer"; }
    return { price, tier };
  }
  // Normal price of one carton / one bottle (what the website shows).
  function basePrice(p, per) { const n = perCarton(p); const c = p.r != null ? p.r : p.w; if (c == null) return null; if (per !== "bottle") return c; if (!n) return null; return p.bottlePrice != null ? p.bottlePrice : Math.round((c / n) * 100) / 100; }
  function lineFor(db, p, qty, per, unit, units) {
    per = per === "bottle" ? "bottle" : "carton";
    const u = unit != null ? { price: unit, tier: "Quoted" } : unitPrice(db, p, per, units != null ? units : unitsOf(p, qty, per));
    return { productId: p.id, name: p.name, pack: p.pack, qty, per, perCarton: perCarton(p), unit: u.price || 0, tier: u.tier, subtotal: Math.round((u.price || 0) * qty * 100) / 100 };
  }
  // Price a list of {productId, qty, per}: bottles and cartons of one product count together.
  function priceLines(db, items) {
    const total = {}; items.forEach((i) => { const p = product(db, i.productId); if (p) total[p.id] = (total[p.id] || 0) + unitsOf(p, i.qty, i.per); });
    return items.map((i) => { const p = product(db, i.productId); if (!p) throw new Error("Unknown product."); return Object.assign(lineFor(db, p, i.qty, i.per, i.unit, total[p.id]), { available: total[p.id] <= p.stock && (i.per !== "bottle" || !!perCarton(p)) }); });
  }

  // ---------- offers ----------
  const today = () => new Date().toISOString().slice(0, 10);
  function activeOffer(p) { const o = p && p.offer; if (!o) return null; const t = today(); return (!o.starts || o.starts <= t) && (!o.ends || o.ends >= t) ? o : null; }
  // Each product carries its cheapest running offer as p.offer.
  function refreshOffers(db) {
    const t = today(); db.offers = db.offers || [];
    db.products.forEach((p) => {
      const best = db.offers.filter((o) => o.productId === p.id && o.active && (!o.starts || o.starts <= t) && (!o.ends || o.ends >= t)).sort((a, b) => a.price - b.price)[0];
      p.offer = best ? { id: best.id, price: best.price, label: best.label, starts: best.starts, ends: best.ends } : null;
    });
  }
  function addOffer({ productId, price, label, starts, ends }, userId) {
    const db = load(); const p = product(db, productId);
    if (!p) throw new Error("Choose a product.");
    price = Number(price); if (!(price > 0)) throw new Error("Enter the offer price per carton.");
    if (ends && starts && ends < starts) throw new Error("The end date is before the start date.");
    const o = { id: uid("OF"), productId, price, label: (label || "Offer").trim() || "Offer", starts: starts || today(), ends: ends || null, active: true, createdBy: userId, created: nowISO() };
    (db.offers = db.offers || []).unshift(o); refreshOffers(db); save(db); return o;
  }
  function endOffer(id) { const db = load(); const o = (db.offers || []).find((x) => String(x.id) === String(id)); if (o) { o.active = false; refreshOffers(db); save(db); } return o; }
  function orderType(lines) { if (lines.length > 1) return "Bulk"; return lines[0] ? lines[0].tier : "Retail"; }

  // ---------- auth ----------
  async function register(info) {
    const db = load();
    const email = info.email.trim().toLowerCase();
    if (db.users.some((u) => u.email === email)) throw new Error("An account with this email already exists.");
    if ((info.password || "").length < 8) throw new Error("Use at least 8 characters for your password.");
    const s = Math.random().toString(36).slice(2, 10);
    const u = { id: uid("U"), type: info.type || "customer", role: info.role, name: info.name.trim(), business: (info.business || "").trim(), email, phone: (info.phone || "").trim(), address: (info.address || "").trim(), salt: s, hash: await hash(info.password, s), active: true, created: nowISO() };
    db.users.push(u); save(db); return u;
  }
  async function login(kind, email, password) {
    const db = load();
    const u = db.users.find((x) => x.email === String(email).trim().toLowerCase() && x.type === kind);
    if (!u || (await hash(password, u.salt)) !== u.hash) throw new Error("Email or password is incorrect.");
    if (!u.active) throw new Error("This account has been disabled. Please contact the administrator.");
    localStorage.setItem(SESSION_KEYS[kind], JSON.stringify({ userId: u.id, at: nowISO() }));
    return u;
  }
  function logout(kind) { localStorage.removeItem(SESSION_KEYS[kind]); }
  function currentUser(kind) { const s = JSON.parse(localStorage.getItem(SESSION_KEYS[kind]) || "null"); const db = load(); return s && db ? db.users.find((u) => u.id === s.userId && u.active) || null : null; }
  async function setPassword(userId, password) { const db = load(); const u = db.users.find((x) => x.id === userId); u.salt = Math.random().toString(36).slice(2, 10); u.hash = await hash(password, u.salt); save(db); }
  async function changePassword(userId, current, next) {
    const db = load(); const u = db.users.find((x) => x.id === userId);
    if ((await hash(current, u.salt)) !== u.hash) throw new Error("Your current password is not correct.");
    if ((next || "").length < 8) throw new Error("Use at least 8 characters for the new password.");
    await setPassword(userId, next);
  }
  // Forgot password: a 6-digit code would be sent by SMS / email in the real
  // system. The prototype returns it so it can be shown on screen.
  function requestReset(kind, email) {
    const db = load(); const u = db.users.find((x) => x.email === String(email).trim().toLowerCase() && x.type === kind);
    if (!u) throw new Error("We could not find an account with that email.");
    const code = String(Math.floor(100000 + Math.random() * 900000));
    db.resets = (db.resets || []).filter((r) => r.userId !== u.id);
    db.resets.push({ userId: u.id, code, expires: Date.now() + 15 * 60e3 });
    save(db); return { code, phone: u.phone };
  }
  async function resetPassword(kind, email, code, password) {
    const db = load(); const u = db.users.find((x) => x.email === String(email).trim().toLowerCase() && x.type === kind);
    const r = u && (db.resets || []).find((x) => x.userId === u.id);
    if (!r || r.code !== String(code).trim() || r.expires < Date.now()) throw new Error("The code is wrong or has expired. Request a new one.");
    if ((password || "").length < 8) throw new Error("Use at least 8 characters for the new password.");
    db.resets = db.resets.filter((x) => x !== r); save(db);
    await setPassword(u.id, password);
  }
  function updateProfile(userId, patch) {
    const db = load(); const u = db.users.find((x) => x.id === userId);
    ["name", "business", "phone", "address", "landmark"].forEach((k) => { if (k in patch) u[k] = String(patch[k] == null ? "" : patch[k]).trim(); });
    ["lat", "lng"].forEach((k) => { if (k in patch) u[k] = patch[k] === "" || patch[k] == null || isNaN(Number(patch[k])) ? null : Number(patch[k]); });
    if (!u.name) throw new Error("Name cannot be empty.");
    save(db); return u;
  }

  // FR16: what each role may open in the company web app.
  const ROLE_PAGES = {
    admin: ["dashboard", "new-order", "orders", "preorders", "customers", "stock", "offers", "alerts", "payments", "deliveries", "drivers", "products", "users", "logins", "activity", "settings"],
    staff: ["dashboard", "new-order", "orders", "preorders", "customers", "stock", "offers", "alerts", "payments", "deliveries", "drivers", "products", "activity"],
    driver: ["my-deliveries", "history"],
  };

  // ---------- stock (StockService + Observer hooks) ----------
  function product(db, id) { return db.products.find((p) => p.id === id); }
  function moveStock(db, p, delta, type, userId, ref) {
    const next = p.stock + delta;
    if (next < 0) throw new Error(`Not enough stock for ${p.name} (${stockText(p)} left).`); // NFR2
    p.stock = next;
    db.movements.unshift({ id: uid("M"), productId: p.id, type, qty: delta, after: next, userId: userId || null, ref: ref || null, at: nowISO() });
    if (hooks.onStock) hooks.onStock({ productId: p.id, delta, type, ref: ref || null });
    checkThreshold(db, p);
  }
  function checkThreshold(db, p) {
    const open = db.alerts.find((a) => a.productId === p.id && !a.resolved);
    if (p.stock <= p.threshold * (perCarton(p) || 1)) {
      const level = p.stock === 0 ? "Out of stock" : "Low stock";
      if (open) { open.qty = p.stock; open.level = level; }
      else db.alerts.unshift({ id: uid("A"), productId: p.id, level, qty: p.stock, created: nowISO(), resolved: false });
    } else if (open) { open.resolved = true; open.resolvedAt = nowISO(); }
  }

  // ---------- orders (OrderService) ----------
  // items: [{ productId, qty, per: "carton" | "bottle", unit? }]
  function createOrder(db, { customerId, customerName, phone, source, items, fulfilment, address, landmark, lat, lng, method, userId, notes, fromPreOrder }) {
    if (!items.length) throw new Error("The order has no items.");
    if (fulfilment === "Delivery" && !address && lat == null) throw new Error("Please give the delivery address or set the location on the map.");
    const lines = priceLines(db, items);
    lines.forEach((l) => { if (!l.unit) throw new Error(`${l.name} has no price yet. Please call us for the price.`); if (l.per === "bottle" && !l.perCarton) throw new Error(`${l.name} is sold by the carton only.`); });
    const need = {}; lines.forEach((l) => { const p = product(db, l.productId); need[p.id] = (need[p.id] || 0) + unitsOf(p, l.qty, l.per); });
    Object.keys(need).forEach((id) => { const p = product(db, id); if (need[id] > p.stock) throw new Error(source === "Online" ? `We do not have enough ${p.name} for that quantity right now. Reduce the quantity or pre-order it.` : `Only ${stockText(p)} of ${p.name} in stock. Reduce the quantity or pre-order it.`); });
    const id = "YC-" + (1840 + db.orders.length);
    Object.keys(need).forEach((pid) => moveStock(db, product(db, pid), -need[pid], fromPreOrder ? "Pre-order out" : "Order out", userId || customerId, id));
    lines.forEach((l) => delete l.available);
    const payStatus = method === "Bank cheque" ? "Pending clearance" : method === "Cash" ? "Pay on " + (fulfilment === "Delivery" ? "delivery" : "pickup") : "Awaiting confirmation";
    const o = { id, customerId: customerId || null, customerName, phone, source, createdBy: userId || null, lines, total: Math.round(lines.reduce((s, l) => s + l.subtotal, 0) * 100) / 100, orderType: orderType(lines), fulfilment,
      address: fulfilment === "Delivery" ? address || "" : null, landmark: fulfilment === "Delivery" ? landmark || "" : null, lat: fulfilment === "Delivery" ? lat : null, lng: fulfilment === "Delivery" ? lng : null,
      payment: { method, status: payStatus, clearedAt: null }, status: method === "Bank cheque" ? "Awaiting payment" : "Received", notes: notes || "", created: nowISO(), deliveries: [] };
    if (fromPreOrder) o.fromPreOrder = fromPreOrder;
    db.orders.unshift(o); return o;
  }
  function placeOrder({ customer, customerName, phone, source, items, fulfilment, address, landmark, lat, lng, method, userId, notes, saveLocation }) {
    const db = load();
    const o = createOrder(db, { customerId: customer ? customer.id : null, customerName: customer ? customer.business || customer.name : customerName, phone: customer ? customer.phone : phone, source, items, fulfilment, address, landmark, lat, lng, method, userId, notes });
    if (customer && saveLocation && fulfilment === "Delivery") { const u = db.users.find((x) => x.id === customer.id); if (u) Object.assign(u, { address: address || u.address, landmark: landmark || "", lat, lng }); }
    save(db); return o;
  }
  function setOrderStatus(orderId, status, userId) {
    const db = load(); const o = db.orders.find((x) => x.id === orderId);
    if (o.status === "Cancelled") throw new Error("This order is cancelled.");
    if (status === "Cancelled") { restoreStock(db, o, userId); if (o.delivery && /Assigned|Accepted|On the way/.test(o.delivery.status)) o.delivery.status = "Cancelled"; }
    if (status === "Delivered" && o.delivery && /Assigned|Accepted|On the way/.test(o.delivery.status)) Object.assign(o.delivery, { status: "Delivered", deliveredAt: nowISO(), note: o.delivery.note || "Recorded by staff" });
    o.status = status; o.updatedBy = userId; o.updated = nowISO();
    if (/Confirmed|Ready for pickup|Cancelled|Delivered/.test(status)) notify(db, o.customerId, `Order ${o.id}: ${status.toLowerCase()}.`);
    save(db); return o;
  }
  function restoreStock(db, o, userId) {
    const back = {}; o.lines.forEach((l) => { const p = product(db, l.productId); if (p) back[p.id] = (back[p.id] || 0) + unitsOf(p, l.qty, l.per); });
    Object.keys(back).forEach((id) => moveStock(db, product(db, id), back[id], "Cancelled order back in", userId, o.id));
  }
  // Customers may cancel an order until staff confirm it.
  function cancelOrder(orderId, customerId) {
    const db = load(); const o = db.orders.find((x) => x.id === orderId && x.customerId === customerId);
    if (!o || !/^(Received|Awaiting payment)$/.test(o.status)) throw new Error("This order can no longer be cancelled. Please call 0244 099 138.");
    restoreStock(db, o, customerId); o.status = "Cancelled"; o.updated = nowISO(); save(db); return o;
  }
  function cancelPreOrder(poId, customerId) { const db = load(); const po = db.preorders.find((x) => x.id === poId && (!customerId || x.customerId === customerId)); if (!po || po.status !== "Pending") throw new Error("This pre-order cannot be cancelled."); po.status = "Cancelled"; save(db); return po; }

  // ---------- payments (PaymentService) ----------
  function confirmPayment(orderId, userId) {
    const db = load(); const o = db.orders.find((x) => x.id === orderId);
    o.payment.status = o.payment.method === "Bank cheque" ? "Cleared" : "Paid";
    o.payment.clearedAt = nowISO(); o.payment.confirmedBy = userId;
    if (o.status === "Awaiting payment") o.status = "Received";
    notify(db, o.customerId, `Payment for order ${o.id} confirmed (${o.payment.method}).`);
    save(db); return o;
  }

  // ---------- pre-orders (PreOrderService) ----------
  function createPreOrder({ customer, customerName, phone, productId, qty, per, userId }) {
    const db = load(); const p = product(db, productId);
    const po = { id: "PO-" + (301 + db.preorders.length), customerId: customer ? customer.id : null, customerName: customer ? customer.business || customer.name : customerName, phone: customer ? customer.phone : phone, productId, qty, per: per === "bottle" ? "bottle" : "carton", status: "Pending", created: nowISO(), createdBy: userId || null };
    db.preorders.unshift(po); save(db); return { po, product: p };
  }
  // units = bottles received (cartons while the pack size is not known).
  function restock(productId, units, userId, ref) {
    const db = load(); const p = product(db, productId);
    if (!(units > 0)) throw new Error("Enter the quantity received.");
    moveStock(db, p, units, "Restock in", userId, ref);
    // Pre-orders are fulfilled oldest first while stock lasts (FR7, SD2).
    const fulfilled = [];
    db.preorders.filter((x) => x.productId === p.id && x.status === "Pending").sort((a, b) => a.created.localeCompare(b.created)).forEach((po) => {
      if (unitsOf(p, po.qty, po.per) > p.stock || basePrice(p, po.per) == null) return;
      const o = createOrder(db, { customerId: po.customerId, customerName: po.customerName, phone: po.phone, source: "Pre-order", items: [{ productId: p.id, qty: po.qty, per: po.per }], fulfilment: "Pickup", method: "To confirm", userId, fromPreOrder: po.id });
      o.payment.status = "Awaiting confirmation";
      po.status = "Fulfilled"; po.fulfilledAt = nowISO(); po.orderId = o.id;
      notify(db, po.customerId, `Good news: ${p.name} is back in stock. Your pre-order ${po.id} is now order ${o.id}.`);
      fulfilled.push(po);
    });
    save(db); return { product: p, fulfilled };
  }
  function adjustStock(productId, newUnits, userId, reason) { const db = load(); const p = product(db, productId); moveStock(db, p, newUnits - p.stock, "Count correction", userId, reason); save(db); return p; }
  // Bottles per carton. Bottles in stock stay the same; stock counted in cartons becomes bottles.
  function setPerCarton(productId, n, userId) {
    const db = load(); const p = product(db, productId); n = n ? Math.round(Number(n)) : null;
    if (n != null && !(n >= 1 && n <= 1000)) throw new Error("Enter between 1 and 1000 bottles per carton.");
    const old = perCarton(p); if (old === n) return p;
    const next = old == null ? p.stock * n : n == null ? Math.floor(p.stock / old) : p.stock;
    p.perCarton = n; const delta = next - p.stock; p.stock = next;
    db.movements.unshift({ id: uid("M"), productId: p.id, type: n ? "Bottles per carton set to " + n : "Bottles per carton cleared", qty: delta, after: next, userId, ref: null, at: nowISO() });
    checkThreshold(db, p); save(db); return p;
  }

  // ---------- deliveries (DeliveryService) ----------
  // Order: Received → Confirmed (staff) → Driver assigned → (driver accepts) → Out for delivery → Delivered.
  // A delivery: Assigned → Accepted | Declined (reason; back to staff) → On the way → Delivered.
  const ACTIVE = /^(Assigned|Accepted|On the way)$/;
  function assignDelivery(orderId, driverId, vehicleId, userId) {
    const db = load(); const o = db.orders.find((x) => x.id === orderId);
    if (o.fulfilment !== "Delivery") throw new Error("This order is for pickup.");
    if (!/^(Confirmed|Preparing)$/.test(o.status)) throw new Error("Confirm the order before assigning a driver.");
    if (!db.users.some((u) => u.id === driverId && u.role === "driver" && u.active)) throw new Error("Choose a driver.");
    if (!db.vehicles.some((v) => v.id === vehicleId && v.active !== false)) throw new Error("Choose a truck.");
    o.delivery = { id: uid("D"), driverId, vehicleId, status: "Assigned", assignedBy: userId, assignedAt: nowISO() };
    (o.deliveries = o.deliveries || []).unshift(o.delivery);
    o.status = "Driver assigned"; o.updated = nowISO(); save(db); return o;
  }
  function findDelivery(db, deliveryId) { for (const o of db.orders) { const d = (o.deliveries || [o.delivery]).find((x) => x && x.id === deliveryId); if (d) return { o, d }; } throw new Error("Unknown delivery."); }
  function unassignDelivery(deliveryId, userId) {
    const db = load(); const { o, d } = findDelivery(db, deliveryId);
    if (!ACTIVE.test(d.status)) throw new Error("This delivery is not active.");
    d.status = "Cancelled"; o.status = "Confirmed"; o.updatedBy = userId; save(db); return o;
  }
  function respondDelivery(deliveryId, accept, reason, driverId) {
    const db = load(); const { o, d } = findDelivery(db, deliveryId);
    if (d.driverId !== driverId || d.status !== "Assigned") throw new Error("This delivery is no longer waiting for you.");
    d.respondedAt = nowISO();
    if (accept) d.status = "Accepted";
    else { if (!String(reason || "").trim()) throw new Error("Please give a reason."); d.status = "Declined"; d.declineReason = String(reason).trim(); o.status = "Confirmed"; }
    save(db); return o;
  }
  function startDelivery(deliveryId, driverId) {
    const db = load(); const { o, d } = findDelivery(db, deliveryId);
    if (d.driverId !== driverId || d.status !== "Accepted") throw new Error("Accept the delivery first.");
    d.status = "On the way"; d.startedAt = nowISO(); o.status = "Out for delivery";
    notify(db, o.customerId, `Order ${o.id} is on its way.`); save(db); return o;
  }
  function completeDelivery(deliveryId, { lat, lng, note, receivedBy, cash }, driverId) {
    const db = load(); const { o, d } = findDelivery(db, deliveryId);
    if (d.driverId !== driverId || d.status !== "On the way") throw new Error("Start the delivery first.");
    Object.assign(d, { status: "Delivered", deliveredAt: nowISO(), lat: lat == null ? null : lat, lng: lng == null ? null : lng, note: note || "", receivedBy: receivedBy || "" });
    o.status = "Delivered";
    if (cash && o.payment.method === "Cash") Object.assign(o.payment, { status: "Paid", clearedAt: nowISO(), confirmedBy: driverId });
    notify(db, o.customerId, `Order ${o.id} was delivered.`); save(db); return o;
  }
  // Signed-in drivers are shown as available to admin and staff.
  function driverPresence(driverId, online) { const db = load(); (db.presence = db.presence || {})[driverId] = { online, lastSeen: nowISO() }; save(db); }
  function listDrivers(db) {
    db = db || load();
    const today = new Date().toDateString();
    return db.users.filter((u) => u.role === "driver").map((u) => {
      const info = (db.drivers || []).find((x) => x.id === u.id) || {}; const v = db.vehicles.find((x) => x.id === info.vehicleId) || {};
      const pres = (db.presence || {})[u.id] || {}; const mine = db.orders.flatMap((o) => (o.deliveries || []).filter((d) => d.driverId === u.id).map((d) => ({ o, d })));
      const active = mine.find((x) => ACTIVE.test(x.d.status));
      const status = !pres.online ? "Offline" : mine.some((x) => x.d.status === "On the way") ? "On delivery" : active ? "Order given" : "Available";
      const done = mine.filter((x) => x.d.status === "Delivered");
      return { id: u.id, name: u.name, phone: u.phone, email: u.email, active: u.active, vehicleId: info.vehicleId || null, plate: v.reg || null, truckType: v.desc || null, photo: info.photo || null, online: !!pres.online, lastSeen: pres.lastSeen || null,
        status, currentOrder: active ? active.o.id : null, deliveredToday: done.filter((x) => new Date(x.d.deliveredAt).toDateString() === today).length, lastDelivered: done.map((x) => x.d.deliveredAt).sort().pop() || null };
    });
  }
  function saveDriver(driverId, patch) { const db = load(); db.drivers = db.drivers || []; let d = db.drivers.find((x) => x.id === driverId); if (!d) db.drivers.push((d = { id: driverId })); Object.assign(d, patch); save(db); return d; }
  function saveVehicle(v) {
    const db = load(); if (!String(v.reg || "").trim()) throw new Error("Enter the number plate.");
    const plate = v.reg.trim().toUpperCase(); if (db.vehicles.some((x) => x.reg === plate && x.id !== v.id)) throw new Error("That number plate is already in the list.");
    let x = db.vehicles.find((y) => y.id === v.id); if (!x) db.vehicles.push((x = { id: "V" + String(db.vehicles.length + 1).padStart(2, "0"), active: true }));
    Object.assign(x, { reg: plate, desc: (v.desc || "").trim(), active: v.active !== false }); save(db); return x;
  }

  function notify(db, customerId, text) { if (customerId) db.notifications.unshift({ id: uid("N"), customerId, text, at: nowISO(), read: false }); }

  function updateProduct(id, patch, userId) {
    const db = load(); const p = product(db, id); Object.assign(p, patch); p.updatedBy = userId; p.updated = nowISO(); checkThreshold(db, p); save(db); return p;
  }
  function addProduct(info, userId) {
    const db = load(); const p = Object.assign({ id: "P" + String(db.products.length + 1).padStart(3, "0"), sub: "", bottle: null, bottlePrice: null, perCarton: null, check: null, photo: null, stock: 0, threshold: db.settings.defaultThreshold }, info, { createdBy: userId });
    db.products.push(p); checkThreshold(db, p); save(db); return p;
  }

  // A photo is a bundled photo number or a full URL (uploaded photos).
  function photoSrc(x, base) { if (x == null || x === "") return null; x = String(x); return /^https?:/.test(x) ? x : `${base || window.YAO_BASE || ""}assets/photos/photo_${x}.jpg`; }

  window.YaoStore = {
    ready, reset, load, save, fmt, esc, dt, uid,
    unitPrice: (p, per, units) => unitPrice(load(), p, per, units), lineFor: (p, qty, per) => lineFor(load(), p, qty, per), priceLines: (items) => priceLines(load(), items), basePrice, orderType,
    perCarton, unitsOf, stockText, qtyText,
    register, login, logout, currentUser, setPassword, changePassword, requestReset, resetPassword, updateProfile, ROLE_PAGES,
    product: (id) => product(load(), id), placeOrder, setOrderStatus, cancelOrder, cancelPreOrder, confirmPayment, createPreOrder, restock, adjustStock,
    assignDelivery, unassignDelivery, respondDelivery, startDelivery, completeDelivery, driverPresence, listDrivers: () => listDrivers(load()), saveDriver, saveVehicle, setPerCarton,
    updateProduct, addProduct,
    photoUrl: (p, base) => photoSrc(p && (p.photos && p.photos.length ? p.photos[0] : p.photo), base),
    photoSrc: (x, base) => photoSrc(x, base),
    activeOffer, refreshOffers, addOffer, endOffer, hooks,
  };
})();
