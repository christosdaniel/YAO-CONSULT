/* Yao Consult — company web app (staff, admin, driver). Runs in any browser,
 * nothing to install. Every page checks the signed-in user's role (FR16).
 */
(function () {
  "use strict";
  const B = window.YAO_BASE || "";
  const C = window.YaoCatalogue, O = window.YaoOrders;
  const S = window.YaoStore, $ = (s, el = document) => el.querySelector(s), esc = S.esc, fmt = S.fmt, dt = S.dt;
  const root = $("#root");
  const ROLE_LABEL = { admin: "Admin (Manager)", staff: "Warehouse Staff", driver: "Driver" };

  function toast(msg) { document.querySelectorAll(".toast").forEach((x) => x.remove()); const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2800); }
  function route() { const h = location.hash.replace(/^#\/?/, ""); const [path, qs] = h.split("?"); return { parts: (path || "").split("/"), params: new URLSearchParams(qs || "") }; }
  const tone = (s) => (/Delivered|Collected|Cleared|Paid|Fulfilled|In stock/.test(s) ? "success" : /Awaiting|Pending|Low|Pay on|Waiting|New delivery/.test(s) ? "warning" : /Out of stock|Cancelled|Declined|Disabled|Not in use/.test(s) ? "danger" : "info");
  const badge = (s) => `<span class="badge ${tone(s)}">${esc(s)}</span>`;
  const thumb = (p) => { const u = S.photoUrl(p); return `<span class="thumb">${u ? `<img src="${u}" alt="">` : esc(p.name.slice(0, 2).toUpperCase())}</span>`; };
  const userName = (id) => { const u = S.load().users.find((x) => x.id === id); return u ? u.name : "Customer (online)"; };

  function modal(title, body, actions) {
    const back = document.createElement("div"); back.className = "modal-back";
    back.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><header><h3 style="margin:0">${title}</h3><span class="spacer"></span><button class="btn ghost sm" data-x>${icon("x", 18)}</button></header><div class="body">${body}</div><footer></footer></div>`;
    const close = () => back.remove();
    back.querySelector("[data-x]").onclick = close; back.onclick = (e) => { if (e.target === back) close(); };
    const foot = back.querySelector("footer");
    (actions || []).forEach(([label, cls, fn]) => { const b = document.createElement("button"); b.className = "btn " + (cls || ""); b.textContent = label; b.onclick = () => { try { if (fn(back) !== false) close(); } catch (e) { const er = back.querySelector(".err"); if (er) er.innerHTML = `<div class="form-error">${esc(e.message)}</div>`; else toast(e.message); } }; foot.appendChild(b); });
    document.body.appendChild(back); return back;
  }

  // ---------- login ----------
  function loginPage() {
    root.innerHTML = `<div class="login-page"><div class="login-side"><span class="brand"><img src="${B}assets/logo.png" alt="Yao Consult"></span>
      <div><h1 style="font-size:40px">Warehouse management, in your browser.</h1><p style="opacity:.85;font-size:17px;max-width:480px">Take phone and walk-in orders, track stock in cartons, get low-stock alerts, confirm payments and log every delivery. Works on any PC, laptop, tablet or phone, with nothing to install.</p></div>
      <div class="small" style="opacity:.7">Main Warehouse · Tantra Hills, Accra · Staff access only</div></div>
      <div class="login-form"><form id="f">
        <div><h1 style="margin:0">Staff sign in</h1><p class="muted" style="margin:6px 0 0">Use the account your administrator created for you.</p></div>
        <div class="field"><label>Email</label><input class="input" name="email" type="email" required autocomplete="username"></div>
        <div class="field"><label>Password</label><input class="input" name="password" type="password" required autocomplete="current-password"></div>
        <div id="err"></div>
        <button class="btn block">${icon("lock", 16)} Sign in</button>
        <div class="small muted"><a href="#/forgot">Forgot your password?</a> We send a reset code to your phone, or an administrator can reset it.</div>
        <div class="demo-box"><b>Demo accounts</b> (click to fill in):
          <div class="role-tabs" style="margin-top:8px"><button type="button" data-demo="admin@yao.demo|admin123">Admin</button><button type="button" data-demo="staff@yao.demo|staff123">Warehouse staff</button><button type="button" data-demo="driver@yao.demo|driver123">Driver</button></div></div>
      </form></div></div>`;
    const f = $("#f");
    root.querySelectorAll("[data-demo]").forEach((b) => (b.onclick = () => { const [e, p] = b.dataset.demo.split("|"); f.email.value = e; f.password.value = p; root.querySelectorAll("[data-demo]").forEach((x) => x.classList.toggle("on", x === b)); }));
    f.onsubmit = async (e) => {
      e.preventDefault();
      try { const u = await S.login("staff", f.email.value, f.password.value); if (u.role === "driver") await O.presence(true, u); await C.sync("company"); await O.sync("company"); live(); location.hash = "#/" + S.ROLE_PAGES[u.role][0]; render(); }
      catch (err) { $("#err").innerHTML = `<div class="form-error">${esc(err.message)}</div>`; }
    };
  }

  function forgotPage() {
    let step = 1, email = "", sent = null;
    const draw = () => {
      root.innerHTML = `<div class="login-page"><div class="login-side"><span class="brand"><img src="${B}assets/logo.png" alt="Yao Consult"></span>
        <div><h1 style="font-size:40px">Reset your password</h1><p style="opacity:.85;font-size:17px;max-width:480px">Enter the email on your staff account. A 6-digit code is sent to the phone number on file.</p></div>
        <div class="small" style="opacity:.7">If you no longer have that phone, ask an administrator to reset your password.</div></div>
        <div class="login-form"><form id="fp">
          <div><h1 style="margin:0">${step === 1 ? "Forgot password" : "Enter your code"}</h1><p class="muted" style="margin:6px 0 0"><a href="#/login">← Back to sign in</a></p></div>
          ${step === 1 ? `<div class="field"><label>Email</label><input class="input" name="email" type="email" required value="${esc(email)}"></div><div id="err"></div><button class="btn block">Send reset code</button>`
          : `<div class="demo-box"><b>Prototype:</b> the code would be sent by SMS to ${esc(sent.phone || "your phone")}. Your code is <b id="code">${sent.code}</b></div>
            <div class="field"><label>6-digit code</label><input class="input" name="code" inputmode="numeric" maxlength="6" required></div>
            <div class="field"><label>New password (8+ characters)</label><input class="input" name="password" type="password" minlength="8" required autocomplete="new-password"></div>
            <div id="err"></div><button class="btn block">Set new password</button>`}
        </form></div></div>`;
      $("#fp").onsubmit = async (e) => {
        e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
        try {
          if (step === 1) {
            email = d.email; sent = await S.requestReset("staff", email);
            if (sent.link) { $("#fp").innerHTML = `<div><h1 style="margin:0">Check your email</h1><p class="muted" style="margin:6px 0 0"><a href="#/login">← Back to sign in</a></p></div><div class="form-ok">If a staff account exists for <b>${esc(email)}</b>, we have emailed a link to reset the password. Open it on this device. No access to that email? Ask an administrator to set a temporary password.</div>`; return; }
            step = 2; draw();
          }
          else { await S.resetPassword("staff", email, d.code, d.password); toast("Password changed. Please sign in."); location.hash = "#/login"; }
        } catch (err) { $("#err").innerHTML = `<div class="form-error">${esc(err.message)}</div>`; }
      };
    };
    draw();
  }

  // Set a new password after opening the link from the reset email.
  function resetPage() {
    root.innerHTML = `<div class="login-page"><div class="login-side"><span class="brand"><img src="${B}assets/logo.png" alt="Yao Consult"></span><div><h1 style="font-size:40px">Choose a new password</h1></div><div></div></div>
      <div class="login-form"><form id="np"><div><h1 style="margin:0">New password</h1><p class="muted" style="margin:6px 0 0"><a href="#/login">← Back to sign in</a></p></div>
        <div class="field"><label>New password (8+ characters)</label><input class="input" name="password" type="password" minlength="8" required autocomplete="new-password"></div><div id="err"></div><button class="btn block">Save new password</button></form></div></div>`;
    $("#np").onsubmit = async (e) => {
      e.preventDefault();
      try { await YaoAuth.setNewPassword(e.target.password.value); toast("Password changed. Please sign in."); location.hash = "#/login"; render(); }
      catch (err) { $("#err").innerHTML = `<div class="form-error">${esc(err.message)}</div>`; }
    };
  }

  function myAccount(u) {
    modal("My account", `<div class="stack">
      <div class="field"><label>Name</label><input class="input" id="mn" value="${esc(u.name)}"></div>
      <div class="field"><label>Phone (for reset codes)</label><input class="input" id="mp" value="${esc(u.phone || "")}"></div>
      <div class="small muted">${esc(u.email)} · ${ROLE_LABEL[u.role]}</div>
      <hr style="border:0;border-top:1px solid var(--line);width:100%">
      <b>Change password</b>
      <div class="field"><label>Current password</label><input class="input" id="mc" type="password" autocomplete="current-password"></div>
      <div class="field"><label>New password (8+ characters)</label><input class="input" id="mw" type="password" autocomplete="new-password"></div>
      <div class="err"></div></div>`,
      [["Close", "outline", () => true], ["Save", "", (m) => {
        S.updateProfile(u.id, { name: m.querySelector("#mn").value, phone: m.querySelector("#mp").value });
        const c = m.querySelector("#mc").value, w = m.querySelector("#mw").value;
        if (c || w) { S.changePassword(u.id, c, w).then(() => { toast("Details and password saved"); render(); }).catch((e) => { toast(e.message); }); }
        else { toast("Details saved"); render(); }
      }]]);
  }

  // ---------- shell ----------
  const NAV = [
    ["MY DELIVERIES"], ["my-deliveries", "truck", "My deliveries"], ["history", "history", "Delivery history"],
    ["OPERATIONS"], ["dashboard", "chart", "Dashboard"], ["new-order", "plus", "New order"], ["orders", "list", "Orders"], ["preorders", "hourglass", "Pre-orders"], ["customers", "users", "Customers"],
    ["WAREHOUSE"], ["stock", "package", "Stock"], ["offers", "tag", "Offers"], ["alerts", "alert", "Low-stock alerts"], ["activity", "history", "Stock activity"],
    ["FINANCE & FLEET"], ["payments", "wallet", "Payments"], ["deliveries", "truck", "Deliveries"], ["drivers", "user", "Drivers & trucks"],
    ["ADMIN"], ["products", "tag", "Products & prices"], ["users", "users", "Users & settings"], ["logins", "lock", "Sign-in records"],
  ];
  const ACTIVE = /^(Assigned|Accepted|On the way)$/;
  const needsDriver = (o) => o.fulfilment === "Delivery" && /^(Confirmed|Preparing)$/.test(o.status) && !(o.delivery && ACTIVE.test(o.delivery.status));
  const myJobs = (db, u) => { const me = O.me(u); return db.orders.flatMap((o) => (o.deliveries || []).filter((d) => d.driverId === me).map((d) => ({ o, d }))); };
  function counts(db, u) {
    return {
      orders: db.orders.filter((o) => !/Delivered|Collected|Cancelled/.test(o.status)).length,
      preorders: db.preorders.filter((p) => p.status === "Pending").length,
      alerts: db.alerts.filter((a) => !a.resolved).length,
      payments: db.orders.filter((o) => o.status !== "Cancelled" && !/Cleared|Paid/.test(o.payment.status)).length,
      deliveries: db.orders.filter(needsDriver).length,
      "my-deliveries": u.role === "driver" ? myJobs(db, u).filter((x) => ACTIVE.test(x.d.status)).length : 0,
    };
  }
  function shell(u, page, title, sub, html) {
    const db = S.load(); const allowed = S.ROLE_PAGES[u.role]; const c = counts(db, u);
    const items = []; let pendingSec = null;
    NAV.forEach((n) => { if (n.length === 1) { pendingSec = n[0]; return; } if (!allowed.includes(n[0])) return; if (pendingSec) { items.push(`<div class="sec">${pendingSec}</div>`); pendingSec = null; } const k = c[n[0]]; items.push(`<a class="nav ${page === n[0] ? "on" : ""}" href="#/${n[0]}">${icon(n[1], 18)} ${n[2]}${k ? `<span class="count ${n[0] === "alerts" ? "red" : ""}">${k}</span>` : ""}</a>`); });
    root.innerHTML = `<div class="app-shell"><aside class="sidebar" id="sb"><div class="brand"><img src="${B}assets/logo.png" alt="Yao Consult"></div>${items.join("")}
      <div class="me"><button class="me-btn" id="me" title="My account"><span class="avatar">${esc(u.name.split(" ").map((w) => w[0]).join("").slice(0, 2))}</span><div style="min-width:0"><div style="font-weight:600;font-size:13px">${esc(u.name)}</div><div class="small" style="opacity:.75">${ROLE_LABEL[u.role]}</div></div></button><span class="spacer"></span><button class="btn ghost sm" id="logout" title="Sign out" style="color:#fff">${icon("logout", 18)}</button></div></aside>
      <main><div class="topbar"><button class="btn ghost sm menu-btn" id="menu">${icon("menu", 22)}</button><div><h1>${title}</h1><div class="small muted">${sub || ""}</div></div><span class="spacer"></span>
        ${u.role !== "driver" ? `<form class="search" id="gs" style="flex:0 1 320px">${icon("search", 16)}<input placeholder="Search product or order no."></form>` : ""}
        <span class="date small" style="border:1px solid var(--line);border-radius:9px;padding:8px 12px">${icon("clock", 14)} ${new Date().toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span>
        ${allowed.includes("alerts") ? `<a class="bell" href="#/alerts" title="Low-stock alerts">${icon("bell", 18)}${c.alerts ? `<span class="n">${c.alerts}</span>` : ""}</a>` : ""}</div>
      <div class="content">${html}</div></main></div>`;
    $("#logout").onclick = async () => { if (u.role === "driver") await O.presence(false, u); O.unsubscribe(); S.logout("staff"); location.hash = "#/login"; render(); };
    $("#me").onclick = () => myAccount(u);
    $("#menu").onclick = () => $("#sb").classList.toggle("open");
    const gs = $("#gs"); if (gs) gs.onsubmit = (e) => { e.preventDefault(); const q = gs.querySelector("input").value.trim(); location.hash = /^YC-/i.test(q) ? "#/orders/" + q.toUpperCase() : "#/stock?q=" + encodeURIComponent(q); };
  }

  // ---------- small helpers ----------
  const lowAt = (p) => p.threshold * (S.perCarton(p) || 1); // thresholds are set in cartons
  const level = (p) => (p.stock === 0 ? badge("Out of stock") : p.stock <= lowAt(p) ? badge("Low stock") : badge("In stock"));
  const lineText = (l) => S.qtyText(l.qty, l.per) + " × " + esc(l.name);
  const initials = (n) => esc(String(n || "?").split(" ").map((w) => w[0]).join("").slice(0, 2));
  const face = (d, lg) => (d && d.photo ? `<img class="avatar ${lg ? "lg" : ""}" src="${esc(S.photoSrc ? S.photoSrc(d.photo) : d.photo)}" alt="">` : `<span class="avatar ${lg ? "lg" : ""}">${initials(d && d.name)}</span>`);
  // A driver who signed in but has not been seen for 10 minutes (phone closed, no signal) is shown as offline.
  const statusOf = (d) => (d.online && d.lastSeen && Date.now() - new Date(d.lastSeen) > 10 * 60000 ? "Offline" : d.status);
  const dstat = (s) => `<span class="dstat ${{ Available: "available", "Order given": "given", "On delivery": "on" }[s] || ""}">${esc(s)}</span>`;
  const driverById = (id) => O.drivers().find((d) => d.id === id) || { id, name: userName(id) };
  const truck = (id) => (S.load().vehicles || []).find((v) => v.id === id) || null;
  const truckText = (v) => (v ? `<b>${esc(v.reg)}</b> · ${esc(v.desc || "")}` : '<span class="muted">No truck</span>');
  const tel = (p) => (p ? `<a href="tel:${esc(p)}">${esc(p)}</a>` : "");
  const waLink = (p, label) => { const w = O.waUrl(p); return w ? `<a href="${w}" target="_blank" rel="noopener">${label || "WhatsApp"}</a>` : ""; };
  const ago = (iso) => { if (!iso) return "never"; const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : dt(iso); };
  const dayKey = (iso) => (iso ? new Date(iso).toLocaleDateString("en-CA") : "");
  const todayKey = () => new Date().toLocaleDateString("en-CA");
  const toCollect = (o) => o.payment.method === "Cash" && !/Paid|Cleared/.test(o.payment.status);
  // Runs an async modal action: keeps the modal open and shows the error if it fails.
  function run(m, fn) {
    const btns = m.querySelectorAll("footer .btn"); btns.forEach((b) => (b.disabled = true));
    Promise.resolve().then(() => fn(m)).then((keep) => { if (keep !== false) m.remove(); render(); })
      .catch((e) => { btns.forEach((b) => (b.disabled = false)); const er = m.querySelector(".err"); if (er) er.innerHTML = `<div class="form-error">${esc(e.message)}</div>`; else toast(e.message); });
    return false;
  }
  const busy = (b, fn) => async () => { b.disabled = true; try { await fn(); } catch (e) { toast(e.message); } b.disabled = false; render(); };

  // ---------- pages ----------
  function dashboard(u) {
    const db = S.load(); const today = new Date().toDateString();
    const todays = db.orders.filter((o) => new Date(o.created).toDateString() === today && o.status !== "Cancelled");
    const alerts = db.alerts.filter((a) => !a.resolved);
    const cheques = db.orders.filter((o) => o.payment.status === "Pending clearance");
    const pendingDel = db.orders.filter((o) => o.fulfilment === "Delivery" && !/Delivered|Cancelled/.test(o.status));
    const drivers = O.drivers(); const avail = drivers.filter((d) => statusOf(d) === "Available").length;
    const kpi = (href, ic, cls, label, val, detail) => `<a class="kpi" href="${href}"><div class="top"><span class="ib ${cls}">${icon(ic, 20)}</span>${label}</div><b>${val}</b><span class="small muted">${detail}</span></a>`;
    shell(u, "dashboard", "Dashboard", "Main Warehouse overview · Tantra Hills", `
      <div class="kpis">
        ${kpi("#/orders", "list", "", "Orders today", todays.length, fmt(todays.reduce((s, o) => s + o.total, 0)) + " in sales")}
        ${kpi("#/alerts", "alert", "red", "Low-stock products", alerts.length, alerts.filter((a) => a.qty === 0).length + " out of stock")}
        ${kpi("#/payments", "wallet", "amber", "Cheques pending", cheques.length, fmt(cheques.reduce((s, o) => s + o.total, 0)) + " awaiting clearance")}
        ${kpi("#/deliveries", "truck", "green", "Deliveries open", pendingDel.length, db.orders.filter(needsDriver).length + " need a driver · " + avail + " driver" + (avail === 1 ? "" : "s") + " available")}
      </div>
      <div class="cols-2">
        <div class="panel"><header><h3>Recent orders</h3><span class="spacer"></span><a class="btn outline sm" href="#/new-order">${icon("plus", 14)} New order</a></header>
          <div class="table-wrap" style="border:0;border-radius:0"><table class="table"><thead><tr><th>Order</th><th>Customer</th><th>Source</th><th>Fulfilment</th><th>Status</th><th class="num">Total</th></tr></thead><tbody>
          ${db.orders.slice(0, 7).map((o) => `<tr><td><a href="#/orders/${o.id}"><b>${o.id}</b></a><div class="small muted">${dt(o.created)}</div></td><td>${esc(o.customerName)}</td><td>${esc(o.source)}</td><td>${esc(o.fulfilment)}</td><td>${badge(o.status)}</td><td class="num">${fmt(o.total)}</td></tr>`).join("") || '<tr><td colspan="6" class="muted">No orders yet.</td></tr>'}
          </tbody></table></div></div>
        <div class="panel"><header><h3>${icon("truck", 18)} Drivers</h3><span class="spacer"></span><a class="small" href="#/deliveries">Deliveries</a></header><div class="pbody">
          ${drivers.map((d) => `<div class="driver-row">${face(d)}<div style="flex:1;min-width:0"><b class="small">${esc(d.name)}</b><div class="small muted">${esc(d.plate || "No usual truck")}${d.currentOrder ? ` · <a href="#/orders/${d.currentOrder}">${d.currentOrder}</a>` : ""}</div></div>${dstat(statusOf(d))}</div>`).join("") || '<div class="muted small">No drivers yet. Add a user with the Driver role under Users & settings.</div>'}</div></div>
      </div>
      <div class="cols-2">
        <div class="panel"><header><h3>${icon("alert", 18)} Low-stock alerts</h3><span class="spacer"></span><a class="small" href="#/alerts">View all</a></header>
          ${alerts.slice(0, 6).map((a) => { const p = S.product(a.productId); return `<div class="list-row"><div style="flex:1;min-width:0"><b class="small">${esc(p.name)}</b><div class="small muted">${esc(p.pack)} · threshold ${p.threshold} ctn</div></div>${badge(p.stock === 0 ? "Out of stock" : "Low · " + S.stockText(p))}<button class="btn sm outline" data-restock="${p.id}">Restock</button></div>`; }).join("") || '<div class="pbody muted">No alerts. All products are above their thresholds.</div>'}
        </div>
        <div class="panel"><header><h3>${icon("hourglass", 18)} Pending pre-orders</h3><span class="spacer"></span><a class="small" href="#/preorders">View all</a></header>
          ${db.preorders.filter((p) => p.status === "Pending").slice(0, 5).map((po) => { const p = S.product(po.productId); return `<div class="list-row"><div style="flex:1"><b class="small">${esc(p.name)}</b><div class="small muted">${esc(po.customerName)} · ${S.qtyText(po.qty, po.per)} · ${dt(po.created)}</div></div>${badge("Stock " + S.stockText(p))}</div>`; }).join("") || '<div class="pbody muted">No pending pre-orders.</div>'}</div>
      </div>`);
    bindRestock(u);
  }

  // Cartons + loose bottles input (bottles only when the pack size is known).
  const qtyFields = (p, idc, idb, cartons, bottles, label) => { const n = S.perCarton(p); return `<div class="row"><div class="field" style="flex:1"><label>${label} cartons</label><input class="input" id="${idc}" type="number" min="0" value="${cartons}"></div><div class="field" style="flex:1" data-btl><label>+ loose bottles</label><input class="input" id="${idb}" type="number" min="0" value="${bottles}" ${n ? "" : "disabled"}></div></div>`; };
  const perField = (p) => `<div class="field"><label>Bottles / cans per carton</label><input class="input" id="pc-n" type="number" min="1" max="1000" value="${S.perCarton(p) || ""}" placeholder="e.g. 24"><span class="small muted">${S.perCarton(p) ? "Change only if the pack size is different." : "Not set yet: until it is, this product is sold by the carton only and stock is counted in cartons."}</span></div>`;
  async function savePer(m, p, u) {
    const v = m.querySelector("#pc-n").value.trim(); const n = v ? parseInt(v, 10) : null;
    if (n != null && !(n >= 1 && n <= 1000)) throw new Error("Bottles per carton must be between 1 and 1000.");
    if (n && n !== S.perCarton(p)) await C.setPerCarton(p.id, n, u.id);
    return S.product(p.id);
  }
  const unitsFrom = (m, p, idc, idb) => { const n = S.perCarton(p); const c = parseInt(m.querySelector("#" + idc).value, 10) || 0, b = n ? parseInt(m.querySelector("#" + idb).value, 10) || 0 : 0; if (c < 0 || b < 0) throw new Error("Quantities cannot be negative."); return c * (n || 1) + b; };
  const wirePer = (m) => { const n = m.querySelector("#pc-n"); n.oninput = () => m.querySelectorAll("[data-btl] input").forEach((i) => (i.disabled = !(parseInt(n.value, 10) > 0))); };

  function bindRestock(u) { root.querySelectorAll("[data-restock]").forEach((b) => (b.onclick = () => restockModal(u, b.dataset.restock))); }
  function restockModal(u, productId) {
    const db = S.load(); const p = S.product(productId);
    const pend = db.preorders.filter((x) => x.productId === p.id && x.status === "Pending");
    const m = modal("Record restock", `<div class="stack"><div class="row">${thumb(p).replace('class="thumb"', 'class="thumb" style="width:48px;height:52px;border-radius:8px;overflow:hidden;display:grid;place-items:center;background:#eee"')}<div><b>${esc(p.name)}</b><div class="small muted">${esc(p.pack)} · now ${S.stockText(p)} · threshold ${p.threshold} ctn</div></div></div>
      ${perField(p)}
      ${qtyFields(p, "rq", "rb", Math.max(p.threshold * 2 - Math.floor(p.stock / (S.perCarton(p) || 1)), 50), 0, "Received:")}
      <div class="field"><label>Supplier / delivery note reference</label><input class="input" id="rr" placeholder="e.g. GRN-2026-118"></div>
      ${pend.length ? `<div class="note">${icon("hourglass", 14)} ${pend.length} pending pre-order(s) will be turned into orders automatically, oldest first.</div>` : ""}
      <div class="err"></div></div>`,
      [["Cancel", "outline", () => true], ["Save restock", "", (mm) => run(mm, async () => {
        const q = await savePer(mm, p, u); const units = unitsFrom(mm, q, "rq", "rb"); if (!(units > 0)) throw new Error("Enter the quantity received.");
        const r = await C.restock(p.id, units, u.id, mm.querySelector("#rr").value.trim());
        toast(`Stock is now ${S.stockText(r.product)}` + (r.fulfilled.length ? ` · ${r.fulfilled.length} pre-order(s) fulfilled` : ""));
      })]]);
    wirePer(m);
  }

  function newOrder(u) {
    const db = S.load(); let lines = []; let q = ""; let catF = ""; let src = "Phone"; let fulfil = "Pickup";
    const loc = { lat: null, lng: null };
    const keep = () => { const g = (id) => { const e = $("#" + id); return e ? e.value : ""; }; return { cn: g("cn"), cp: g("cp"), fa: g("fa"), fl: g("fl"), pm: g("pm") || "Cash" }; };
    let form = { cn: "", cp: "", fa: "", fl: "", pm: "Cash" };
    const draw = () => {
      const res = db.products.filter((p) => (!catF || p.cat === catF) && (!q || p.name.toLowerCase().includes(q.toLowerCase()))).slice(0, 60);
      const priced = S.priceLines(lines);
      const total = priced.reduce((s, l) => s + l.subtotal, 0);
      $("#pos").innerHTML = `<div class="panel"><header><h3>Products</h3><span class="spacer"></span></header>
        <div class="pbody" style="display:flex;gap:10px;flex-wrap:wrap"><input class="input" id="pq" placeholder="Search product name…" value="${esc(q)}" style="flex:1;min-width:200px"><select class="input" id="pc" style="width:auto"><option value="">All categories</option>${window.YAO_CATEGORIES.map((c) => `<option ${c === catF ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div>
        <div class="results">${res.map((p) => `<div class="prod-row">${thumb(p)}<div style="flex:1;min-width:0"><b class="small">${esc(p.name)}</b><div class="small muted">${esc(p.pack)} · W ${fmt(p.w)} · R ${fmt(p.r)}${S.perCarton(p) ? " · btl " + fmt(S.basePrice(p, "bottle")) : ""}</div></div>${p.stock === 0 ? badge("Out of stock") : `<span class="small muted">${S.stockText(p)}</span>`}<button class="btn sm ${p.stock === 0 ? "outline" : ""}" data-pick="${p.id}" ${p.w == null && p.r == null ? "disabled" : ""}>${p.stock === 0 ? "Pre-order" : "Add"}</button></div>`).join("")}</div></div>
      <div class="panel"><header><h3>Order details</h3></header><div class="pbody stack">
        <div class="field"><label>Order source</label><div class="role-tabs">${["Phone", "Walk-in", "WhatsApp"].map((x) => `<button type="button" class="${x === src ? "on" : ""}" data-src="${x}">${x}</button>`).join("")}</div></div>
        <div class="field"><label>Customer / business name</label><input class="input" id="cn" placeholder="e.g. Osu Lounge & Bar" value="${esc(form.cn)}"></div>
        <div class="field"><label>Phone</label><input class="input" id="cp" placeholder="024 000 0000" value="${esc(form.cp)}"></div>
        <div>${priced.length ? priced.map((l, i) => `<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line);flex-wrap:wrap"><div style="flex:1;min-width:140px"><b class="small">${esc(l.name)}</b><div class="small muted">${fmt(l.unit)} per ${l.per} · <span class="badge ${l.tier === "Wholesale" ? "info" : "neutral"}">${l.tier}</span></div></div>
          ${l.perCarton ? `<select class="input" data-per="${i}" style="width:auto;padding:6px 8px"><option value="carton" ${l.per !== "bottle" ? "selected" : ""}>Cartons</option><option value="bottle" ${l.per === "bottle" ? "selected" : ""}>Bottles</option></select>` : '<span class="small muted">Cartons</span>'}
          <div class="qty"><button data-d="-1" data-i="${i}">−</button><input value="${l.qty}" data-qi="${i}"><button data-d="1" data-i="${i}">+</button></div><b class="small" style="width:90px;text-align:right">${fmt(l.subtotal)}</b></div>`).join("") : '<div class="muted small">Add products from the list.</div>'}</div>
        <div class="row"><span class="badge info">${priced.length ? S.orderType(priced) : "—"}</span><span class="spacer"></span><b style="font-size:20px">${fmt(total)}</b></div>
        <div class="field"><label>Fulfilment</label><select class="input" id="ff"><option ${fulfil === "Pickup" ? "selected" : ""}>Pickup</option><option ${fulfil === "Delivery" ? "selected" : ""}>Delivery</option></select></div>
        ${fulfil === "Delivery" ? `<div class="field"><label>Delivery address</label><input class="input" id="fa" value="${esc(form.fa)}"></div><div class="field"><label>Landmark</label><input class="input" id="fl" value="${esc(form.fl)}"></div>
          <div class="map" id="pos-map"></div><div class="small muted">Optional: tap the map to drop a pin for the driver. <button type="button" class="btn ghost sm" id="find">Find address</button></div>` : ""}
        <div class="field"><label>Payment method</label><select class="input" id="pm">${["Cash", "MoMo", "Bank transfer", "Bank cheque"].map((x) => `<option ${x === form.pm ? "selected" : ""}>${x}</option>`).join("")}</select></div>
        <div class="small muted" id="pmn">${form.pm === "Bank cheque" ? "The order stays Pending until the cheque has cleared (record it under Payments)." : ""}</div>
        <div class="err"></div>
        <button class="btn block" id="save" ${priced.length ? "" : "disabled"}>Save order</button></div></div>`;
      const redraw = () => { form = keep(); draw(); };
      $("#pq").oninput = (e) => { q = e.target.value; redraw(); const i = $("#pq"); i.focus(); i.setSelectionRange(q.length, q.length); };
      $("#pc").onchange = (e) => { catF = e.target.value; redraw(); };
      const fits = (l) => { const p = S.product(l.productId); if (S.unitsOf(p, l.qty, l.per) > p.stock) { toast(`Only ${S.stockText(p)} of ${p.name} in stock`); return false; } return true; };
      root.querySelectorAll("[data-pick]").forEach((b) => (b.onclick = () => { const p = S.product(b.dataset.pick); if (p.stock === 0) return preorderModal(u, p); const l = lines.find((x) => x.productId === p.id && x.per === "carton"); if (l) { l.qty++; if (!fits(l)) l.qty--; } else { const n = { productId: p.id, qty: 1, per: "carton" }; if (S.unitsOf(p, 1, "carton") > p.stock && S.perCarton(p)) n.per = "bottle"; lines.push(n); } redraw(); }));
      root.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => { const l = lines[Number(b.dataset.i)]; l.qty += Number(b.dataset.d); if (!fits(l)) l.qty -= Number(b.dataset.d); lines = lines.filter((x) => x.qty > 0); redraw(); }));
      root.querySelectorAll("[data-qi]").forEach((i) => (i.onchange = () => { const l = lines[Number(i.dataset.qi)]; const old = l.qty; l.qty = Math.max(0, parseInt(i.value, 10) || 0); if (!fits(l)) l.qty = old; lines = lines.filter((x) => x.qty > 0); redraw(); }));
      root.querySelectorAll("[data-per]").forEach((s) => (s.onchange = () => { const l = lines[Number(s.dataset.per)]; l.per = s.value; if (!fits(l)) l.qty = 1; redraw(); }));
      root.querySelectorAll("[data-src]").forEach((b) => (b.onclick = () => { src = b.dataset.src; root.querySelectorAll("[data-src]").forEach((x) => x.classList.toggle("on", x === b)); }));
      $("#ff").onchange = (e) => { fulfil = e.target.value; redraw(); };
      $("#pm").onchange = (e) => { $("#pmn").textContent = e.target.value === "Bank cheque" ? "The order stays Pending until the cheque has cleared (record it under Payments)." : ""; };
      if (fulfil === "Delivery") {
        const pin = YaoMap.picker($("#pos-map"), { lat: loc.lat, lng: loc.lng, onChange: (p) => Object.assign(loc, p) });
        $("#find").onclick = async () => { try { await pin.search([$("#fa").value, $("#fl").value].filter(Boolean).join(", ")); } catch (e) { toast(e.message); } };
      }
      $("#save").onclick = async (ev) => {
        const btn = ev.currentTarget;
        try {
          const f = keep(); if (!f.cn.trim()) throw new Error("Enter the customer or business name.");
          if (fulfil === "Delivery" && !f.fa.trim() && loc.lat == null) throw new Error("Enter the delivery address or drop a pin on the map.");
          btn.disabled = true;
          const o = await O.placeOrder({ customerName: f.cn.trim(), phone: f.cp.trim(), source: src, items: lines, fulfilment: fulfil, address: f.fa.trim(), landmark: f.fl.trim(), lat: fulfil === "Delivery" ? loc.lat : null, lng: fulfil === "Delivery" ? loc.lng : null, method: f.pm, userId: u.id });
          toast(`Order ${o.id} saved`); location.hash = "#/orders/" + o.id;
        } catch (e) { btn.disabled = false; root.querySelector(".err").innerHTML = `<div class="form-error">${esc(e.message)}</div>`; }
      };
    };
    shell(u, "new-order", "New order", "Record a phone, WhatsApp or walk-in order, by the carton or by the bottle", `<div class="pos" id="pos"></div>`);
    draw();
  }

  function preorderModal(u, p) {
    modal("Pre-order: " + esc(p.name), `<div class="stack"><div class="note warn">This product is out of stock. The pre-order becomes an order automatically when a restock is recorded.</div>
      <div class="field"><label>Customer / business name</label><input class="input" id="pn"></div><div class="field"><label>Phone</label><input class="input" id="pp"></div>
      <div class="row"><div class="field" style="flex:1"><label>Quantity</label><input class="input" id="pqty" type="number" min="1" value="1"></div><div class="field" style="flex:1"><label>By</label><select class="input" id="pper"><option value="carton">Cartons</option>${S.perCarton(p) ? '<option value="bottle">Bottles</option>' : ""}</select></div></div><div class="err"></div></div>`,
      [["Cancel", "outline", () => true], ["Save pre-order", "", (m) => run(m, async () => { const n = m.querySelector("#pn").value.trim(); if (!n) throw new Error("Enter the customer name."); const r = await O.createPreOrder({ customerName: n, phone: m.querySelector("#pp").value.trim(), productId: p.id, qty: parseInt(m.querySelector("#pqty").value, 10) || 1, per: m.querySelector("#pper").value, userId: u.id }); toast(`Pre-order ${r.po.id} saved`); })]]);
  }

  const STATUSES = ["Awaiting payment", "Received", "Confirmed", "Preparing", "Ready for pickup", "Driver assigned", "Out for delivery", "Delivered", "Collected", "Cancelled"];
  function orders(u, r) {
    if (r.parts[1]) return orderDetail(u, r.parts[1]);
    const db = S.load(); const st = r.params.get("status") || "", src = r.params.get("source") || "";
    const list = db.orders.filter((o) => (!st || (st === "open" ? !/Delivered|Collected|Cancelled/.test(o.status) : st === "driver" ? needsDriver(o) : o.status === st)) && (!src || o.source === src));
    const qs = (k, v) => { const p = new URLSearchParams(r.params); if (v) p.set(k, v); else p.delete(k); return "#/orders?" + p; };
    shell(u, "orders", "Orders", `${db.orders.length} orders · online, phone, WhatsApp, walk-in and pre-order`, `
      <div class="filters-bar"><select class="input" id="fs"><option value="">All statuses</option><option value="open" ${st === "open" ? "selected" : ""}>Open orders</option><option value="driver" ${st === "driver" ? "selected" : ""}>Need a driver</option>${STATUSES.map((s) => `<option ${s === st ? "selected" : ""}>${s}</option>`).join("")}</select>
        <select class="input" id="fsrc"><option value="">All sources</option>${["Online", "Phone", "WhatsApp", "Walk-in", "Pre-order"].map((s) => `<option ${s === src ? "selected" : ""}>${s}</option>`).join("")}</select><span class="spacer"></span><a class="btn" href="#/new-order">${icon("plus", 16)} New order</a></div>
      <div class="table-wrap"><table class="table"><thead><tr><th>Order</th><th>Date</th><th>Customer</th><th>Items</th><th>Source</th><th>Fulfilment</th><th>Payment</th><th>Status</th><th class="num">Total</th></tr></thead><tbody>
      ${list.map((o) => `<tr><td><a href="#/orders/${o.id}"><b>${o.id}</b></a></td><td>${dt(o.created)}</td><td>${esc(o.customerName)}<div class="small muted">${esc(o.phone || "")}</div></td><td class="small">${o.lines.map(lineText).join("<br>")}</td><td>${esc(o.source)}</td><td>${esc(o.fulfilment)}</td><td>${esc(o.payment.method)}<div>${badge(o.payment.status)}</div></td><td>${badge(o.status)}${needsDriver(o) ? '<div class="small" style="color:var(--warning)">Needs a driver</div>' : ""}</td><td class="num"><b>${fmt(o.total)}</b></td></tr>`).join("") || '<tr><td colspan="9" class="muted">No orders match.</td></tr>'}
      </tbody></table></div>`);
    $("#fs").onchange = (e) => (location.hash = qs("status", e.target.value)); $("#fsrc").onchange = (e) => (location.hash = qs("source", e.target.value));
  }

  function deliveryHistory(o) {
    const list = (o.deliveries || []).slice().sort((a, b) => String(b.assignedAt).localeCompare(String(a.assignedAt)));
    if (!list.length) return "";
    return `<div class="small stack" style="gap:6px">${list.map((d) => { const dr = driverById(d.driverId); const v = truck(d.vehicleId); return `<div style="border-top:1px solid var(--line);padding-top:6px">${badge(d.status)} <b>${esc(dr.name)}</b> · ${v ? esc(v.reg) : ""}<div class="muted">Assigned ${dt(d.assignedAt)}${d.respondedAt ? " · answered " + dt(d.respondedAt) : ""}${d.startedAt ? " · left " + dt(d.startedAt) : ""}${d.deliveredAt ? " · delivered " + dt(d.deliveredAt) : ""}</div>${d.declineReason ? `<div style="color:var(--danger)">Declined: ${esc(d.declineReason)}</div>` : ""}${d.status === "Delivered" ? `<div>${d.receivedBy ? "Received by " + esc(d.receivedBy) : ""}${d.note ? " · " + esc(d.note) : ""}${d.lat != null ? ` · <a href="${O.mapUrl(d.lat, d.lng)}" target="_blank" rel="noopener">Where it was delivered</a>` : ""}</div>` : ""}</div>`; }).join("")}</div>`;
  }
  function orderDetail(u, id) {
    const db = S.load(); const o = db.orders.find((x) => x.id === id); if (!o) return shell(u, "orders", "Order not found", "", '<a href="#/orders">Back to orders</a>');
    const del = o.fulfilment === "Delivery"; const cur = o.delivery && ACTIVE.test(o.delivery.status) ? o.delivery : null;
    const done = /^(Delivered|Collected|Cancelled)$/.test(o.status);
    const actions = [];
    if (/^(Received|Awaiting payment)$/.test(o.status)) actions.push(o.status === "Awaiting payment" ? '<div class="small muted">Confirm the payment first (cheque must clear), then confirm the order.</div>' : `<button class="btn sm" data-st="Confirmed">${icon("check", 14)} Confirm order</button>`);
    if (o.status === "Confirmed") actions.push('<button class="btn sm outline" data-st="Preparing">Mark as preparing</button>');
    if (!del && /^(Confirmed|Preparing)$/.test(o.status)) actions.push('<button class="btn sm" data-st="Ready for pickup">Ready for pickup</button>');
    if (!del && o.status === "Ready for pickup") actions.push('<button class="btn sm" data-st="Collected">Mark as collected</button>');
    if (del && needsDriver(o)) actions.push(`<button class="btn sm" data-assign="${o.id}">${icon("truck", 14)} Assign driver</button>`);
    if (del && cur) actions.push('<button class="btn sm outline" data-st="Delivered" title="Use only if the driver could not record it">Record as delivered</button>');
    if (!done) actions.push('<button class="btn sm ghost" data-st="Cancelled" style="color:var(--danger)">Cancel order</button>');
    const dr = cur ? driverById(cur.driverId) : null; const v = cur ? truck(cur.vehicleId) : null;
    shell(u, "orders", "Order " + o.id, `${esc(o.source)} order · ${dt(o.created)}${o.createdBy && o.source !== "Online" ? " · recorded by " + esc(userName(o.createdBy)) : ""}`, `
      <div class="cols-2" style="margin-top:0">
        <div class="stack">
        <div class="panel"><header><h3>Items</h3><span class="spacer"></span><span class="badge info">${esc(o.orderType)}</span></header>
          <div class="table-wrap" style="border:0;border-radius:0"><table class="table"><thead><tr><th>Product</th><th>Price tier</th><th class="num">Quantity</th><th class="num">Unit price</th><th class="num">Subtotal</th></tr></thead><tbody>
          ${o.lines.map((l) => `<tr><td><b>${esc(l.name)}</b><div class="small muted">${esc(l.pack)}</div></td><td>${l.tier}</td><td class="num">${S.qtyText(l.qty, l.per)}</td><td class="num">${fmt(l.unit)}<div class="small muted">per ${l.per === "bottle" ? "bottle" : "carton"}</div></td><td class="num">${fmt(l.subtotal)}</td></tr>`).join("")}
          <tr><td colspan="4" class="num"><b>Total</b></td><td class="num"><b>${fmt(o.total)}</b></td></tr></tbody></table></div></div>
          <div class="panel"><header><h3>Customer</h3></header><div class="pbody small stack" style="gap:6px"><b>${esc(o.customerName)}</b><div>${tel(o.phone)} ${o.phone ? " · " + waLink(o.phone) : ""}</div>
            ${del ? `<div>${icon("truck", 14)} Delivery to ${esc(o.address || "—")}${o.landmark ? `<div class="muted">Landmark: ${esc(o.landmark)}</div>` : ""}</div>${YaoMap.has(o) ? `<div class="map" id="od-map"></div><a href="${O.mapUrl(o.lat, o.lng)}" target="_blank" rel="noopener">Open in Google Maps</a>` : '<div class="muted">No map pin. The driver will use the address.</div>'}` : `<div>${icon("store", 14)} Pickup at Tantra Hills</div>`}</div></div>
        </div>
        <div class="stack">
          <div class="panel"><header><h3>Status</h3><span class="spacer"></span>${badge(o.status)}</header><div class="pbody row wrap">${actions.join(" ") || '<span class="small muted">Nothing more to do.</span>'}</div></div>
          ${del ? `<div class="panel"><header><h3>${icon("truck", 18)} Delivery</h3>${cur ? `<span class="spacer"></span>${badge(cur.status === "Assigned" ? "Waiting for driver" : cur.status)}` : ""}</header><div class="pbody small stack">
            ${cur ? `<div class="driver-row" style="border:0;padding:0">${face(dr, true)}<div style="flex:1"><b>${esc(dr.name)}</b><div>${tel(dr.phone)}${dr.phone ? " · " + waLink(dr.phone) : ""}</div><div class="muted">${truckText(v)}</div></div>${dr.status ? dstat(statusOf(dr)) : ""}</div>
              ${cur.status === "Assigned" ? '<div class="note">Sent to the driver. Waiting for them to accept.</div>' : ""}
              <div class="row wrap"><button class="btn sm outline" data-assign="${o.id}" data-change="${cur.id}">Change driver or truck</button><button class="btn sm ghost" data-unassign="${cur.id}">Take back</button></div>`
              : o.status === "Delivered" ? "" : needsDriver(o) ? '<div class="muted">No driver yet.</div>' : /^(Received|Awaiting payment)$/.test(o.status) ? '<div class="muted">Confirm the order, then assign a driver.</div>' : ""}
            ${deliveryHistory(o)}</div></div>` : ""}
          <div class="panel"><header><h3>Payment</h3><span class="spacer"></span>${badge(o.payment.status)}</header><div class="pbody stack small"><div>Method: <b>${esc(o.payment.method)}</b>${o.payment.clearedAt ? ` · confirmed ${dt(o.payment.clearedAt)}` : ""}</div>
            ${!/Cleared|Paid/.test(o.payment.status) && o.status !== "Cancelled" ? `<button class="btn sm" id="pay">${o.payment.method === "Bank cheque" ? "Mark cheque as cleared" : "Confirm payment received"}</button>` : ""}${del && toCollect(o) ? '<div class="muted">The driver collects the cash on delivery.</div>' : ""}</div></div>
        </div></div>`);
    if ($("#od-map")) YaoMap.show($("#od-map"), [{ lat: db.settings.warehouseLat, lng: db.settings.warehouseLng, label: "Warehouse", kind: "wh" }, { lat: o.lat, lng: o.lng, label: esc(o.customerName), kind: "home" }]);
    root.querySelectorAll("[data-st]").forEach((b) => (b.onclick = () => {
      const s = b.dataset.st;
      if (s === "Cancelled" && !confirm("Cancel order " + o.id + "? Its stock goes back into the warehouse.")) return;
      if (s === "Delivered" && !confirm("Record order " + o.id + " as delivered without the driver?")) return;
      busy(b, async () => { await O.setStatus(o.id, s, u.id); toast(s === "Confirmed" ? "Order confirmed" + (del ? ". Now assign a driver." : "") : "Status updated"); })();
    }));
    const pay = $("#pay"); if (pay) pay.onclick = busy(pay, async () => { await O.confirmPayment(o.id, u.id); toast("Payment confirmed"); });
    bindAssign(u);
  }
  function bindAssign(u) {
    root.querySelectorAll("[data-assign]").forEach((b) => (b.onclick = () => assignModal(u, b.dataset.assign, b.dataset.change)));
    root.querySelectorAll("[data-unassign]").forEach((b) => (b.onclick = () => { if (!confirm("Take this delivery back from the driver? The order goes back to the list of orders that need a driver.")) return; busy(b, async () => { await O.unassign(b.dataset.unassign, u.id); toast("Delivery taken back"); })(); }));
  }
  function assignModal(u, orderId, changeId) {
    const db = S.load(); const o = db.orders.find((x) => x.id === orderId);
    const drivers = O.drivers().filter((d) => d.active !== false); const vehicles = (db.vehicles || []).filter((v) => v.active !== false);
    const inUse = new Set(db.orders.flatMap((x) => (x.deliveries || []).filter((d) => ACTIVE.test(d.status) && d.id !== changeId).map((d) => d.vehicleId)));
    const order = { Available: 0, "Order given": 1, "On delivery": 2, Offline: 3 };
    const list = drivers.slice().sort((a, b) => order[statusOf(a)] - order[statusOf(b)]);
    const declined = new Set((o.deliveries || []).filter((d) => d.status === "Declined").map((d) => d.driverId));
    const first = list.find((d) => statusOf(d) === "Available" && !declined.has(d.id)) || list[0];
    if (!list.length) return toast("No drivers yet. Add a user with the Driver role under Users & settings.");
    const m = modal(`${changeId ? "Change driver" : "Assign driver"} · ${o.id}`, `<div class="stack">
      <div class="small muted">${esc(o.customerName)} · ${esc(o.address || "")} · ${o.lines.map(lineText).join(", ")}</div>
      <div class="field"><label>Driver</label><div class="stack" style="gap:6px">${list.map((d) => `<label class="choice ${d === first ? "on" : ""}" style="align-items:center"><input type="radio" name="drv" value="${d.id}" ${d === first ? "checked" : ""}>${face(d)}<span style="flex:1"><strong>${esc(d.name)}</strong><span class="small muted">${esc(d.phone || "")} · usual truck ${esc(d.plate || "none")}${d.currentOrder ? " · has " + d.currentOrder : ""}${declined.has(d.id) ? " · declined this order" : ""}</span></span>${dstat(statusOf(d))}</label>`).join("")}</div></div>
      <div class="field"><label>Truck for this delivery</label><select class="input" id="veh">${vehicles.map((v) => `<option value="${v.id}">${esc(v.reg)} · ${esc(v.desc || "")}${inUse.has(v.id) ? " (out on another delivery)" : ""}</option>`).join("")}</select><span class="small muted">Defaults to the driver's usual truck. Pick another if needed.</span></div>
      <div id="offnote"></div><div class="err"></div></div>`,
      [["Cancel", "outline", () => true], [changeId ? "Send to new driver" : "Send to driver", "", (mm) => run(mm, async () => {
        const d = mm.querySelector('[name="drv"]:checked'); if (!d) throw new Error("Choose a driver."); const veh = mm.querySelector("#veh").value; if (!veh) throw new Error("Choose a truck.");
        if (changeId) await O.unassign(changeId, u.id);
        await O.assign(o.id, d.value, veh, u.id); toast(`Sent to ${driverById(d.value).name}. Waiting for them to accept.`);
      })]]);
    const pick = () => { const id = m.querySelector('[name="drv"]:checked').value; const d = drivers.find((x) => x.id === id);
      m.querySelectorAll(".choice").forEach((c) => c.classList.toggle("on", c.querySelector("input").checked));
      if (d.vehicleId && vehicles.some((v) => v.id === d.vehicleId)) m.querySelector("#veh").value = d.vehicleId;
      m.querySelector("#offnote").innerHTML = statusOf(d) === "Offline" ? `<div class="note warn small">${esc(d.name)} is not signed in. They will see the delivery when they sign in. Call them on ${esc(d.phone || "their phone")}.</div>` : statusOf(d) !== "Available" ? `<div class="note small">${esc(d.name)} already has a delivery. This one will be queued for them.</div>` : ""; };
    m.querySelectorAll('[name="drv"]').forEach((i) => (i.onchange = pick)); pick();
  }

  function preorders(u) {
    const db = S.load();
    shell(u, "preorders", "Pre-orders", "Requests for out-of-stock products. Recording a restock fulfils them automatically, oldest first.", `
      <div class="table-wrap"><table class="table"><thead><tr><th>Pre-order</th><th>Requested</th><th>Customer</th><th>Product</th><th class="num">Quantity</th><th class="num">In stock</th><th>Status</th><th></th></tr></thead><tbody>
      ${db.preorders.map((po) => { const p = S.product(po.productId); return `<tr><td><b>${po.id}</b></td><td>${dt(po.created)}</td><td>${esc(po.customerName)}<div class="small muted">${esc(po.phone || "")}</div></td><td>${esc(p.name)}<div class="small muted">${esc(p.pack)}</div></td><td class="num">${S.qtyText(po.qty, po.per)}</td><td class="num">${S.stockText(p)}</td><td>${badge(po.status)}${po.orderId ? ` <a class="small" href="#/orders/${po.orderId}">${po.orderId}</a>` : ""}</td><td style="white-space:nowrap">${po.status === "Pending" ? `<button class="btn sm outline" data-restock="${p.id}">Record restock</button> <button class="btn sm ghost" data-cancel-po="${po.id}">Cancel</button>` : ""}</td></tr>`; }).join("") || '<tr><td colspan="8" class="muted">No pre-orders.</td></tr>'}
      </tbody></table></div>`);
    bindRestock(u);
    root.querySelectorAll("[data-cancel-po]").forEach((b) => (b.onclick = () => { if (!confirm("Cancel pre-order " + b.dataset.cancelPo + "?")) return; busy(b, async () => { await O.cancelPreOrder(b.dataset.cancelPo); toast("Pre-order cancelled"); })(); }));
  }

  function stock(u, r) {
    const db = S.load(); const q = (r.params.get("q") || "").toLowerCase(), cat = r.params.get("cat") || "", lvl = r.params.get("level") || "";
    let list = db.products.filter((p) => (!q || p.name.toLowerCase().includes(q)) && (!cat || p.cat === cat));
    if (lvl === "low") list = list.filter((p) => p.stock > 0 && p.stock <= lowAt(p)); if (lvl === "out") list = list.filter((p) => p.stock === 0); if (lvl === "nopack") list = list.filter((p) => !S.perCarton(p));
    const qs = (k, v) => { const p = new URLSearchParams(r.params); if (v) p.set(k, v); else p.delete(k); return "#/stock?" + p; };
    const totalCtns = db.products.reduce((s, p) => s + Math.floor(p.stock / (S.perCarton(p) || 1)), 0); const noPack = db.products.filter((p) => !S.perCarton(p)).length;
    shell(u, "stock", "Stock", `${db.products.length} product lines · about ${totalCtns.toLocaleString()} full cartons · stock is kept in bottles and shown as cartons + bottles`, `
      <div class="filters-bar"><form id="sq" class="search" style="flex:0 1 300px;background:#fff">${icon("search", 16)}<input value="${esc(r.params.get("q") || "")}" placeholder="Search products"></form>
        <select class="input" id="sc"><option value="">All categories</option>${window.YAO_CATEGORIES.map((c) => `<option ${c === cat ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
        <select class="input" id="sl"><option value="">All stock levels</option><option value="low" ${lvl === "low" ? "selected" : ""}>Low stock</option><option value="out" ${lvl === "out" ? "selected" : ""}>Out of stock</option><option value="nopack" ${lvl === "nopack" ? "selected" : ""}>Bottles per carton not set (${noPack})</option></select>
        <span class="small muted">${list.length} shown</span></div>
      <div class="table-wrap" style="max-height:calc(100vh - 230px)"><table class="table"><thead><tr><th>Product</th><th>Category</th><th>Pack</th><th class="num">Per carton</th><th class="num">Stock</th><th class="num">Threshold</th><th>Level</th><th></th></tr></thead><tbody>
      ${list.slice(0, 200).map((p) => `<tr><td><div class="row">${thumb(p).replace('class="thumb"', 'class="thumb" style="width:36px;height:40px;border-radius:6px;overflow:hidden;display:grid;place-items:center;background:#eee;font-size:10px;color:#999;flex:none"')}<b class="small">${esc(p.name)}</b></div></td><td class="small">${esc(p.cat)}</td><td class="small">${esc(p.pack)}</td><td class="num">${S.perCarton(p) || '<button class="btn sm ghost" data-adjust="' + p.id + '" style="color:var(--warning)">Set</button>'}</td><td class="num"><b>${S.stockText(p)}</b>${S.perCarton(p) ? `<div class="small muted">${p.stock.toLocaleString()} btl</div>` : ""}</td><td class="num">${p.threshold} ctn</td><td>${level(p)}</td><td style="white-space:nowrap"><button class="btn sm" data-restock="${p.id}">${icon("download", 14)} Restock</button> <button class="btn sm outline" data-adjust="${p.id}">Count</button> <button class="btn sm ghost" data-photos="${p.id}" title="Photos">${icon("image", 14)} Photos</button></td></tr>`).join("")}
      </tbody></table></div>${list.length > 200 ? '<p class="small muted">Showing the first 200. Use search or filters to narrow down.</p>' : ""}`);
    $("#sq").onsubmit = (e) => { e.preventDefault(); location.hash = qs("q", $("#sq input").value.trim()); };
    $("#sc").onchange = (e) => (location.hash = qs("cat", e.target.value)); $("#sl").onchange = (e) => (location.hash = qs("level", e.target.value));
    bindRestock(u); bindPhotos();
    root.querySelectorAll("[data-adjust]").forEach((b) => (b.onclick = () => {
      const p = S.product(b.dataset.adjust); const n = S.perCarton(p);
      const m = modal("Stock count & pack size", `<div class="stack"><b>${esc(p.name)}</b><div class="small muted">${esc(p.pack)} · system shows ${S.stockText(p)}. Enter the physical count.</div>
        ${perField(p)}${qtyFields(p, "cq", "cb", n ? Math.floor(p.stock / n) : p.stock, n ? p.stock % n : 0, "Counted:")}
        <div class="field"><label>Reason</label><input class="input" id="cr" placeholder="e.g. Monthly stock take"></div><div class="err"></div></div>`,
        [["Cancel", "outline", () => true], ["Save", "", (mm) => run(mm, async () => {
          const before = S.perCarton(p); const q2 = await savePer(mm, p, u);
          // when the pack size has just been set, the cartons typed are converted with it
          const units = unitsFrom(mm, q2, "cq", "cb");
          if (units !== q2.stock) { await C.countStock(p.id, units, u.id, mm.querySelector("#cr").value.trim() || "Count correction"); toast("Stock corrected to " + S.stockText(S.product(p.id))); }
          else toast(before !== S.perCarton(q2) ? "Bottles per carton saved" : "No change");
        })]]);
      wirePer(m);
    }));
  }

  function alerts(u) {
    const db = S.load(); const open = db.alerts.filter((a) => !a.resolved);
    shell(u, "alerts", "Low-stock alerts", `Raised when a product reaches its threshold (default ${db.settings.defaultThreshold} cartons). Resolved automatically after restock.`, `
      <div class="table-wrap"><table class="table"><thead><tr><th>Product</th><th>Category</th><th class="num">Stock</th><th class="num">Threshold</th><th>Alert</th><th>Raised</th><th></th></tr></thead><tbody>
      ${open.map((a) => { const p = S.product(a.productId); return `<tr><td><b>${esc(p.name)}</b><div class="small muted">${esc(p.pack)}</div></td><td class="small">${esc(p.cat)}</td><td class="num"><b>${S.stockText(p)}</b></td><td class="num">${p.threshold} ctn</td><td>${badge(p.stock === 0 ? "Out of stock" : "Low stock")}</td><td>${dt(a.created)}</td><td><button class="btn sm" data-restock="${p.id}">Record restock</button></td></tr>`; }).join("") || '<tr><td colspan="7" class="muted">No open alerts.</td></tr>'}
      </tbody></table></div>`);
    bindRestock(u);
  }

  function activity(u) {
    const db = S.load();
    shell(u, "activity", "Stock activity", "Every stock change is time-stamped and linked to a user (NFR2). Changes are in bottles for products with a known pack size.", `
      <div class="table-wrap"><table class="table"><thead><tr><th>When</th><th>Product</th><th>Movement</th><th class="num">Change</th><th class="num">Stock after</th><th>By</th><th>Reference</th></tr></thead><tbody>
      ${db.movements.slice(0, 150).map((m) => { const p = S.product(m.productId) || { name: m.productId }; const unit = S.perCarton(p) ? " btl" : " ctn"; return `<tr><td>${dt(m.at)}</td><td>${esc(p.name)}</td><td>${esc(m.type)}</td><td class="num" style="color:${m.qty < 0 ? "var(--danger)" : "var(--success)"};font-weight:700">${m.qty > 0 ? "+" : ""}${m.qty}${unit}</td><td class="num">${S.perCarton(p) ? S.stockText(p, m.after) : m.after + unit}</td><td>${esc(userName(m.userId))}</td><td class="small">${esc(m.ref || "")}</td></tr>`; }).join("") || '<tr><td colspan="7" class="muted">No stock movements yet. Place an order or record a restock to see them here.</td></tr>'}
      </tbody></table></div>`);
  }

  function payments(u, r) {
    const db = S.load(); const f = r.params.get("f") || "pending";
    const list = db.orders.filter((o) => (f === "pending" ? o.status !== "Cancelled" && !/Cleared|Paid/.test(o.payment.status) : f === "cheques" ? o.payment.method === "Bank cheque" : true));
    shell(u, "payments", "Payments", "Cash, MoMo, bank transfer and cheque. A cheque counts as paid only when it has cleared.", `
      <div class="filters-bar">${[["pending", "Awaiting confirmation"], ["cheques", "All cheques"], ["all", "All payments"]].map(([k, l]) => `<a class="chip ${f === k ? "on" : ""}" href="#/payments?f=${k}">${l}</a>`).join("")}</div>
      <div class="table-wrap"><table class="table"><thead><tr><th>Order</th><th>Customer</th><th>Method</th><th>Status</th><th>Confirmed</th><th class="num">Amount</th><th></th></tr></thead><tbody>
      ${list.map((o) => `<tr><td><a href="#/orders/${o.id}"><b>${o.id}</b></a><div class="small muted">${dt(o.created)}</div></td><td>${esc(o.customerName)}</td><td>${esc(o.payment.method)}</td><td>${badge(o.payment.status)}</td><td class="small">${o.payment.clearedAt ? dt(o.payment.clearedAt) + (o.payment.confirmedBy ? " · " + esc(userName(o.payment.confirmedBy)) : "") : "—"}</td><td class="num"><b>${fmt(o.total)}</b></td><td>${!/Cleared|Paid/.test(o.payment.status) && o.status !== "Cancelled" ? `<button class="btn sm" data-pay="${o.id}">${o.payment.method === "Bank cheque" ? "Mark cleared" : "Confirm received"}</button>` : ""}</td></tr>`).join("") || '<tr><td colspan="7" class="muted">Nothing awaiting confirmation.</td></tr>'}
      </tbody></table></div>`);
    root.querySelectorAll("[data-pay]").forEach((b) => (b.onclick = () => modal("Confirm payment", `<p>Confirm that payment for order <b>${b.dataset.pay}</b> has been received${/cleared/i.test(b.textContent) ? " and the cheque has cleared into the company account" : ""}?</p><div class="err"></div>`, [["Cancel", "outline", () => true], ["Confirm", "", (m) => run(m, async () => { await O.confirmPayment(b.dataset.pay, u.id); toast("Payment confirmed"); })]])));
  }

  // ---------- deliveries (admin and staff) ----------
  function driverPanel(drivers) {
    return `<div class="panel"><header><h3>${icon("user", 18)} Drivers</h3><span class="spacer"></span><span class="small muted">${drivers.filter((d) => statusOf(d) !== "Offline").length} signed in</span></header><div class="pbody">
      ${drivers.map((d) => `<div class="driver-row">${face(d, true)}<div style="flex:1;min-width:0"><b>${esc(d.name)}</b><div class="small">${tel(d.phone)}${d.phone ? " · " + waLink(d.phone) : ""}</div><div class="small muted">${d.plate ? `${esc(d.plate)} · ${esc(d.truckType || "")}` : "No usual truck"}</div></div>
        <div style="text-align:right">${dstat(statusOf(d))}<div class="small muted">${d.currentOrder ? `<a href="#/orders/${d.currentOrder}">${d.currentOrder}</a> · ` : ""}${d.deliveredToday} delivered today</div><div class="small muted">Seen ${ago(d.lastSeen)}</div></div></div>`).join("") || '<div class="muted small">No drivers yet. Add a user with the Driver role under Users & settings.</div>'}</div></div>`;
  }
  function deliveries(u) {
    const db = S.load(); const drivers = O.drivers(); const today = todayKey();
    const all = db.orders.filter((o) => o.fulfilment === "Delivery");
    const by = (st) => all.filter((o) => o.delivery && o.delivery.status === st);
    const toAssign = all.filter(needsDriver), waiting = by("Assigned"), accepted = by("Accepted"), road = by("On the way");
    const doneToday = all.filter((o) => o.status === "Delivered" && o.delivery && dayKey(o.delivery.deliveredAt) === today);
    const notConfirmed = all.filter((o) => /^(Received|Awaiting payment)$/.test(o.status));
    const who = (o) => { const d = driverById(o.delivery.driverId); const v = truck(o.delivery.vehicleId); return `${esc(d.name)}<div class="small muted">${v ? esc(v.reg) : ""}</div>`; };
    const table = (title, rows, cols, row, empty) => `<div class="panel" style="margin-top:20px"><header><h3>${title}</h3><span class="spacer"></span><span class="small muted">${rows.length}</span></header><div class="table-wrap" style="border:0;border-radius:0"><table class="table"><thead><tr>${cols.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${rows.map(row).join("") || `<tr><td colspan="${cols.length}" class="muted">${empty}</td></tr>`}</tbody></table></div></div>`;
    const ord = (o) => `<td><a href="#/orders/${o.id}"><b>${o.id}</b></a><div class="small muted">${dt(o.created)}</div></td><td>${esc(o.customerName)}<div class="small muted">${esc(o.phone || "")}</div></td><td class="small">${esc(o.address || "—")}${o.landmark ? `<div class="muted">${esc(o.landmark)}</div>` : ""}${YaoMap.has(o) ? ` <a href="${O.mapUrl(o.lat, o.lng)}" target="_blank" rel="noopener">${icon("pin", 12)} map</a>` : ""}</td>`;
    shell(u, "deliveries", "Deliveries", "Confirm the order, assign a driver and truck, and follow it until it is delivered", `
      <div class="cols-2" style="margin-top:0">${driverPanel(drivers)}
        <div class="panel"><header><h3>Today</h3></header><div class="pbody" style="display:grid;grid-template-columns:repeat(2,1fr);gap:12px">
          ${[["Need a driver", toAssign.length], ["Waiting for driver", waiting.length], ["On the way", road.length + accepted.length], ["Delivered today", doneToday.length]].map(([l, n]) => `<div class="card pad"><div class="small muted">${l}</div><div class="big-num">${n}</div></div>`).join("")}
          ${notConfirmed.length ? `<div class="small muted" style="grid-column:1/-1">${notConfirmed.length} delivery order(s) still to confirm: ${notConfirmed.map((o) => `<a href="#/orders/${o.id}">${o.id}</a>`).join(", ")}</div>` : ""}</div></div></div>
      ${table("Need a driver", toAssign, ["Order", "Customer", "Address", "Load", "Last answer", ""], (o) => { const last = (o.deliveries || []).find((d) => d.status === "Declined"); return `<tr>${ord(o)}<td class="small">${o.lines.map(lineText).join("<br>")}</td><td class="small">${last ? `<span style="color:var(--danger)">${esc(driverById(last.driverId).name)} declined: ${esc(last.declineReason || "")}</span>` : "—"}</td><td><button class="btn sm" data-assign="${o.id}">${icon("truck", 14)} Assign driver</button></td></tr>`; }, "Nothing waiting. Confirmed delivery orders appear here.")}
      ${table("Waiting for the driver to accept", waiting, ["Order", "Customer", "Address", "Driver", "Sent", ""], (o) => `<tr>${ord(o)}<td>${who(o)}</td><td class="small">${ago(o.delivery.assignedAt)}</td><td style="white-space:nowrap"><button class="btn sm outline" data-assign="${o.id}" data-change="${o.delivery.id}">Change</button> <button class="btn sm ghost" data-unassign="${o.delivery.id}">Take back</button></td></tr>`, "None.")}
      ${table("Accepted and on the way", accepted.concat(road), ["Order", "Customer", "Address", "Driver", "Status", ""], (o) => `<tr>${ord(o)}<td>${who(o)}</td><td>${badge(o.delivery.status)}<div class="small muted">${o.delivery.startedAt ? "left " + dt(o.delivery.startedAt) : "accepted " + dt(o.delivery.respondedAt)}</div></td><td>${o.delivery.status === "Accepted" ? `<button class="btn sm outline" data-assign="${o.id}" data-change="${o.delivery.id}">Change</button>` : ""}</td></tr>`, "No driver is out right now.")}
      ${table("Delivered today", doneToday, ["Order", "Customer", "Address", "Driver", "Delivered", "Received by"], (o) => `<tr>${ord(o)}<td>${who(o)}</td><td class="small">${dt(o.delivery.deliveredAt)}${o.delivery.lat != null ? ` · <a href="${O.mapUrl(o.delivery.lat, o.delivery.lng)}" target="_blank" rel="noopener">where</a>` : ""}</td><td class="small">${esc(o.delivery.receivedBy || "—")}</td></tr>`, "None yet today.")}`);
    bindAssign(u);
  }

  // ---------- drivers & trucks (admin and staff) ----------
  function driversPage(u, r) {
    const db = S.load(); const drivers = O.drivers(); const vehicles = db.vehicles || [];
    const day = r.params.get("day") || todayKey(), who = r.params.get("driver") || "";
    const jobs = db.orders.flatMap((o) => (o.deliveries || []).map((d) => ({ o, d })));
    const rec = jobs.filter((x) => (!who || x.d.driverId === who) && dayKey(x.d.deliveredAt || x.d.assignedAt) === day).sort((a, b) => String(b.d.assignedAt).localeCompare(String(a.d.assignedAt)));
    const total = (id) => jobs.filter((x) => x.d.driverId === id && x.d.status === "Delivered").length;
    const usual = (vid) => drivers.filter((d) => d.vehicleId === vid).map((d) => esc(d.name)).join(", ");
    const qs = (k, v) => { const p = new URLSearchParams(r.params); if (v) p.set(k, v); else p.delete(k); return "#/drivers?" + p; };
    shell(u, "drivers", "Drivers & trucks", "Driver details, the truck each one usually drives, and every delivery they have made", `
      <div class="panel"><header><h3>Drivers</h3><span class="spacer"></span><span class="small muted">New drivers: add a user with the Driver role under Users & settings</span></header>
        <div class="table-wrap" style="border:0;border-radius:0"><table class="table"><thead><tr><th>Driver</th><th>Contact</th><th>Usual truck</th><th>Status</th><th class="num">Today</th><th class="num">All time</th><th></th></tr></thead><tbody>
        ${drivers.map((d) => `<tr><td><div class="row">${face(d)}<b>${esc(d.name)}</b>${d.active === false ? ' <span class="badge danger">Disabled</span>' : ""}</div></td><td class="small">${tel(d.phone)}<div class="muted">${esc(d.email || "")}</div></td><td class="small">${d.plate ? `<b>${esc(d.plate)}</b><div class="muted">${esc(d.truckType || "")}</div>` : '<span class="muted">Not set</span>'}</td><td>${dstat(statusOf(d))}<div class="small muted">Seen ${ago(d.lastSeen)}</div></td><td class="num">${d.deliveredToday}</td><td class="num">${total(d.id)}</td><td style="white-space:nowrap"><button class="btn sm outline" data-dedit="${d.id}">${icon("edit", 14)} Edit</button> <a class="btn sm ghost" href="${qs("driver", d.id)}">Records</a></td></tr>`).join("") || '<tr><td colspan="7" class="muted">No drivers yet.</td></tr>'}
        </tbody></table></div></div>
      <div class="panel" style="margin-top:20px"><header><h3>Delivery records</h3><span class="spacer"></span>
        <select class="input" id="rdrv" style="width:auto"><option value="">All drivers</option>${drivers.map((d) => `<option value="${d.id}" ${d.id === who ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select>
        <input class="input" id="rday" type="date" value="${day}" style="width:auto"></header>
        <div class="table-wrap" style="border:0;border-radius:0"><table class="table"><thead><tr><th>Order</th><th>Customer</th><th>Driver</th><th>Truck</th><th>Assigned</th><th>Left</th><th>Delivered</th><th>Status</th><th>Received by</th></tr></thead><tbody>
        ${rec.map(({ o, d }) => `<tr><td><a href="#/orders/${o.id}"><b>${o.id}</b></a></td><td>${esc(o.customerName)}<div class="small muted">${esc(o.address || "")}</div></td><td>${esc(driverById(d.driverId).name)}</td><td class="small">${truck(d.vehicleId) ? esc(truck(d.vehicleId).reg) : "—"}</td><td class="small">${dt(d.assignedAt)}</td><td class="small">${dt(d.startedAt)}</td><td class="small">${dt(d.deliveredAt)}${d.lat != null ? ` <a href="${O.mapUrl(d.lat, d.lng)}" target="_blank" rel="noopener">${icon("pin", 12)}</a>` : ""}</td><td>${badge(d.status)}${d.declineReason ? `<div class="small" style="color:var(--danger)">${esc(d.declineReason)}</div>` : ""}</td><td class="small">${esc(d.receivedBy || "")}</td></tr>`).join("") || '<tr><td colspan="9" class="muted">No deliveries on this day.</td></tr>'}
        </tbody></table></div><div class="pbody small muted">${rec.filter((x) => x.d.status === "Delivered").length} delivered · ${rec.filter((x) => x.d.status === "Declined").length} declined on ${new Date(day + "T12:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</div></div>
      <div class="panel" style="margin-top:20px"><header><h3>Trucks (${vehicles.filter((v) => v.active !== false).length} in use)</h3><span class="spacer"></span><button class="btn sm" id="addv">${icon("plus", 14)} Add truck</button></header>
        <div class="table-wrap" style="border:0;border-radius:0"><table class="table"><thead><tr><th>Number plate</th><th>Type of truck</th><th>Usual driver</th><th>Status</th><th></th></tr></thead><tbody>
        ${vehicles.map((v) => `<tr><td><b>${esc(v.reg)}</b></td><td>${esc(v.desc || "")}</td><td class="small">${usual(v.id) || "—"}</td><td>${v.active === false ? badge("Not in use") : badge("In use").replace("info", "success")}</td><td><button class="btn sm outline" data-vedit="${v.id}">${icon("edit", 14)} Edit</button></td></tr>`).join("")}
        </tbody></table></div></div>`);
    $("#rdrv").onchange = (e) => (location.hash = qs("driver", e.target.value)); $("#rday").onchange = (e) => (location.hash = qs("day", e.target.value));
    root.querySelectorAll("[data-dedit]").forEach((b) => (b.onclick = () => {
      const d = drivers.find((x) => x.id === b.dataset.dedit);
      const m = modal("Driver · " + esc(d.name), `<div class="stack"><div class="row">${face(d, true)}<div><b>${esc(d.name)}</b><div class="small muted">${esc(d.phone || "")} · ${esc(d.email || "")}</div><div class="small muted">Name and phone are changed under Users & settings or by the driver.</div></div></div>
        <div class="field"><label>Usual truck</label><select class="input" id="dv"><option value="">None</option>${vehicles.filter((v) => v.active !== false || v.id === d.vehicleId).map((v) => `<option value="${v.id}" ${v.id === d.vehicleId ? "selected" : ""}>${esc(v.reg)} · ${esc(v.desc || "")}</option>`).join("")}</select></div>
        <div class="field"><label>Picture (optional)</label><div class="row"><label class="btn outline sm">${icon("image", 14)} Upload picture<input type="file" id="dp" accept="image/jpeg,image/png,image/webp" hidden></label>${d.photo ? '<button type="button" class="btn ghost sm" id="dpx">Remove picture</button>' : ""}</div></div><div class="err"></div></div>`,
        [["Cancel", "outline", () => true], ["Save", "", (mm) => run(mm, async () => { await O.saveDriver(d.id, { vehicleId: mm.querySelector("#dv").value || null }); toast("Driver saved"); })]]);
      m.querySelector("#dp").onchange = (e) => { const f = e.target.files[0]; if (!f) return; toast("Uploading…"); O.uploadDriverPhoto(d.id, f).then(() => { m.remove(); toast("Picture saved"); render(); }).catch((er) => { m.querySelector(".err").innerHTML = `<div class="form-error">${esc(er.message)}</div>`; }); };
      const x = m.querySelector("#dpx"); if (x) x.onclick = () => O.saveDriver(d.id, { photo: null }).then(() => { m.remove(); render(); }).catch((er) => toast(er.message));
    }));
    const vform = (v) => modal(v.id ? "Edit truck" : "Add truck", `<div class="stack"><div class="field"><label>Number plate</label><input class="input" id="vr" value="${esc(v.reg || "")}" placeholder="e.g. GR 1234-24"></div>
      <div class="field"><label>Type of truck</label><input class="input" id="vd" value="${esc(v.desc || "")}" placeholder="e.g. Kia K2700 (2.5 t)"></div>
      ${v.id ? `<label class="row small"><input type="checkbox" id="va" ${v.active !== false ? "checked" : ""}> In use</label>` : ""}<div class="err"></div></div>`,
      [["Cancel", "outline", () => true], ["Save truck", "", (mm) => run(mm, async () => { const a = mm.querySelector("#va"); await O.saveVehicle({ id: v.id, reg: mm.querySelector("#vr").value, desc: mm.querySelector("#vd").value, active: a ? a.checked : true }); toast("Truck saved"); })]]);
    $("#addv").onclick = () => vform({});
    root.querySelectorAll("[data-vedit]").forEach((b) => (b.onclick = () => vform(vehicles.find((v) => v.id === b.dataset.vedit))));
  }

  // ---------- driver: my deliveries ----------
  function myDeliveries(u) {
    const db = S.load(); const jobs = myJobs(db, u); const me = O.drivers().find((d) => d.id === O.me(u)) || {};
    const fresh = jobs.filter((x) => x.d.status === "Assigned"), current = jobs.filter((x) => /^(Accepted|On the way)$/.test(x.d.status));
    const today = jobs.filter((x) => x.d.status === "Delivered" && dayKey(x.d.deliveredAt) === todayKey());
    const wh = { lat: db.settings.warehouseLat, lng: db.settings.warehouseLng };
    const items = (o) => `<div class="small">${o.lines.map(lineText).join("<br>")}</div>`;
    const card = ({ o, d }) => { const v = truck(d.vehicleId); return `<div class="job ${d.status === "Assigned" ? "new" : ""}">
      <div class="row wrap"><b style="font-size:17px">${o.id}</b>${badge(d.status === "Assigned" ? "New delivery" : d.status)}<span class="spacer"></span><span class="small muted">${v ? "Truck " + esc(v.reg) : ""}</span></div>
      <div><b>${esc(o.customerName)}</b><div class="small">${icon("pin", 14)} ${esc(o.address || "No address — call the customer")}${o.landmark ? `<div class="muted">Landmark: ${esc(o.landmark)}</div>` : ""}</div></div>
      ${d.status !== "Assigned" ? `<div class="row wrap">${o.phone ? `<a class="btn sm" href="tel:${esc(o.phone)}">${icon("phone", 16)} Call ${esc(o.phone)}</a>${O.waUrl(o.phone) ? `<a class="btn accent sm" href="${O.waUrl(o.phone)}" target="_blank" rel="noopener">${icon("message", 16)} WhatsApp</a>` : ""}` : '<span class="small muted">No phone number on this order. Call the warehouse.</span>'}
        <a class="btn outline sm" href="${O.navUrl(o.lat, o.lng, o.address)}" target="_blank" rel="noopener">${icon("crosshair", 16)} Navigate (Google Maps)</a></div>
        <div class="map tall" data-map="${o.id}"></div>` : ""}
      ${items(o)}
      ${toCollect(o) ? `<div class="note warn"><b>Collect ${fmt(o.total)} cash</b> from the customer.</div>` : `<div class="small muted">Payment: ${esc(o.payment.method)} · ${esc(o.payment.status)}. Nothing to collect.</div>`}
      <div class="row wrap">${d.status === "Assigned" ? `<button class="btn" data-accept="${d.id}">${icon("check", 16)} Accept</button><button class="btn outline" data-decline="${d.id}">Decline</button>` : d.status === "Accepted" ? `<button class="btn" data-start="${d.id}">${icon("truck", 16)} Start delivery</button>` : `<button class="btn accent" data-done="${d.id}">${icon("check", 16)} Mark as delivered</button>`}</div></div>`; };
    const online = statusOf(me) !== "Offline" || !O.online;
    shell(u, "my-deliveries", "My deliveries", "Accept new deliveries, navigate to the customer and record each delivery", `
      <div class="panel"><div class="pbody row wrap">${face(me.name ? me : u, true)}<div style="flex:1"><b>${esc(u.name)}</b><div class="small muted">${me.plate ? `Usual truck ${esc(me.plate)} · ${esc(me.truckType || "")}` : "No usual truck set"}</div></div>
        <div style="text-align:right">${dstat(online ? me.status || "Available" : "Offline")}<div class="small muted">${today.length} delivered today</div></div>
        <button class="btn sm outline" id="avail">${online ? "Go offline" : "I am available"}</button></div></div>
      ${fresh.length ? `<h2 style="margin:20px 0 10px">New (${fresh.length})</h2><div class="stack">${fresh.map(card).join("")}</div>` : ""}
      <h2 style="margin:20px 0 10px">Current</h2><div class="stack">${current.map(card).join("") || '<div class="card pad muted">No delivery in progress. New deliveries appear here as soon as the warehouse assigns them to you.</div>'}</div>
      <p class="small muted" style="margin-top:16px">See all your past deliveries under <a href="#/history">Delivery history</a>.</p>`);
    current.forEach(({ o }) => { const el = root.querySelector(`[data-map="${o.id}"]`); if (el) YaoMap.show(el, [{ lat: wh.lat, lng: wh.lng, label: "Warehouse", kind: "wh" }, { lat: o.lat, lng: o.lng, label: esc(o.customerName), kind: "home" }]); if (el && !YaoMap.has(o)) el.insertAdjacentHTML("afterend", '<div class="small muted">The customer did not drop a pin. Navigate uses the address; call them if needed.</div>'); });
    $("#avail").onclick = busy($("#avail"), async () => { await O.presence(!online, u); await O.sync("company"); toast(online ? "You are offline. The warehouse sees you as not available." : "You are shown as available."); });
    root.querySelectorAll("[data-accept]").forEach((b) => (b.onclick = busy(b, async () => { await O.respond(b.dataset.accept, true, "", u); toast("Accepted. The customer can now see your name and truck."); })));
    root.querySelectorAll("[data-decline]").forEach((b) => (b.onclick = () => modal("Decline delivery", `<div class="stack"><div class="small muted">The warehouse will see your reason and give the delivery to another driver.</div><div class="field"><label>Reason</label><select class="input" id="dr1"><option>Truck problem</option><option>Already on another delivery</option><option>Too far / not my area</option><option>Not available now</option><option value="">Other…</option></select></div><div class="field"><label>Details (optional)</label><input class="input" id="dr2"></div><div class="err"></div></div>`,
      [["Back", "outline", () => true], ["Decline", "danger", (m) => run(m, async () => { const why = [m.querySelector("#dr1").value, m.querySelector("#dr2").value.trim()].filter(Boolean).join(": "); if (!why) throw new Error("Please give a reason."); await O.respond(b.dataset.decline, false, why, u); toast("Declined. The warehouse has been told."); })]])));
    root.querySelectorAll("[data-start]").forEach((b) => (b.onclick = busy(b, async () => { await O.start(b.dataset.start, u); toast("Delivery started. The customer has been told you are on the way."); })));
    root.querySelectorAll("[data-done]").forEach((b) => (b.onclick = () => {
      const { o } = current.find((x) => x.d.id === b.dataset.done); const pos = { lat: null, lng: null };
      const m = modal("Delivered · " + o.id, `<div class="stack"><div class="field"><label>Received by</label><input class="input" id="rb" placeholder="Name of the person who received the goods"></div>
        ${toCollect(o) ? `<label class="choice on"><input type="checkbox" id="cash" checked><span><strong>I collected ${fmt(o.total)} cash</strong><span class="small muted">Untick if the customer did not pay.</span></span></label>` : ""}
        <div class="field"><label>Note (optional)</label><input class="input" id="nt" placeholder="e.g. Left with the shop attendant"></div>
        <div class="small muted" id="gpsmsg">${icon("crosshair", 14)} Getting your location to record where it was delivered…</div><div class="err"></div></div>`,
        [["Cancel", "outline", () => true], ["Confirm delivery", "", (mm) => run(mm, async () => { const c = mm.querySelector("#cash"); await O.complete(b.dataset.done, { lat: pos.lat, lng: pos.lng, receivedBy: mm.querySelector("#rb").value.trim(), note: mm.querySelector("#nt").value.trim(), cash: !!(c && c.checked) }, u); toast("Delivery recorded. Well done!"); })]]);
      if (navigator.geolocation) navigator.geolocation.getCurrentPosition((p) => { pos.lat = Math.round(p.coords.latitude * 1e6) / 1e6; pos.lng = Math.round(p.coords.longitude * 1e6) / 1e6; const g = m.querySelector("#gpsmsg"); if (g) g.textContent = "Location recorded."; }, () => { const g = m.querySelector("#gpsmsg"); if (g) g.textContent = "Location not available. The delivery is recorded without it."; }, { enableHighAccuracy: true, timeout: 15000 });
      else m.querySelector("#gpsmsg").textContent = "This device cannot share its location.";
    }));
  }

  // ---------- driver: history ----------
  function driverHistory(u, r) {
    const db = S.load(); const jobs = myJobs(db, u);
    const done = jobs.filter((x) => x.d.status === "Delivered");
    const days = {}; jobs.forEach((x) => { const k = dayKey(x.d.deliveredAt || x.d.respondedAt || x.d.assignedAt); (days[k] = days[k] || []).push(x); });
    const keys = Object.keys(days).sort().reverse(); const pick = r.params.get("day") || "";
    const week = new Date(Date.now() - 6 * 864e5).toLocaleDateString("en-CA");
    const fmtDay = (k) => new Date(k + "T12:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    shell(u, "history", "Delivery history", "Every delivery you have made, day by day", `
      <div class="kpis">${[["Today", done.filter((x) => dayKey(x.d.deliveredAt) === todayKey()).length], ["Last 7 days", done.filter((x) => dayKey(x.d.deliveredAt) >= week).length], ["All time", done.length], ["Declined", jobs.filter((x) => x.d.status === "Declined").length]].map(([l, n]) => `<div class="kpi"><div class="top">${l}</div><b>${n}</b><span class="small muted">deliveries</span></div>`).join("")}</div>
      <div class="filters-bar" style="margin-top:16px"><label class="small muted">Day</label><input class="input" id="hday" type="date" value="${pick}" style="width:auto">${pick ? '<a class="chip" href="#/history">Show all days</a>' : ""}</div>
      ${(pick ? keys.filter((k) => k === pick) : keys).map((k) => `<div class="panel" style="margin-top:16px"><header><h3>${fmtDay(k)}</h3><span class="spacer"></span><span class="small muted">${days[k].filter((x) => x.d.status === "Delivered").length} delivered</span></header>
        <div class="table-wrap" style="border:0;border-radius:0"><table class="table"><thead><tr><th>Order</th><th>Customer</th><th>Truck</th><th>Left</th><th>Delivered</th><th>Status</th><th>Received by</th></tr></thead><tbody>
        ${days[k].map(({ o, d }) => `<tr><td><b>${o.id}</b><div class="small muted">${o.lines.map(lineText).join(", ")}</div></td><td>${esc(o.customerName)}<div class="small muted">${esc(o.address || "")}</div></td><td class="small">${truck(d.vehicleId) ? esc(truck(d.vehicleId).reg) : "—"}</td><td class="small">${dt(d.startedAt)}</td><td class="small">${dt(d.deliveredAt)}</td><td>${badge(d.status)}${d.declineReason ? `<div class="small muted">${esc(d.declineReason)}</div>` : ""}</td><td class="small">${esc(d.receivedBy || "")}</td></tr>`).join("")}
        </tbody></table></div></div>`).join("") || '<div class="card pad muted" style="margin-top:16px">No deliveries yet.</div>'}`);
    $("#hday").onchange = (e) => (location.hash = "#/history" + (e.target.value ? "?day=" + e.target.value : ""));
  }

  function products(u, r) {
    const db = S.load(); const q = (r.params.get("q") || "").toLowerCase(), flag = r.params.get("flag");
    let list = db.products.filter((p) => !q || p.name.toLowerCase().includes(q)); if (flag) list = list.filter((p) => p.check || (p.w == null && p.r == null));
    const flagged = db.products.filter((p) => p.check || (p.w == null && p.r == null)).length;
    const btl = (p) => (!S.perCarton(p) ? '<span class="muted small">Carton only</span>' : p.bottlePrice != null ? fmt(p.bottlePrice) : `${fmt(S.basePrice(p, "bottle"))}<div class="small muted">retail ÷ ${S.perCarton(p)}</div>`);
    shell(u, "products", "Products & prices", "Wholesale and retail price per carton, the price per bottle, bottles per carton and the low-stock threshold", `
      <div class="filters-bar"><form id="pq" class="search" style="flex:0 1 300px;background:#fff">${icon("search", 16)}<input value="${esc(r.params.get("q") || "")}" placeholder="Search products"></form>
        <a class="chip ${!flag ? "on" : ""}" href="#/products">All (${db.products.length})</a><a class="chip ${flag ? "on" : ""}" href="#/products?flag=1">Prices to check (${flagged})</a><span class="spacer"></span><button class="btn" id="addp">${icon("plus", 16)} Add product</button></div>
      <div class="table-wrap" style="max-height:calc(100vh - 230px)"><table class="table"><thead><tr><th>Product</th><th>Category</th><th>Pack</th><th class="num">Per carton</th><th class="num">Wholesale / ctn</th><th class="num">Retail / ctn</th><th class="num">Per bottle</th><th class="num">Threshold</th><th>Note</th><th></th></tr></thead><tbody>
      ${list.slice(0, 200).map((p) => `<tr><td><div class="row">${thumb(p).replace('class="thumb"', 'class="thumb" style="width:36px;height:40px;border-radius:6px;overflow:hidden;display:grid;place-items:center;background:#eee;font-size:10px;color:#999;flex:none"')}<b class="small">${esc(p.name)}</b>${p.offer ? ' <span class="badge success">Offer</span>' : ""}</div></td><td class="small">${esc(p.cat)}</td><td class="small">${esc(p.pack)}</td><td class="num">${S.perCarton(p) || "—"}</td><td class="num">${fmt(p.w)}</td><td class="num">${fmt(p.r)}</td><td class="num">${btl(p)}</td><td class="num">${p.threshold}</td><td>${p.check ? badge(p.check) : p.w == null && p.r == null ? badge("No price") : ""}</td><td style="white-space:nowrap"><button class="btn sm outline" data-edit="${p.id}">${icon("edit", 14)} Edit</button> <button class="btn sm ghost" data-photos="${p.id}">${icon("image", 14)} Photos</button></td></tr>`).join("")}
      </tbody></table></div>`);
    $("#pq").onsubmit = (e) => { e.preventDefault(); location.hash = "#/products?q=" + encodeURIComponent($("#pq input").value.trim()); };
    const form = (p) => `<div class="stack"><div class="field"><label>Product name</label><input class="input" id="en" value="${esc(p.name || "")}"></div>
      <div class="row"><div class="field" style="flex:1"><label>Category</label><select class="input" id="ec">${window.YAO_CATEGORIES.map((c) => `<option ${c === p.cat ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div><div class="field" style="flex:1"><label>Pack size</label><input class="input" id="ek" value="${esc(p.pack || "")}" placeholder="e.g. 12 × 1 L"></div></div>
      <div class="row"><div class="field" style="flex:1"><label>Bottles / cans per carton</label><input class="input" id="epc" type="number" min="1" max="1000" value="${S.perCarton(p) || ""}" placeholder="e.g. 24"></div><div class="field" style="flex:1"><label>Low-stock threshold (cartons)</label><input class="input" id="et" type="number" min="0" value="${p.threshold ?? db.settings.defaultThreshold}"></div></div>
      <div class="row"><div class="field" style="flex:1"><label>Wholesale per carton (GH₵)</label><input class="input" id="ew" type="number" step="0.01" value="${p.w ?? ""}"></div><div class="field" style="flex:1"><label>Retail per carton (GH₵)</label><input class="input" id="er" type="number" step="0.01" value="${p.r ?? ""}"></div></div>
      <div class="field"><label>Price per bottle (GH₵, optional)</label><input class="input" id="ebp" type="number" step="0.01" min="0" value="${p.bottlePrice ?? ""}"><span class="small muted" id="ebh"></span></div>
      ${p.id ? "" : `<div class="field"><label>Opening stock (cartons)</label><input class="input" id="eos" type="number" min="0" value="0"></div>`}<div class="err"></div></div>`;
    const hint = (m) => { const n = parseInt(m.querySelector("#epc").value, 10), r = Number(m.querySelector("#er").value); m.querySelector("#ebp").disabled = !(n > 0); m.querySelector("#ebh").textContent = !(n > 0) ? "Set bottles per carton first. Until then the product is sold by the carton only." : r > 0 ? `Leave empty to use retail ÷ ${n} = ${fmt(Math.round((r / n) * 100) / 100)} per bottle.` : "Leave empty to work it out from the carton price."; };
    const read = (m) => { const w = m.querySelector("#ew").value, rr = m.querySelector("#er").value, bp = m.querySelector("#ebp").value, n = m.querySelector("#epc").value;
      const o = { name: m.querySelector("#en").value.trim(), cat: m.querySelector("#ec").value, pack: m.querySelector("#ek").value.trim(), w: w === "" ? null : Number(w), r: rr === "" ? null : Number(rr), threshold: parseInt(m.querySelector("#et").value, 10) || 0, perCarton: n === "" ? null : parseInt(n, 10), bottlePrice: bp === "" || !(parseInt(n, 10) > 0) ? null : Number(bp) };
      if (!o.name) throw new Error("Enter a product name."); if (o.w != null && o.r != null && o.r < o.w) throw new Error("Retail price should not be lower than the wholesale price.");
      if (o.perCarton != null && !(o.perCarton >= 1 && o.perCarton <= 1000)) throw new Error("Bottles per carton must be between 1 and 1000.");
      if (o.bottlePrice != null && !(o.bottlePrice > 0)) throw new Error("The bottle price must be more than 0."); return o; };
    const wire = (m) => { ["#epc", "#er"].forEach((s) => (m.querySelector(s).oninput = () => hint(m))); hint(m); };
    root.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => { const p = S.product(b.dataset.edit); wire(modal("Edit product", form(p), [["Cancel", "outline", () => true], ["Save changes", "", (m) => run(m, async () => {
      const o = read(m); const n = o.perCarton; delete o.perCarton; o.check = null;
      if (n && n !== S.perCarton(p)) await C.setPerCarton(p.id, n, u.id);
      await C.updateProduct(p.id, o, u.id); toast("Product updated");
    })]])); }));
    $("#addp").onclick = () => wire(modal("Add product", form({}), [["Cancel", "outline", () => true], ["Add product", "", (m) => run(m, async () => { const o = read(m); const c = parseInt(m.querySelector("#eos").value, 10) || 0; o.stock = c * (o.perCarton || 1); await C.addProduct(o, u.id); toast("Product added"); })]]));
    bindPhotos();
  }

  async function users(u) {
    const db = S.load(); let staff = db.users.filter((x) => x.type === "staff"); let custs = db.users.filter((x) => x.type === "customer");
    const online = window.YaoAuth && YaoAuth.enabled;
    if (online) {
      try { [staff, custs] = await Promise.all([YaoAuth.listAccounts("staff"), YaoAuth.listAccounts("customer")]); }
      catch (e) { toast(e.message); }
    }
    const me = online ? YaoAuth.sbIdOf(u.id) : u.id;
    shell(u, "users", "Users & settings", "Create staff logins, choose roles, reset passwords and set business rules", `
      <div class="cols-2" style="margin-top:0">
        <div class="panel"><header><h3>Staff accounts</h3><span class="spacer"></span><button class="btn sm" id="adduser">${icon("plus", 14)} Add user</button></header>
          <div class="table-wrap" style="border:0;border-radius:0"><table class="table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th></th></tr></thead><tbody>
          ${staff.map((s) => `<tr><td><b>${esc(s.name)}</b><div class="small muted">${esc(s.phone || "")}</div></td><td class="small">${esc(s.email)}</td><td>${ROLE_LABEL[s.role]}</td><td>${s.active ? badge("Active") : badge("Disabled")}</td><td style="white-space:nowrap"><button class="btn sm outline" data-reset="${s.id}">Reset password</button> ${s.id !== me ? `<button class="btn sm ${s.active ? "danger" : ""}" data-toggle="${s.id}">${s.active ? "Disable" : "Enable"}</button>` : ""}</td></tr>`).join("")}
          </tbody></table></div></div>
        <div class="stack">
          <div class="panel"><header><h3>Business rules</h3></header><div class="pbody stack">
            <div class="field"><label>Wholesale price applies from (cartons per product)</label><input class="input" id="wm" type="number" min="2" value="${db.settings.wholesaleMinCartons}"><span class="small muted">Retail = 1 to ${db.settings.wholesaleMinCartons - 1} cartons. Client to confirm whether exactly 3 is retail or wholesale (open issue OI1).</span></div>
            <div class="field"><label>Default low-stock threshold (cartons)</label><input class="input" id="dtf" type="number" min="0" value="${db.settings.defaultThreshold}"><span class="small muted">Client proposal: 80 to 100. Each product can override it.</span></div>
            <button class="btn" id="saveset">Save rules</button></div></div>
          <div class="panel"><header><h3>${icon("pin", 18)} Warehouse location</h3></header><div class="pbody stack">
            <div class="small muted">Shown on the drivers' map as the starting point. Tap the map or use your current location while at the warehouse.</div>
            <div class="field"><label>Address</label><input class="input" id="wha" value="${esc(db.settings.warehouseAddress || "")}"></div>
            <div class="map" id="wh-map"></div><div class="small muted" id="whtxt">${YaoMap.has({ lat: db.settings.warehouseLat, lng: db.settings.warehouseLng }) ? "Pin set." : "No pin set yet."}</div>
            <div class="row wrap"><button type="button" class="btn outline sm" id="whgps">${icon("crosshair", 14)} Use my current location</button><button class="btn sm" id="whsave">Save location</button></div></div></div>
          <div class="panel"><header><h3>Customer accounts</h3><span class="spacer"></span><span class="small muted">${custs.length}</span></header><div class="pbody small">Customers create their own accounts on the website. See them all, with their orders, under <a href="#/customers"><b>Customers</b></a>.</div></div>
          <div class="panel"><header><h3>Demo data</h3></header><div class="pbody stack"><div class="small muted">Reset all orders, stock and accounts to the starting demo state.</div><div><button class="btn danger" id="resetdb">Reset demo data</button></div>${online ? '<div class="small muted">Accounts and sign-in records are kept in Supabase and are not affected.</div>' : ""}</div></div>
        </div></div>`);
    $("#adduser").onclick = () => modal("Add staff user", `<div class="stack"><div class="field"><label>Full name</label><input class="input" id="un"></div><div class="field"><label>Email (used to sign in)</label><input class="input" id="ue" type="email"></div><div class="field"><label>Phone</label><input class="input" id="up"></div>
      <div class="field"><label>Role</label><select class="input" id="ur"><option value="staff">Warehouse Staff</option><option value="driver">Driver</option><option value="admin">Admin (Manager)</option></select></div>
      <div class="field"><label>Temporary password (min. 8 characters)</label><input class="input" id="uw" type="text"></div><div class="err"></div></div>`,
      [["Cancel", "outline", () => true], ["Create user", "", (m) => { S.register({ type: "staff", role: m.querySelector("#ur").value, name: m.querySelector("#un").value, email: m.querySelector("#ue").value, phone: m.querySelector("#up").value, password: m.querySelector("#uw").value }).then(() => { toast("User created"); render(); }).catch((e) => toast(e.message)); }]]);
    root.querySelectorAll("[data-reset]").forEach((b) => (b.onclick = () => modal("Reset password", `<div class="stack"><div class="field"><label>New temporary password</label><input class="input" id="np" type="text" minlength="8"></div><div class="err"></div></div>`, [["Cancel", "outline", () => true], ["Reset", "", (m) => { const v = m.querySelector("#np").value; if (v.length < 8) throw new Error("Use at least 8 characters."); (online ? YaoAuth.adminSetPassword(b.dataset.reset, v) : S.setPassword(b.dataset.reset, v)).then(() => toast("Password reset")).catch((e) => toast(e.message)); }]])));
    root.querySelectorAll("[data-toggle]").forEach((b) => (b.onclick = () => { if (online) { const x = staff.find((y) => y.id === b.dataset.toggle); YaoAuth.setActive(x.id, !x.active).then(render).catch((e) => toast(e.message)); return; } const d = S.load(); const x = d.users.find((y) => y.id === b.dataset.toggle); x.active = !x.active; S.save(d); render(); }));
    const wh = { lat: db.settings.warehouseLat, lng: db.settings.warehouseLng };
    const whp = YaoMap.picker($("#wh-map"), { lat: wh.lat, lng: wh.lng, onChange: (p) => { Object.assign(wh, p); $("#whtxt").textContent = "Pin moved. Click Save location."; } });
    $("#whgps").onclick = () => whp.locate().catch((e) => toast(e.message));
    $("#whsave").onclick = () => { if (!YaoMap.has(wh)) return toast("Drop the pin on the warehouse first."); C.saveWarehouse($("#wha").value.trim() || "Main Warehouse, Tantra Hills, Accra", wh.lat, wh.lng).then(() => toast("Warehouse location saved")).catch((e) => toast(e.message)); };
    $("#saveset").onclick = () => { C.saveRules(Math.max(2, parseInt($("#wm").value, 10) || 4), Math.max(0, parseInt($("#dtf").value, 10) || 0)).then(() => { toast("Rules saved"); render(); }).catch((e) => toast(e.message)); };
    $("#resetdb").onclick = () => modal("Reset demo data?", "<p>This clears all demo orders, stock changes and new accounts. You will be signed out.</p>", [["Cancel", "outline", () => true], ["Reset", "danger", () => { S.reset().then(() => { location.hash = "#/login"; render(); }); }]]);
  }

  // ---------- product photos ----------
  function bindPhotos() { root.querySelectorAll("[data-photos]").forEach((b) => (b.onclick = () => photosModal(b.dataset.photos))); }
  function photosModal(id) {
    const p = S.product(id); const list = () => (p.photos && p.photos.length ? p.photos : p.photo ? [p.photo] : []);
    const body = () => `<div class="stack"><b>${esc(p.name)}</b><div class="small muted">The first photo is the main one on the website. JPG, PNG or WebP; large photos are resized automatically.</div>
      <div class="photo-grid">${list().map((x, i) => `<figure><img src="${S.photoSrc(x)}" alt="">${i === 0 ? '<span class="badge success">Main</span>' : `<button class="btn sm outline" data-main="${i}">Make main</button>`}<button class="btn sm ghost" data-rm="${i}">${icon("x", 12)} Remove</button></figure>`).join("") || '<div class="muted small">No photos yet.</div>'}</div>
      <label class="btn outline" style="align-self:flex-start">${icon("plus", 14)} Upload photo<input type="file" id="pf" accept="image/jpeg,image/png,image/webp" hidden></label><div class="err"></div></div>`;
    const m = modal("Product photos", body(), [["Done", "", () => { render(); return true; }]]);
    const wire = () => {
      const redraw = () => { m.querySelector(".modal .body").innerHTML = body(); wire(); };
      const save = (arr) => C.setPhotos(p.id, arr).then(() => { Object.assign(p, S.product(p.id)); redraw(); }).catch((e) => toast(e.message));
      m.querySelectorAll("[data-main]").forEach((b) => (b.onclick = () => { const a = list().slice(); const [x] = a.splice(Number(b.dataset.main), 1); a.unshift(x); save(a); }));
      m.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = () => { if (!confirm("Remove this photo?")) return; const a = list().slice(); a.splice(Number(b.dataset.rm), 1); save(a); }));
      m.querySelector("#pf").onchange = (e) => { const f = e.target.files[0]; if (!f) return; toast("Uploading…"); C.uploadPhoto(p.id, f).then(() => { Object.assign(p, S.product(p.id)); toast("Photo added"); redraw(); }).catch((er) => { m.querySelector(".err").innerHTML = `<div class="form-error">${esc(er.message)}</div>`; }); };
    };
    wire();
  }

  // ---------- offers ----------
  function offers(u, r) {
    const db = S.load(); const t = new Date().toISOString().slice(0, 10);
    const list = (db.offers || []).filter((o) => o.active).map((o) => Object.assign({}, o, { p: S.product(o.productId) })).filter((o) => o.p);
    const state = (o) => (o.starts && o.starts > t ? "Scheduled" : o.ends && o.ends < t ? "Ended" : "Running");
    shell(u, "offers", "Offers", "Special prices shown on the customer website. The website shows the offer price and the normal price crossed out.", `
      <div class="filters-bar"><span class="small muted">${list.length} offer${list.length === 1 ? "" : "s"}</span><span class="spacer"></span><button class="btn" id="addo">${icon("plus", 16)} New offer</button></div>
      <div class="table-wrap"><table class="table"><thead><tr><th>Product</th><th>Label</th><th class="num">Normal (retail)</th><th class="num">Wholesale</th><th class="num">Offer price</th><th>From</th><th>Until</th><th>Status</th><th></th></tr></thead><tbody>
      ${list.map((o) => `<tr><td><div class="row">${thumb(o.p).replace('class="thumb"', 'class="thumb" style="width:36px;height:40px;border-radius:6px;overflow:hidden;display:grid;place-items:center;background:#eee;font-size:10px;color:#999;flex:none"')}<b class="small">${esc(o.p.name)}</b></div></td><td>${esc(o.label)}</td><td class="num">${fmt(o.p.r)}</td><td class="num">${fmt(o.p.w)}</td><td class="num"><b>${fmt(o.price)}</b></td><td class="small">${o.starts || "—"}</td><td class="small">${o.ends || "No end date"}</td><td>${state(o) === "Running" ? '<span class="badge success">Running</span>' : `<span class="badge warning">${state(o)}</span>`}</td><td><button class="btn sm outline" data-end="${o.id}">End offer</button></td></tr>`).join("") || '<tr><td colspan="9" class="muted">No offers yet. Click <b>New offer</b> to put a product on offer.</td></tr>'}
      </tbody></table></div>
      <p class="small muted">An offer price applies to any quantity. If the wholesale price for a large order is lower, the customer gets the lower price.</p>`);
    $("#addo").onclick = () => {
      const m = modal("New offer", `<div class="stack">
        <div class="field"><label>Product</label><input class="input" id="op" list="oplist" placeholder="Start typing a product name"><datalist id="oplist">${db.products.filter((p) => p.w != null || p.r != null).map((p) => `<option value="${esc(p.name)} · ${esc(p.pack)} [${p.id}]">`).join("")}</datalist><span class="small muted" id="oinfo"></span></div>
        <div class="row"><div class="field" style="flex:1"><label>Offer price per carton (GH₵)</label><input class="input" id="oprice" type="number" step="0.01" min="0"></div><div class="field" style="flex:1"><label>Or % off the normal price</label><input class="input" id="opct" type="number" min="1" max="90" placeholder="e.g. 10"></div></div>
        <div class="field"><label>Label shown on the website</label><input class="input" id="olabel" value="Special offer" maxlength="40"></div>
        <div class="row"><div class="field" style="flex:1"><label>Starts</label><input class="input" id="ostart" type="date" value="${t}"></div><div class="field" style="flex:1"><label>Ends (optional)</label><input class="input" id="oend" type="date"></div></div>
        <div class="err"></div></div>`,
        [["Cancel", "outline", () => true], ["Save offer", "", (mm) => {
          const p = pick(); if (!p) throw new Error("Choose a product from the list.");
          const price = Number(mm.querySelector("#oprice").value); if (!(price > 0)) throw new Error("Enter the offer price, or a % off.");
          if (p.r != null && price >= p.r) throw new Error("The offer price should be lower than the normal price (" + fmt(p.r) + ").");
          C.addOffer({ productId: p.id, price, label: mm.querySelector("#olabel").value, starts: mm.querySelector("#ostart").value, ends: mm.querySelector("#oend").value }, u.id).then(() => { toast("Offer saved. It now shows on the website."); render(); }).catch((e) => toast(e.message));
        }]]);
      const pick = () => { const v = m.querySelector("#op").value; const id = (v.match(/\[(P\d+)\]$/) || [])[1]; return id ? S.product(id) : null; };
      const pct = () => { const p = pick(), x = Number(m.querySelector("#opct").value); if (p && p.r != null && x > 0) m.querySelector("#oprice").value = (Math.round(p.r * (100 - x)) / 100).toFixed(2); };
      m.querySelector("#op").oninput = () => { const p = pick(); m.querySelector("#oinfo").textContent = p ? `Normal price ${fmt(p.r)} · wholesale ${fmt(p.w)} · stock ${p.stock} cartons` : ""; pct(); };
      m.querySelector("#opct").oninput = pct;
    };
    root.querySelectorAll("[data-end]").forEach((b) => (b.onclick = () => { if (!confirm("End this offer? The website goes back to the normal price.")) return; C.endOffer(b.dataset.end).then(() => { toast("Offer ended"); render(); }).catch((e) => toast(e.message)); }));
  }

  // Sign-in records for both systems, kept in Supabase (admin only).
  // ---------- customers (accounts on the website + phone / walk-in buyers) ----------
  async function customers(u, r) {
    const q = (r.params.get("q") || "").trim().toLowerCase(), f = r.params.get("f") || "all";
    const online = window.YaoAuth && YaoAuth.enabled;
    shell(u, "customers", "Customers", "Everyone who has bought from us or has an account on the website, newest first", '<div class="panel"><div class="pbody muted">Loading…</div></div>');
    const db = S.load();
    let accounts = db.users.filter((x) => x.type === "customer").map((x) => ({ id: x.sbId || x.id, email: x.email, name: x.name, business: x.business, phone: x.phone, address: x.address, active: x.active !== false, created_at: x.created }));
    if (online) { try { accounts = await YaoAuth.listCustomers(); } catch (e) { toast(e.message); } }
    if (route().parts[0] !== "customers") return;
    const digits = (s) => String(s || "").replace(/\D/g, "").slice(-9);
    const localIds = (a) => db.users.filter((x) => x.type === "customer" && (x.sbId === a.id || x.id === a.id || x.email === a.email)).map((x) => x.id).concat(a.id);
    const NEW_DAYS = 30, isNew = (d) => d && Date.now() - new Date(d) < NEW_DAYS * 864e5;
    const list = accounts.map((a) => { const ids = localIds(a); const orders = db.orders.filter((o) => ids.includes(o.customerId)); return Object.assign({ kind: "Online account", orders, ids }, a); });
    // Phone, walk-in and WhatsApp buyers without an account, grouped by phone number (or name).
    const known = new Set(list.flatMap((c) => c.ids));
    const offline = {};
    db.orders.filter((o) => !o.customerId || !known.has(o.customerId)).forEach((o) => {
      const k = digits(o.phone) || (o.customerName || "").toLowerCase(); if (!k) return;
      const c = offline[k] || (offline[k] = { id: "x-" + k, kind: "No account", name: o.customerName, phone: o.phone, orders: [], active: true, created_at: o.created });
      c.orders.push(o); if (o.created < c.created_at) c.created_at = o.created;
    });
    let all = list.concat(Object.values(offline)).map((c) => { const live = c.orders.filter((o) => o.status !== "Cancelled"); return Object.assign(c, { spent: live.reduce((s, o) => s + o.total, 0), lastOrder: c.orders.reduce((m, o) => (o.created > m ? o.created : m), "") }); });
    const n = { all: all.length, new: all.filter((c) => isNew(c.created_at)).length, online: list.length, offline: all.length - list.length, disabled: all.filter((c) => !c.active).length };
    if (f === "new") all = all.filter((c) => isNew(c.created_at)); if (f === "online") all = all.filter((c) => c.kind === "Online account"); if (f === "offline") all = all.filter((c) => c.kind === "No account"); if (f === "disabled") all = all.filter((c) => !c.active);
    if (q) all = all.filter((c) => [c.name, c.business, c.email, c.phone, c.address].some((v) => String(v || "").toLowerCase().includes(q)) || digits(c.phone).includes(q.replace(/\D/g, "") || "~"));
    all.sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
    const qs = (k, v) => { const p = new URLSearchParams(r.params); if (v && v !== "all") p.set(k, v); else p.delete(k); return "#/customers?" + p.toString(); };
    const chip = (v, label) => `<a class="chip ${f === v ? "on" : ""}" href="${qs("f", v)}">${label} <span class="muted">${n[v]}</span></a>`;
    const day = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");
    const wa = (p) => { const d = String(p || "").replace(/\D/g, ""); return d ? "https://wa.me/" + (d.startsWith("0") ? "233" + d.slice(1) : d) : null; };
    root.querySelector(".content").innerHTML = `
      <div class="filters-bar"><input class="input" id="cq" placeholder="Search name, business, phone or email" value="${esc(q)}" style="max-width:320px">
        ${chip("all", "All")}${chip("new", "New (" + NEW_DAYS + " days)")}${chip("online", "Online accounts")}${chip("offline", "Phone / walk-in")}${n.disabled ? chip("disabled", "Disabled") : ""}</div>
      <div class="table-wrap"><table class="table"><thead><tr><th>Customer</th><th>Contact</th><th>Type</th><th>Customer since</th><th>Last sign-in</th><th class="num">Orders</th><th class="num">Spent</th><th></th></tr></thead><tbody>
      ${all.map((c) => `<tr><td><b>${esc(c.business || c.name || "—")}</b>${c.business && c.name ? `<div class="small muted">${esc(c.name)}</div>` : ""}${isNew(c.created_at) ? ' <span class="badge info">New</span>' : ""}${c.active ? "" : ' <span class="badge danger">Disabled</span>'}</td>
        <td class="small">${c.phone ? `<a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>` : ""}${c.email ? `<div class="muted">${esc(c.email)}</div>` : ""}</td>
        <td class="small">${c.kind}</td><td class="small">${day(c.created_at)}</td><td class="small">${c.kind === "No account" ? "—" : c.last_sign_in ? dt(c.last_sign_in) : "Never"}</td>
        <td class="num">${c.orders.length}</td><td class="num">${fmt(c.spent)}</td><td><button class="btn sm outline" data-cust="${esc(c.id)}">View</button></td></tr>`).join("") || '<tr><td colspan="8" class="muted">No customers match.</td></tr>'}
      </tbody></table></div>
      <p class="small muted">Online accounts come from the website (Supabase). Phone, walk-in and WhatsApp buyers are taken from the orders and grouped by phone number. "New" means the first account or order was in the last ${NEW_DAYS} days.</p>`;
    const cq = $("#cq"); let t; cq.oninput = () => { clearTimeout(t); t = setTimeout(() => { location.hash = qs("q", cq.value.trim()); }, 350); };
    if (q) { cq.focus(); cq.setSelectionRange(cq.value.length, cq.value.length); }
    root.querySelectorAll("[data-cust]").forEach((b) => (b.onclick = () => {
      const c = all.find((x) => x.id === b.dataset.cust); const w = wa(c.phone);
      const admin = u.role === "admin" && online && c.kind === "Online account";
      modal(esc(c.business || c.name || "Customer"), `<div class="stack small">
        <div><b>${esc(c.name || "")}</b>${c.business ? " · " + esc(c.business) : ""}</div>
        ${c.phone ? `<div>${icon("phone", 14)} <a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>${w ? ` · <a href="${w}" target="_blank" rel="noopener">WhatsApp</a>` : ""}</div>` : ""}
        ${c.email ? `<div>${icon("mail", 14)} <a href="mailto:${esc(c.email)}">${esc(c.email)}</a></div>` : ""}
        ${c.address ? `<div>${icon("pin", 14)} ${esc(c.address)}</div>` : ""}
        <div class="muted">${c.kind} · customer since ${day(c.created_at)}${c.kind === "Online account" ? ` · ${c.sign_ins || 0} sign-in${c.sign_ins == 1 ? "" : "s"}` : ""}</div>
        <h4 style="margin:8px 0 0">Orders (${c.orders.length}) · ${fmt(c.spent)}</h4>
        ${c.orders.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Order</th><th>Date</th><th>Status</th><th class="num">Total</th></tr></thead><tbody>${c.orders.slice().sort((a, b) => b.created.localeCompare(a.created)).map((o) => `<tr><td><a href="#/orders/${o.id}" data-close>${o.id}</a></td><td>${dt(o.created)}</td><td>${badge(o.status)}</td><td class="num">${fmt(o.total)}</td></tr>`).join("")}</tbody></table></div>` : '<div class="muted">No orders yet.</div>'}
        <div class="muted">Orders are still kept per browser in this prototype, so this shows the orders recorded on this computer.</div></div>`,
        [["Close", "outline", () => true]].concat(admin ? [[c.active ? "Disable account" : "Enable account", c.active ? "danger" : "", () => { YaoAuth.setActive(c.id, !c.active).then(() => { toast(c.active ? "Account disabled. They can no longer sign in." : "Account enabled."); render(); }).catch((e) => toast(e.message)); return true; }]] : []));
      document.querySelectorAll(".modal [data-close]").forEach((a) => a.addEventListener("click", () => document.querySelectorAll(".modal-back, .modal").forEach((m) => m.remove())));
    }));
  }

  async function logins(u, r) {
    const appF = r.params.get("app") || "", evF = r.params.get("event") || "";
    const qs = (k, v) => { const p = new URLSearchParams(r.params); if (v) p.set(k, v); else p.delete(k); return "#/logins?" + p.toString(); };
    const chip = (k, v, label, cur) => `<a class="chip ${cur === v ? "on" : ""}" href="${qs(k, v)}">${label}</a>`;
    const head = `<div class="filters-bar"><span class="small muted">System</span>${chip("app", "", "Both", appF)}${chip("app", "website", "Customer website", appF)}${chip("app", "company", "Company web app", appF)}
      <span class="small muted" style="margin-left:12px">Event</span>${chip("event", "", "All", evF)}${chip("event", "sign_in", "Sign-ins", evF)}${chip("event", "failed", "Failed", evF)}${chip("event", "sign_out", "Sign-outs", evF)}${chip("event", "password_changed", "Password changes", evF)}</div>`;
    if (!(window.YaoAuth && YaoAuth.enabled)) return shell(u, "logins", "Sign-in records", "", head + '<div class="panel"><div class="pbody">Sign-in records are kept in Supabase. Supabase is not configured in this copy (see shared/js/config.js).</div></div>');
    shell(u, "logins", "Sign-in records", "Every sign-in, sign-out, failed attempt and password change on both systems, stored in Supabase", head + '<div class="panel"><div class="pbody muted">Loading…</div></div>');
    let rows = [];
    try { rows = await YaoAuth.loginRecords({ app: appF, event: evF, limit: 200 }); } catch (e) { toast(e.message); }
    if (route().parts[0] !== "logins") return;
    const label = { sign_in: "Signed in", sign_out: "Signed out", failed: "Failed sign-in", password_changed: "Password changed" };
    const tone = { sign_in: "Paid", sign_out: "Received", failed: "Cancelled", password_changed: "Awaiting payment" };
    const device = (s) => (!s ? "—" : /Mobile|Android|iPhone/i.test(s) ? "Phone" : /iPad|Tablet/i.test(s) ? "Tablet" : "Computer");
    root.querySelector(".content").innerHTML = head + `<div class="table-wrap"><table class="table"><thead><tr><th>When</th><th>System</th><th>Account</th><th>Event</th><th>Device</th></tr></thead><tbody>
      ${rows.map((x) => `<tr><td>${dt(x.created_at)}</td><td>${x.app === "website" ? "Customer website" : "Company web app"}</td><td class="small">${esc(x.email)}</td><td>${badge(tone[x.event]).replace(/>[^<]*</, ">" + label[x.event] + "<")}</td><td class="small muted" title="${esc(x.user_agent || "")}">${device(x.user_agent)}</td></tr>`).join("") || '<tr><td colspan="5" class="muted">No records yet.</td></tr>'}
      </tbody></table></div><p class="small muted">Showing the latest ${rows.length} records.</p>`;
  }

  // ---------- router ----------
  const PAGES = { dashboard, "new-order": newOrder, orders, preorders, stock, alerts, activity, payments, deliveries, drivers: driversPage, "my-deliveries": myDeliveries, history: driverHistory, products, users, settings: users, logins, offers, customers };
  function render() {
    const u = S.currentUser("staff"); const r = route(); const page = r.parts[0];
    if (page === "reset") return resetPage();
    if (!u) { if (page === "forgot") return forgotPage(); if (page !== "login") history.replaceState(null, "", "#/login"); return loginPage(); }
    const allowed = S.ROLE_PAGES[u.role];
    if (!allowed.includes(page)) { location.hash = "#/" + allowed[0]; return; }
    window.scrollTo(0, 0); PAGES[page](u, r);
  }
  window.addEventListener("hashchange", render);
  window.addEventListener("storage", (e) => { if (e.key === "yao-proto-db-v2" && !document.querySelector(".modal-back")) render(); });
  C.onMessage((msg) => toast(msg));
  // Live updates: orders, deliveries and driver status changed on another computer or phone.
  const typing = () => { const a = document.activeElement; return a && /INPUT|TEXTAREA|SELECT/.test(a.tagName); };
  function live() { O.subscribe(() => { if (!document.querySelector(".modal-back") && !typing() && S.currentUser("staff")) render(); }); }
  // A signed-in driver tells the warehouse every 2 minutes that they are still available.
  setInterval(() => { const u = S.currentUser("staff"); if (!u || u.role !== "driver" || document.visibilityState !== "visible") return; const me = O.drivers().find((d) => d.id === O.me(u)); if (!O.online || (me && me.online)) O.presence(true, u); }, 120000);
  S.ready().then(() => (window.YaoAuth ? YaoAuth.init("company") : null)).then(() => C.sync("company")).then(() => O.sync("company")).then(() => {
    const u = S.currentUser("staff"); if (u) { live(); if (u.role === "driver") { const me = O.drivers().find((d) => d.id === O.me(u)); if (!me || me.online || !O.online) O.presence(true, u); } }
    render();
  });
  // pick up stock and offers changed on other computers when the tab is used again
  let lastSync = Date.now();
  window.addEventListener("focus", () => { if (Date.now() - lastSync < 30000 || document.querySelector(".modal-back") || !S.currentUser("staff")) return; lastSync = Date.now(); Promise.all([C.sync("company"), O.sync("company")]).then(render); });
})();
