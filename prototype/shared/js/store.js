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
  const KEY = "yao-proto-db-v1";
  const SESSION_KEYS = { customer: "yao-session-customer", staff: "yao-session-staff" };

  // ---------- helpers ----------
  const nowISO = () => new Date().toISOString();
  const uid = (prefix) => prefix + Math.random().toString(36).slice(2, 8).toUpperCase();
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const fmt = (n) => (n == null ? "—" : "GH₵ " + Number(n).toLocaleString("en-GH", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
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
    const products = clone(window.YAO_PRODUCTS);
    const pById = Object.fromEntries(products.map((p) => [p.id, p]));
    const salt = () => Math.random().toString(36).slice(2, 10);
    const mkUser = async (u, pw) => { const s = salt(); return Object.assign({ id: uid("U"), salt: s, hash: await hash(pw, s), active: true, created: nowISO() }, u); };
    const users = [
      await mkUser({ type: "staff", role: "admin", name: "Yaw Owusu", email: "admin@yao.demo", phone: "0244099138" }, "admin123"),
      await mkUser({ type: "staff", role: "staff", name: "Ama Kusi", email: "staff@yao.demo", phone: "0201112233" }, "staff123"),
      await mkUser({ type: "staff", role: "driver", name: "Kwame Asare", email: "driver@yao.demo", phone: "0557778899" }, "driver123"),
      await mkUser({ type: "customer", name: "Kofi Mensah", business: "Kofi's Cold Store, Madina", email: "kofi@example.com", phone: "0249876543", address: "Madina Zongo Junction, Accra" }, "demo1234"),
    ];
    const db = {
      version: 1, created: nowISO(),
      settings: { wholesaleMinCartons: 4, defaultThreshold: 80, openingHours: "8:00 am – 6:30 pm", phone: "0244 099 138" },
      products, users, vehicles: VEHICLES, offers: [], orders: [], preorders: [], movements: [], alerts: [], deliveries: [], notifications: [],
    };
    // A few historic orders so dashboards are not empty.
    const kofi = users[3], ama = users[1], kwame = users[2];
    const find = (re) => products.find((p) => re.test(p.name) && p.w);
    const mk = (cust, src, items, fulfil, method, status, payStatus, hoursAgo, extra) => {
      const created = new Date(Date.now() - hoursAgo * 3600e3).toISOString();
      const lines = items.map(([p, q]) => lineFor(db, p, q));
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
    db.orders[3].delivery = { vehicleId: "V03", driverId: kwame.id, deliveredAt: new Date(Date.now() - 46 * 3600e3).toISOString(), location: "Madina Zongo Junction, Accra", recordedBy: kwame.id };
    db.orders[0].delivery = { vehicleId: "V01", driverId: kwame.id, deliveredAt: null, location: null };
    // Pending pre-orders for out-of-stock products.
    const oos = products.filter((p) => p.stock === 0 && p.w).slice(0, 3);
    oos.forEach((p, i) => db.preorders.push({ id: "PO-" + (301 + i), customerId: i === 0 ? kofi.id : null, customerName: i === 0 ? kofi.business : ["Labadi Beach Events", "East Legon Wines"][i - 1], phone: i === 0 ? kofi.phone : "0240000000", productId: p.id, qty: [3, 6, 2][i], status: "Pending", created: new Date(Date.now() - (i + 1) * 26 * 3600e3).toISOString() }));
    // Alerts for products already at/below threshold.
    products.filter((p) => p.stock <= p.threshold).forEach((p) => db.alerts.push({ id: uid("A"), productId: p.id, level: p.stock === 0 ? "Out of stock" : "Low stock", qty: p.stock, created: db.created, resolved: false }));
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
    return db;
  }
  async function reset() { localStorage.removeItem(KEY); Object.values(SESSION_KEYS).forEach((k) => localStorage.removeItem(k)); cache = null; return seed(); }
  window.addEventListener("storage", (e) => { if (e.key === KEY) { cache = null; window.dispatchEvent(new Event("yao-db")); } });

  // ---------- pricing rules (Strategy: change in one place, OI1) ----------
  function unitPrice(db, p, qty) {
    const wholesale = qty >= db.settings.wholesaleMinCartons;
    let price = wholesale ? p.w : p.r; if (price == null) price = p.w != null ? p.w : p.r;
    let tier = wholesale ? "Wholesale" : "Retail";
    const off = activeOffer(p);
    if (off && (price == null || off.price < price)) { price = off.price; tier = "Offer"; }
    return { price, tier };
  }
  function lineFor(db, p, qty, unit) { const u = unit != null ? { price: unit, tier: "Quoted" } : unitPrice(db, p, qty); return { productId: p.id, name: p.name, pack: p.pack, qty, unit: u.price || 0, tier: u.tier, subtotal: (u.price || 0) * qty }; }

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
    ["name", "business", "phone", "address"].forEach((k) => { if (k in patch) u[k] = String(patch[k]).trim(); });
    if (!u.name) throw new Error("Name cannot be empty.");
    save(db); return u;
  }

  // FR16: what each role may open in the company web app.
  const ROLE_PAGES = {
    admin: ["dashboard", "new-order", "orders", "preorders", "customers", "stock", "offers", "alerts", "payments", "deliveries", "products", "users", "logins", "activity", "settings"],
    staff: ["dashboard", "new-order", "orders", "preorders", "customers", "stock", "offers", "alerts", "payments", "deliveries", "activity"],
    driver: ["deliveries"],
  };

  // ---------- stock (StockService + Observer hooks) ----------
  function product(db, id) { return db.products.find((p) => p.id === id); }
  function moveStock(db, p, delta, type, userId, ref) {
    const next = p.stock + delta;
    if (next < 0) throw new Error(`Not enough stock for ${p.name} (${p.stock} cartons left).`); // NFR2
    p.stock = next;
    db.movements.unshift({ id: uid("M"), productId: p.id, type, qty: delta, after: next, userId: userId || null, ref: ref || null, at: nowISO() });
    if (hooks.onStock) hooks.onStock({ productId: p.id, delta, type, ref: ref || null });
    checkThreshold(db, p);
  }
  function checkThreshold(db, p) {
    const open = db.alerts.find((a) => a.productId === p.id && !a.resolved);
    if (p.stock <= p.threshold) {
      const level = p.stock === 0 ? "Out of stock" : "Low stock";
      if (open) { open.qty = p.stock; open.level = level; }
      else db.alerts.unshift({ id: uid("A"), productId: p.id, level, qty: p.stock, created: nowISO(), resolved: false });
    } else if (open) { open.resolved = true; open.resolvedAt = nowISO(); }
  }

  // ---------- orders (OrderService) ----------
  function placeOrder({ customer, customerName, phone, source, items, fulfilment, address, method, userId, notes, stockRef }) {
    const db = load();
    if (!items.length) throw new Error("The order has no items.");
    const lines = items.map(({ productId, qty }) => {
      const p = product(db, productId);
      if (!p) throw new Error("Unknown product.");
      if (!stockRef && qty > p.stock) throw new Error(source === "Online" ? `We do not have enough ${p.name} for that quantity right now. Reduce the quantity or pre-order it.` : `Only ${p.stock} cartons of ${p.name} in stock. Reduce the quantity or pre-order it.`);
      return lineFor(db, p, qty, items.find((x) => x.productId === productId).unit);
    });
    const id = "YC-" + (1840 + db.orders.length);
    lines.forEach((l) => moveStock(db, product(db, l.productId), -l.qty, "Order out", userId || (customer && customer.id), id));
    const payStatus = method === "Bank cheque" ? "Pending clearance" : method === "Cash" ? "Pay on " + (fulfilment === "Delivery" ? "delivery" : "pickup") : "Awaiting confirmation";
    const o = { id, customerId: customer ? customer.id : null, customerName: customer ? customer.business || customer.name : customerName, phone: customer ? customer.phone : phone, source, createdBy: userId || null, lines, total: lines.reduce((s, l) => s + l.subtotal, 0), orderType: orderType(lines), fulfilment, address: fulfilment === "Delivery" ? address : null, payment: { method, status: payStatus, clearedAt: null }, status: method === "Bank cheque" ? "Awaiting payment" : "Received", notes: notes || "", created: nowISO() };
    if (stockRef) o.stockRef = stockRef;
    db.orders.unshift(o); save(db); return o;
  }
  function setOrderStatus(orderId, status, userId) {
    const db = load(); const o = db.orders.find((x) => x.id === orderId);
    if (status === "Cancelled" && o.status !== "Cancelled") restoreStock(db, o, userId);
    o.status = status; o.updatedBy = userId; o.updated = nowISO();
    if (/Ready for pickup|Cancelled/.test(status)) notify(db, o.customerId, `Order ${o.id}: ${status.toLowerCase()}.`);
    save(db); return o;
  }
  function restoreStock(db, o, userId) { o.lines.forEach((l) => { const p = product(db, l.productId); if (p) moveStock(db, p, l.qty, "Cancelled order back in", userId, o.id); }); }
  // Customers may cancel an order until it is being prepared.
  function cancelOrder(orderId, customerId) {
    const db = load(); const o = db.orders.find((x) => x.id === orderId && x.customerId === customerId);
    if (!o || !/Received|Awaiting payment/.test(o.status)) throw new Error("This order can no longer be cancelled. Please call 0244 099 138.");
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
  function createPreOrder({ customer, customerName, phone, productId, qty, userId }) {
    const db = load(); const p = product(db, productId);
    const po = { id: "PO-" + (301 + db.preorders.length), customerId: customer ? customer.id : null, customerName: customer ? customer.business || customer.name : customerName, phone: customer ? customer.phone : phone, productId, qty, status: "Pending", created: nowISO(), createdBy: userId || null };
    db.preorders.unshift(po); save(db); return { po, product: p };
  }
  function restock(productId, qty, userId, ref) {
    const db = load(); const p = product(db, productId);
    if (!(qty > 0)) throw new Error("Enter the number of cartons received.");
    moveStock(db, p, qty, "Restock in", userId, ref);
    // Pre-orders are fulfilled oldest first while stock lasts (FR7, SD2).
    const fulfilled = [];
    db.preorders.filter((x) => x.productId === p.id && x.status === "Pending").sort((a, b) => a.created.localeCompare(b.created)).forEach((po) => {
      if (po.qty > p.stock) return;
      const line = lineFor(db, p, po.qty);
      const id = "YC-" + (1840 + db.orders.length);
      moveStock(db, p, -po.qty, "Pre-order out", userId, id);
      db.orders.unshift({ id, customerId: po.customerId, customerName: po.customerName, phone: po.phone, source: "Pre-order", createdBy: userId, lines: [line], total: line.subtotal, orderType: line.tier, fulfilment: "Pickup", address: null, payment: { method: "To confirm", status: "Awaiting confirmation", clearedAt: null }, status: "Received", created: nowISO(), fromPreOrder: po.id });
      po.status = "Fulfilled"; po.fulfilledAt = nowISO(); po.orderId = id;
      notify(db, po.customerId, `Good news — ${p.name} is back in stock. Your pre-order ${po.id} is now order ${id}.`);
      fulfilled.push(po);
    });
    save(db); return { product: p, fulfilled };
  }
  function adjustStock(productId, newQty, userId, reason) { const db = load(); const p = product(db, productId); moveStock(db, p, newQty - p.stock, "Count correction", userId, reason); save(db); return p; }

  // ---------- deliveries (DeliveryService) ----------
  function assignDelivery(orderId, vehicleId, driverId, userId) {
    const db = load(); const o = db.orders.find((x) => x.id === orderId);
    if (!db.vehicles.some((v) => v.id === vehicleId)) throw new Error("Choose a vehicle.");
    o.delivery = { vehicleId, driverId, assignedBy: userId, assignedAt: nowISO(), deliveredAt: null, location: null };
    o.status = "Out for delivery"; notify(db, o.customerId, `Order ${o.id} is out for delivery.`); save(db); return o;
  }
  function recordDelivery(orderId, { deliveredAt, location, receivedBy }, userId) {
    const db = load(); const o = db.orders.find((x) => x.id === orderId);
    if (!o.delivery || !o.delivery.vehicleId) throw new Error("Assign a vehicle first.");
    if (!location) throw new Error("Enter the delivery location.");
    Object.assign(o.delivery, { deliveredAt: deliveredAt || nowISO(), location, receivedBy: receivedBy || "", recordedBy: userId });
    o.status = "Delivered"; notify(db, o.customerId, `Order ${o.id} was delivered to ${location}.`); save(db); return o;
  }

  function notify(db, customerId, text) { if (customerId) db.notifications.unshift({ id: uid("N"), customerId, text, at: nowISO(), read: false }); }

  function updateProduct(id, patch, userId) {
    const db = load(); const p = product(db, id); Object.assign(p, patch); p.updatedBy = userId; p.updated = nowISO(); checkThreshold(db, p); save(db); return p;
  }
  function addProduct(info, userId) {
    const db = load(); const p = Object.assign({ id: "P" + String(db.products.length + 1).padStart(3, "0"), sub: "", bottle: null, check: null, photo: null, stock: 0, threshold: db.settings.defaultThreshold }, info, { createdBy: userId });
    db.products.push(p); checkThreshold(db, p); save(db); return p;
  }

  // A photo is a bundled photo number or a full URL (uploaded photos).
  function photoSrc(x, base) { if (x == null || x === "") return null; x = String(x); return /^https?:/.test(x) ? x : `${base || window.YAO_BASE || ""}assets/photos/photo_${x}.jpg`; }

  window.YaoStore = {
    ready, reset, load, save, fmt, esc, dt, uid,
    unitPrice: (p, q) => unitPrice(load(), p, q), lineFor: (p, q) => lineFor(load(), p, q), orderType,
    register, login, logout, currentUser, setPassword, changePassword, requestReset, resetPassword, updateProfile, ROLE_PAGES,
    product: (id) => product(load(), id), placeOrder, setOrderStatus, cancelOrder, cancelPreOrder, confirmPayment, createPreOrder, restock, adjustStock,
    assignDelivery, recordDelivery, updateProduct, addProduct,
    photoUrl: (p, base) => photoSrc(p && (p.photos && p.photos.length ? p.photos[0] : p.photo), base),
    photoSrc: (x, base) => photoSrc(x, base),
    activeOffer, refreshOffers, addOffer, endOffer, hooks,
  };
})();
