/* Orders, deliveries, drivers and trucks in Supabase.
 *
 * Load after catalogue.js. Every function here is async and works the same
 * with or without Supabase: online it calls the database functions (which
 * check who is calling) and reloads; offline it uses the demo store.
 *  - Website: the customer's own orders, pre-orders, notifications and, for
 *    an order being delivered, their driver (name, photo, phone, truck).
 *  - Company app: all orders, deliveries, drivers (with live status) and trucks
 *    for admin and staff; a driver gets the deliveries given to them.
 * Changes arrive live (Supabase Realtime) so a driver's phone hears about a
 * new delivery straight away; a 30-second refresh is the fallback.
 */
(function () {
  "use strict";
  const S = window.YaoStore, A = window.YaoAuth, C = window.YaoCatalogue;
  const on = () => !!(A && A.enabled && A.client());
  const sb = () => A.client();
  const err = (res) => { if (res.error) throw new Error(res.error.message.replace(/^.*?: /, "")); return res.data; };
  let app = null;

  // The signed-in person's id as used in orders and deliveries.
  const me = (u) => (u ? (on() && A.sbIdOf ? A.sbIdOf(u.id) : u.id) : null);
  const isMine = (o, u) => !!u && (o.customerId === u.id || (u.sbId && o.customerId === u.sbId));

  // ---------- reading ----------
  const num = (x) => (x == null ? null : Number(x));
  function mapDelivery(d) {
    return { id: String(d.id), orderId: d.order_id, driverId: d.driver_id, vehicleId: d.vehicle_id, status: d.status, assignedBy: d.assigned_by, assignedAt: d.assigned_at, respondedAt: d.responded_at,
      declineReason: d.decline_reason, startedAt: d.started_at, deliveredAt: d.delivered_at, lat: d.delivered_lat, lng: d.delivered_lng, note: d.delivered_note, receivedBy: d.received_by };
  }
  function mapOrder(r, dels) {
    const mine = (dels || []).filter((d) => d.orderId === r.id).sort((a, b) => String(b.assignedAt).localeCompare(String(a.assignedAt)));
    return { id: r.id, customerId: r.customer_id, customerName: r.customer_name, phone: r.phone, source: r.source, createdBy: r.created_by, lines: r.lines || [], total: Number(r.total), orderType: r.order_type,
      fulfilment: r.fulfilment, address: r.address, landmark: r.landmark, lat: r.lat, lng: r.lng,
      payment: { method: r.payment_method, status: r.payment_status, clearedAt: r.payment_cleared_at, confirmedBy: r.payment_confirmed_by },
      status: r.status, notes: r.notes, fromPreOrder: r.from_preorder, created: r.created_at, updated: r.updated_at,
      deliveries: mine, delivery: mine.find((d) => !/Declined|Cancelled/.test(d.status)) || null };
  }
  const mapDriver = (d) => ({ id: d.id, name: d.name, phone: d.phone, email: d.email, active: d.active, vehicleId: d.vehicle_id, plate: d.plate, truckType: d.truck_type, photo: d.photo_url,
    online: d.online, lastSeen: d.last_seen, status: d.status, currentOrder: d.current_order, deliveredToday: d.delivered_today, lastDelivered: d.last_delivered });

  async function sync(which) {
    app = which || app;
    if (!on()) return { mode: "local" };
    try { return app === "company" ? await syncCompany() : await syncWebsite(); }
    catch (e) { console.warn("Orders not loaded from Supabase:", e.message); return { mode: "offline", error: e.message }; }
  }
  async function syncWebsite() {
    const u = S.currentUser("customer"); if (!u) return { mode: "supabase" };
    const [orders, drivers, pre, notes] = await Promise.all([
      sb().from("orders").select("*").order("created_at", { ascending: false }).limit(200),
      sb().rpc("my_order_drivers"),
      sb().from("preorders").select("*").order("created_at", { ascending: false }).limit(200),
      sb().from("notifications").select("*").order("created_at", { ascending: false }).limit(30),
    ]);
    const db = S.load(); const byOrder = Object.fromEntries((err(drivers) || []).map((d) => [d.order_id, d]));
    const mineIds = new Set([u.id, u.sbId].filter(Boolean));
    db.orders = db.orders.filter((o) => !mineIds.has(o.customerId)).concat(err(orders).map((r) => {
      const o = mapOrder(r, []); const d = byOrder[r.id]; o.customerId = u.id; // shown under this account
      if (d) o.driver = { name: d.driver_name, phone: d.driver_phone, photo: d.photo_url, plate: d.plate, truckType: d.truck_type, status: d.delivery_status, assignedAt: d.assigned_at, startedAt: d.started_at, deliveredAt: d.delivered_at };
      return o;
    })).sort((a, b) => String(b.created).localeCompare(String(a.created)));
    db.preorders = db.preorders.filter((x) => !mineIds.has(x.customerId)).concat(err(pre).map((x) => ({ id: x.id, customerId: u.id, customerName: x.customer_name, phone: x.phone, productId: x.product_id, qty: x.qty, per: x.per, status: x.status, created: x.created_at, fulfilledAt: x.fulfilled_at, orderId: x.order_id })));
    db.notifications = db.notifications.filter((n) => !mineIds.has(n.customerId)).concat(err(notes).map((n) => ({ id: "N" + n.id, sbId: n.id, customerId: u.id, text: n.text, at: n.created_at, read: n.read })));
    S.save(db); return { mode: "supabase" };
  }
  async function syncCompany() {
    const u = S.currentUser("staff"); if (!u) return { mode: "supabase" };
    const manager = u.role !== "driver";
    const [orders, dels, drivers, vehicles, pre] = await Promise.all([
      sb().from("orders").select("*").order("created_at", { ascending: false }).limit(manager ? 500 : 200),
      sb().from("deliveries").select("*").order("assigned_at", { ascending: false }).limit(1000),
      sb().rpc("list_drivers"),
      sb().from("vehicles").select("*").order("id"),
      manager ? sb().from("preorders").select("*").order("created_at", { ascending: false }).limit(300) : Promise.resolve({ data: null }),
    ]);
    const db = S.load(); const d = err(dels).map(mapDelivery);
    db.orders = err(orders).map((r) => mapOrder(r, d));
    db.driverList = (err(drivers) || []).map(mapDriver);
    db.vehicles = err(vehicles).map((v) => ({ id: v.id, reg: v.plate, desc: v.type, active: v.active }));
    if (manager) db.preorders = (err(pre) || []).map((x) => ({ id: x.id, customerId: x.customer_id, customerName: x.customer_name, phone: x.phone, productId: x.product_id, qty: x.qty, per: x.per, status: x.status, created: x.created_at, fulfilledAt: x.fulfilled_at, orderId: x.order_id, createdBy: x.created_by }));
    S.save(db); return { mode: "supabase" };
  }

  // Drivers with status. Offline the demo store works it out.
  function drivers() { return on() ? S.load().driverList || [] : S.listDrivers(); }
  // The driver of an order, for the customer website.
  function driverFor(o) {
    if (o.driver) return o.driver;
    const d = o.delivery; if (!d || !/Accepted|On the way|Delivered/.test(d.status)) return null;
    const x = S.listDrivers().find((y) => y.id === d.driverId); const v = S.load().vehicles.find((y) => y.id === d.vehicleId) || {};
    return x ? { name: x.name, phone: x.phone, photo: x.photo, plate: v.reg || x.plate, truckType: v.desc || x.truckType, status: d.status, assignedAt: d.assignedAt, startedAt: d.startedAt, deliveredAt: d.deliveredAt } : null;
  }

  // ---------- changes ----------
  const after = async (res) => { err(res); await sync(); if (app === "company" && C) await C.sync("company"); };
  async function placeOrder(o) {
    if (!on()) return S.placeOrder(o);
    const id = err(await sb().rpc("place_order", { p: { items: o.items.map((i) => ({ id: i.productId, qty: i.qty, per: i.per || "carton" })), fulfilment: o.fulfilment, address: o.address || "", landmark: o.landmark || "",
      lat: o.lat, lng: o.lng, method: o.method, notes: o.notes || "", save_location: !!o.saveLocation, source: o.source, customer_id: o.customerId || "", customer_name: o.customerName || "", phone: o.phone || "" } }));
    await sync(); if (C) await C.sync(app);
    if (o.saveLocation && o.customer && o.fulfilment === "Delivery") { const db = S.load(); const x = db.users.find((y) => y.id === o.customer.id); if (x) { Object.assign(x, { address: o.address || x.address, landmark: o.landmark || "", lat: o.lat, lng: o.lng }); S.save(db); } }
    return S.load().orders.find((x) => x.id === id) || { id };
  }
  async function setStatus(id, status, userId) { if (!on()) return S.setOrderStatus(id, status, userId); await after(await sb().rpc("set_order_status", { p_order: id, p_status: status })); }
  async function cancelMine(id, customerId) { if (!on()) return S.cancelOrder(id, customerId); await after(await sb().rpc("cancel_my_order", { p_order: id })); }
  async function confirmPayment(id, userId) { if (!on()) return S.confirmPayment(id, userId); await after(await sb().rpc("confirm_payment", { p_order: id })); }
  async function assign(orderId, driverId, vehicleId, userId) { if (!on()) return S.assignDelivery(orderId, driverId, vehicleId, userId); await after(await sb().rpc("assign_delivery", { p_order: orderId, p_driver: driverId, p_vehicle: vehicleId })); }
  async function unassign(deliveryId, userId) { if (!on()) return S.unassignDelivery(deliveryId, userId); await after(await sb().rpc("unassign_delivery", { p_delivery: deliveryId })); }
  async function respond(deliveryId, accept, reason, u) { if (!on()) return S.respondDelivery(deliveryId, accept, reason, u.id); await after(await sb().rpc("respond_delivery", { p_delivery: deliveryId, p_accept: accept, p_reason: reason || null })); }
  async function start(deliveryId, u) { if (!on()) return S.startDelivery(deliveryId, u.id); await after(await sb().rpc("start_delivery", { p_delivery: deliveryId })); }
  async function complete(deliveryId, info, u) {
    if (!on()) return S.completeDelivery(deliveryId, info, u.id);
    await after(await sb().rpc("complete_delivery", { p_delivery: deliveryId, p_lat: info.lat == null ? null : info.lat, p_lng: info.lng == null ? null : info.lng, p_note: info.note || "", p_received_by: info.receivedBy || "", p_cash_collected: !!info.cash }));
  }
  async function presence(online, u) { if (!on()) return S.driverPresence(u.id, online); try { await sb().rpc("driver_presence", { p_online: online }); } catch (e) { /* never block sign-in */ } }
  async function createPreOrder(o) {
    if (!on()) return S.createPreOrder(o);
    const id = err(await sb().rpc("create_preorder", { p: { product_id: o.productId, qty: o.qty, per: o.per || "carton", customer_id: o.customerId || "", customer_name: o.customerName || "", phone: o.phone || "" } }));
    await sync(); return { po: { id }, product: S.product(o.productId) };
  }
  async function cancelPreOrder(id, customerId) { if (!on()) return S.cancelPreOrder(id, customerId); await after(await sb().rpc("cancel_preorder", { p_id: id })); }
  async function markRead(customerId) {
    const db = S.load(); const mine = db.notifications.filter((n) => n.customerId === customerId && !n.read); if (!mine.length) return;
    mine.forEach((n) => (n.read = true)); S.save(db);
    if (on()) { const ids = mine.map((n) => n.sbId).filter(Boolean); if (ids.length) await sb().from("notifications").update({ read: true }).in("id", ids); }
  }

  // ---------- drivers and trucks (admin and staff) ----------
  async function saveDriver(driverId, patch) {
    if (!on()) return S.saveDriver(driverId, patch);
    const row = { updated_at: new Date().toISOString() }; if ("vehicleId" in patch) row.vehicle_id = patch.vehicleId || null; if ("photo" in patch) row.photo_url = patch.photo || null;
    await after(await sb().from("drivers").update(row).eq("id", driverId));
  }
  async function uploadDriverPhoto(driverId, file) {
    if (!/^image\//.test(file.type)) throw new Error("Choose a photo (JPG, PNG or WebP).");
    const blob = await C.shrink(file, 600);
    if (!on()) { const url = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); }); return saveDriver(driverId, { photo: url }); }
    const path = `drivers/${driverId}-${Date.now()}.jpg`;
    err(await sb().storage.from("product-photos").upload(path, blob, { contentType: "image/jpeg", upsert: false }));
    return saveDriver(driverId, { photo: sb().storage.from("product-photos").getPublicUrl(path).data.publicUrl });
  }
  async function saveVehicle(v) {
    if (!on()) return S.saveVehicle(v);
    const plate = String(v.reg || "").trim().toUpperCase(); if (!plate) throw new Error("Enter the number plate.");
    if (v.id) await after(await sb().from("vehicles").update({ plate, type: (v.desc || "").trim(), active: v.active !== false }).eq("id", v.id));
    else { const db = S.load(); const id = "V" + String(Math.max(0, ...db.vehicles.map((x) => parseInt(String(x.id).slice(1), 10) || 0)) + 1).padStart(2, "0"); await after(await sb().from("vehicles").insert({ id, plate, type: (v.desc || "").trim() })); }
  }

  // ---------- live updates ----------
  let channel = null, timer = null, poll = null; const subs = [];
  function changed() { clearTimeout(timer); timer = setTimeout(async () => { await sync(); subs.forEach((f) => f()); }, 400); }
  function subscribe(fn) {
    subs.push(fn);
    if (!on() || channel) return;
    channel = sb().channel("yao-live-" + app);
    ["orders", "deliveries", "drivers"].forEach((t) => channel.on("postgres_changes", { event: "*", schema: "public", table: t }, changed));
    channel.subscribe();
    poll = setInterval(() => { if (document.visibilityState === "visible") changed(); }, 30000);
  }
  function unsubscribe() { if (channel) { sb().removeChannel(channel); channel = null; } clearInterval(poll); }

  // Links that open Google Maps (no key needed).
  const navUrl = (lat, lng, address) => "https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=" + encodeURIComponent(lat != null ? lat + "," + lng : address || "");
  const mapUrl = (lat, lng, address) => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(lat != null ? lat + "," + lng : address || "");
  const waUrl = (phone) => { const d = String(phone || "").replace(/\D/g, ""); return d ? "https://wa.me/" + (d.startsWith("0") ? "233" + d.slice(1) : d) : null; };

  window.YaoOrders = {
    get online() { return on(); }, me, isMine, sync, drivers, driverFor,
    placeOrder, setStatus, cancelMine, confirmPayment, assign, unassign, respond, start, complete, presence, createPreOrder, cancelPreOrder, markRead,
    saveDriver, uploadDriverPhoto, saveVehicle, subscribe, unsubscribe, navUrl, mapUrl, waUrl,
  };
})();
