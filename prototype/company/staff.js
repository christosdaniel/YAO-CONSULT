/* Yao Consult — company web app (staff, admin, driver). Runs in any browser,
 * nothing to install. Every page checks the signed-in user's role (FR16).
 */
(function () {
  "use strict";
  const B = window.YAO_BASE || "";
  const C = window.YaoCatalogue;
  const S = window.YaoStore, $ = (s, el = document) => el.querySelector(s), esc = S.esc, fmt = S.fmt, dt = S.dt;
  const root = $("#root");
  const ROLE_LABEL = { admin: "Admin (Manager)", staff: "Warehouse Staff", driver: "Driver" };

  function toast(msg) { document.querySelectorAll(".toast").forEach((x) => x.remove()); const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2800); }
  function route() { const h = location.hash.replace(/^#\/?/, ""); const [path, qs] = h.split("?"); return { parts: (path || "").split("/"), params: new URLSearchParams(qs || "") }; }
  const tone = (s) => (/Delivered|Collected|Cleared|Paid|Fulfilled|In stock/.test(s) ? "success" : /Awaiting|Pending|Low|Pay on/.test(s) ? "warning" : /Out of stock|Cancelled/.test(s) ? "danger" : "info");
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
      try { const u = await S.login("staff", f.email.value, f.password.value); await C.sync("company"); location.hash = "#/" + S.ROLE_PAGES[u.role][0]; render(); }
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
    ["OPERATIONS"], ["dashboard", "chart", "Dashboard"], ["new-order", "plus", "New order"], ["orders", "list", "Orders"], ["preorders", "hourglass", "Pre-orders"], ["customers", "users", "Customers"],
    ["WAREHOUSE"], ["stock", "package", "Stock"], ["offers", "tag", "Offers"], ["alerts", "alert", "Low-stock alerts"], ["activity", "history", "Stock activity"],
    ["FINANCE & FLEET"], ["payments", "wallet", "Payments"], ["deliveries", "truck", "Deliveries"],
    ["ADMIN"], ["products", "tag", "Products & prices"], ["users", "users", "Users & settings"], ["logins", "lock", "Sign-in records"],
  ];
  function counts(db, u) {
    return {
      orders: db.orders.filter((o) => !/Delivered|Collected|Cancelled/.test(o.status)).length,
      preorders: db.preorders.filter((p) => p.status === "Pending").length,
      alerts: db.alerts.filter((a) => !a.resolved).length,
      payments: db.orders.filter((o) => !/Cleared|Paid/.test(o.payment.status)).length,
      deliveries: db.orders.filter((o) => o.fulfilment === "Delivery" && o.status !== "Delivered" && (u.role !== "driver" || (o.delivery && o.delivery.driverId === u.id))).length,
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
    $("#logout").onclick = () => { S.logout("staff"); location.hash = "#/login"; render(); };
    $("#me").onclick = () => myAccount(u);
    $("#menu").onclick = () => $("#sb").classList.toggle("open");
    const gs = $("#gs"); if (gs) gs.onsubmit = (e) => { e.preventDefault(); const q = gs.querySelector("input").value.trim(); location.hash = /^YC-/i.test(q) ? "#/orders/" + q.toUpperCase() : "#/stock?q=" + encodeURIComponent(q); };
  }

  // ---------- pages ----------
  function dashboard(u) {
    const db = S.load(); const today = new Date().toDateString();
    const todays = db.orders.filter((o) => new Date(o.created).toDateString() === today);
    const alerts = db.alerts.filter((a) => !a.resolved);
    const cheques = db.orders.filter((o) => o.payment.status === "Pending clearance");
    const pendingDel = db.orders.filter((o) => o.fulfilment === "Delivery" && o.status !== "Delivered");
    const kpi = (href, ic, cls, label, val, detail) => `<a class="kpi" href="${href}"><div class="top"><span class="ib ${cls}">${icon(ic, 20)}</span>${label}</div><b>${val}</b><span class="small muted">${detail}</span></a>`;
    shell(u, "dashboard", "Dashboard", "Main Warehouse overview · Tantra Hills", `
      <div class="kpis">
        ${kpi("#/orders", "list", "", "Orders today", todays.length, fmt(todays.reduce((s, o) => s + o.total, 0)) + " in sales")}
        ${kpi("#/alerts", "alert", "red", "Low-stock products", alerts.length, alerts.filter((a) => a.qty === 0).length + " out of stock")}
        ${kpi("#/payments", "wallet", "amber", "Cheques pending", cheques.length, fmt(cheques.reduce((s, o) => s + o.total, 0)) + " awaiting clearance")}
        ${kpi("#/deliveries", "truck", "green", "Deliveries open", pendingDel.length, db.vehicles.length + " vehicles in fleet")}
      </div>
      <div class="cols-2">
        <div class="panel"><header><h3>Recent orders</h3><span class="spacer"></span><a class="btn outline sm" href="#/new-order">${icon("plus", 14)} New order</a></header>
          <div class="table-wrap" style="border:0;border-radius:0"><table class="table"><thead><tr><th>Order</th><th>Customer</th><th>Source</th><th>Type</th><th>Status</th><th class="num">Total</th></tr></thead><tbody>
          ${db.orders.slice(0, 7).map((o) => `<tr><td><a href="#/orders/${o.id}"><b>${o.id}</b></a><div class="small muted">${dt(o.created)}</div></td><td>${esc(o.customerName)}</td><td>${esc(o.source)}</td><td>${esc(o.orderType)}</td><td>${badge(o.status)}</td><td class="num">${fmt(o.total)}</td></tr>`).join("")}
          </tbody></table></div></div>
        <div class="panel"><header><h3>${icon("alert", 18)} Low-stock alerts</h3><span class="spacer"></span><a class="small" href="#/alerts">View all</a></header>
          ${alerts.slice(0, 7).map((a) => { const p = S.product(a.productId); return `<div class="list-row"><div style="flex:1;min-width:0"><b class="small">${esc(p.name)}</b><div class="small muted">${esc(p.pack)} · threshold ${p.threshold}</div></div>${badge(a.qty === 0 ? "Out of stock" : "Low · " + a.qty + " ctns")}<button class="btn sm outline" data-restock="${p.id}">Restock</button></div>`; }).join("") || '<div class="pbody muted">No alerts. All products are above their thresholds.</div>'}
        </div>
      </div>
      <div class="cols-2">
        <div class="panel"><header><h3>${icon("hourglass", 18)} Pending pre-orders</h3><span class="spacer"></span><a class="small" href="#/preorders">View all</a></header>
          ${db.preorders.filter((p) => p.status === "Pending").slice(0, 5).map((po) => { const p = S.product(po.productId); return `<div class="list-row"><div style="flex:1"><b class="small">${esc(p.name)}</b><div class="small muted">${esc(po.customerName)} · ${po.qty} cartons · ${dt(po.created)}</div></div>${badge("Stock " + p.stock)}</div>`; }).join("") || '<div class="pbody muted">No pending pre-orders.</div>'}</div>
        <div class="panel"><header><h3>${icon("truck", 18)} Deliveries in progress</h3></header>
          ${pendingDel.slice(0, 5).map((o) => { const v = o.delivery && db.vehicles.find((x) => x.id === o.delivery.vehicleId); return `<div class="list-row"><div style="flex:1"><b class="small">${o.id} · ${esc(o.customerName)}</b><div class="small muted">${esc(o.address || "")}</div></div>${v ? `<span class="badge info">${esc(v.reg)}</span>` : badge("Needs vehicle")}</div>`; }).join("") || '<div class="pbody muted">No open deliveries.</div>'}</div>
      </div>`);
    bindRestock(u);
  }

  function bindRestock(u) { root.querySelectorAll("[data-restock]").forEach((b) => (b.onclick = () => restockModal(u, b.dataset.restock))); }
  function restockModal(u, productId) {
    const db = S.load(); const p = S.product(productId);
    const pend = db.preorders.filter((x) => x.productId === p.id && x.status === "Pending");
    modal("Record restock", `<div class="stack"><div class="row">${thumb(p).replace('class="thumb"', 'class="thumb" style="width:48px;height:52px;border-radius:8px;overflow:hidden;display:grid;place-items:center;background:#eee"')}<div><b>${esc(p.name)}</b><div class="small muted">${esc(p.pack)} · now ${p.stock} cartons · threshold ${p.threshold}</div></div></div>
      <div class="field"><label>Cartons received</label><input class="input" id="rq" type="number" min="1" value="${Math.max(p.threshold * 2 - p.stock, 50)}"></div>
      <div class="field"><label>Supplier / delivery note reference</label><input class="input" id="rr" placeholder="e.g. GRN-2026-118"></div>
      ${pend.length ? `<div class="note">${icon("hourglass", 14)} ${pend.length} pending pre-order(s) for ${pend.reduce((s, x) => s + x.qty, 0)} cartons will be turned into orders automatically, oldest first.</div>` : ""}
      <div class="err"></div></div>`,
      [["Cancel", "outline", () => true], ["Save restock", "", (m) => { const r = S.restock(p.id, parseInt(m.querySelector("#rq").value, 10), u.id, m.querySelector("#rr").value.trim()); toast(`Stock updated to ${r.product.stock} cartons` + (r.fulfilled.length ? ` · ${r.fulfilled.length} pre-order(s) fulfilled` : "")); render(); }]]);
  }

  function newOrder(u) {
    const db = S.load(); let lines = []; let q = ""; let catF = "";
    const draw = () => {
      const res = db.products.filter((p) => (!catF || p.cat === catF) && (!q || p.name.toLowerCase().includes(q.toLowerCase()))).slice(0, 60);
      const priced = lines.map((l) => S.lineFor(S.product(l.productId), l.qty));
      const total = priced.reduce((s, l) => s + l.subtotal, 0);
      $("#pos").innerHTML = `<div class="panel"><header><h3>Products</h3><span class="spacer"></span></header>
        <div class="pbody" style="display:flex;gap:10px;flex-wrap:wrap"><input class="input" id="pq" placeholder="Search product name…" value="${esc(q)}" style="flex:1;min-width:200px"><select class="input" id="pc" style="width:auto"><option value="">All categories</option>${window.YAO_CATEGORIES.map((c) => `<option ${c === catF ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div>
        <div class="results">${res.map((p) => `<div class="prod-row">${thumb(p)}<div style="flex:1;min-width:0"><b class="small">${esc(p.name)}</b><div class="small muted">${esc(p.pack)} · W ${fmt(p.w)} · R ${fmt(p.r)}</div></div>${p.stock === 0 ? badge("Out of stock") : `<span class="small muted">${p.stock} ctns</span>`}<button class="btn sm ${p.stock === 0 ? "outline" : ""}" data-pick="${p.id}" ${p.w == null && p.r == null ? "disabled" : ""}>${p.stock === 0 ? "Pre-order" : "Add"}</button></div>`).join("")}</div></div>
      <div class="panel"><header><h3>Order details</h3></header><div class="pbody stack">
        <div class="field"><label>Order source</label><div class="role-tabs"><button type="button" class="on" data-src="Phone">Phone</button><button type="button" data-src="Walk-in">Walk-in</button><button type="button" data-src="WhatsApp">WhatsApp</button></div></div>
        <div class="field"><label>Customer / business name</label><input class="input" id="cn" placeholder="e.g. Osu Lounge & Bar"></div>
        <div class="field"><label>Phone</label><input class="input" id="cp" placeholder="024 000 0000"></div>
        <div>${priced.length ? priced.map((l) => `<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line)"><div style="flex:1;min-width:0"><b class="small">${esc(l.name)}</b><div class="small muted">${fmt(l.unit)} · <span class="badge ${l.tier === "Wholesale" ? "info" : "neutral"}">${l.tier}</span></div></div><div class="qty"><button data-d="-1" data-id="${l.productId}">−</button><input value="${l.qty}" data-qi="${l.productId}"><button data-d="1" data-id="${l.productId}">+</button></div><b class="small" style="width:90px;text-align:right">${fmt(l.subtotal)}</b></div>`).join("") : '<div class="muted small">Add products from the list.</div>'}</div>
        <div class="row"><span class="badge info">${priced.length ? S.orderType(priced) : "—"}</span><span class="spacer"></span><b style="font-size:20px">${fmt(total)}</b></div>
        <div class="field"><label>Fulfilment</label><select class="input" id="ff"><option>Pickup</option><option>Delivery</option></select></div>
        <div class="field hidden" id="addrf"><label>Delivery address</label><input class="input" id="fa"></div>
        <div class="field"><label>Payment method</label><select class="input" id="pm"><option>Cash</option><option>MoMo</option><option>Bank transfer</option><option>Bank cheque</option></select></div>
        <div class="small muted" id="pmn"></div>
        <div class="err"></div>
        <button class="btn block" id="save" ${priced.length ? "" : "disabled"}>Save order</button></div></div>`;
      $("#pq").oninput = (e) => { q = e.target.value; draw(); const i = $("#pq"); i.focus(); i.setSelectionRange(q.length, q.length); };
      $("#pc").onchange = (e) => { catF = e.target.value; draw(); };
      root.querySelectorAll("[data-pick]").forEach((b) => (b.onclick = () => { const p = S.product(b.dataset.pick); if (p.stock === 0) return preorderModal(u, p); const l = lines.find((x) => x.productId === p.id); if (l) l.qty = Math.min(p.stock, l.qty + 1); else lines.push({ productId: p.id, qty: 1 }); draw(); }));
      root.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => { const l = lines.find((x) => x.productId === b.dataset.id); const p = S.product(l.productId); l.qty = Math.min(p.stock, l.qty + Number(b.dataset.d)); lines = lines.filter((x) => x.qty > 0); draw(); }));
      root.querySelectorAll("[data-qi]").forEach((i) => (i.onchange = () => { const l = lines.find((x) => x.productId === i.dataset.qi); const p = S.product(l.productId); l.qty = Math.min(p.stock, Math.max(0, parseInt(i.value, 10) || 0)); if (l.qty < (parseInt(i.value, 10) || 0)) toast(`Only ${p.stock} cartons in stock`); lines = lines.filter((x) => x.qty > 0); draw(); }));
      let src = "Phone"; root.querySelectorAll("[data-src]").forEach((b) => (b.onclick = () => { src = b.dataset.src; root.querySelectorAll("[data-src]").forEach((x) => x.classList.toggle("on", x === b)); }));
      $("#ff").onchange = (e) => $("#addrf").classList.toggle("hidden", e.target.value !== "Delivery");
      $("#pm").onchange = (e) => { $("#pmn").textContent = e.target.value === "Bank cheque" ? "The order stays Pending until the cheque has cleared (record it under Payments)." : ""; };
      $("#save").onclick = () => {
        try {
          const name = $("#cn").value.trim(); if (!name) throw new Error("Enter the customer or business name.");
          const o = S.placeOrder({ customerName: name, phone: $("#cp").value.trim(), source: src, items: lines, fulfilment: $("#ff").value, address: $("#fa").value.trim(), method: $("#pm").value, userId: u.id });
          toast(`Order ${o.id} saved`); location.hash = "#/orders/" + o.id;
        } catch (e) { root.querySelector(".err").innerHTML = `<div class="form-error">${esc(e.message)}</div>`; }
      };
    };
    shell(u, "new-order", "New order", "Record a phone, WhatsApp or walk-in order", `<div class="pos" id="pos"></div>`);
    draw();
  }

  function preorderModal(u, p) {
    modal("Pre-order: " + esc(p.name), `<div class="stack"><div class="note warn">This product is out of stock. The pre-order becomes an order automatically when a restock is recorded.</div>
      <div class="field"><label>Customer / business name</label><input class="input" id="pn"></div><div class="field"><label>Phone</label><input class="input" id="pp"></div>
      <div class="field"><label>Cartons</label><input class="input" id="pqty" type="number" min="1" value="1"></div><div class="err"></div></div>`,
      [["Cancel", "outline", () => true], ["Save pre-order", "", (m) => { const n = m.querySelector("#pn").value.trim(); if (!n) throw new Error("Enter the customer name."); const r = S.createPreOrder({ customerName: n, phone: m.querySelector("#pp").value.trim(), productId: p.id, qty: parseInt(m.querySelector("#pqty").value, 10) || 1, userId: u.id }); toast(`Pre-order ${r.po.id} saved`); }]]);
  }

  function orders(u, r) {
    if (r.parts[1]) return orderDetail(u, r.parts[1]);
    const db = S.load(); const st = r.params.get("status") || "", src = r.params.get("source") || "";
    const list = db.orders.filter((o) => (!st || (st === "open" ? !/Delivered|Collected|Cancelled/.test(o.status) : o.status === st)) && (!src || o.source === src));
    const qs = (k, v) => { const p = new URLSearchParams(r.params); if (v) p.set(k, v); else p.delete(k); return "#/orders?" + p; };
    shell(u, "orders", "Orders", `${db.orders.length} orders · online, phone, WhatsApp, walk-in and pre-order`, `
      <div class="filters-bar"><select class="input" id="fs"><option value="">All statuses</option><option value="open" ${st === "open" ? "selected" : ""}>Open orders</option>${["Received", "Awaiting payment", "Being prepared", "Ready for pickup", "Out for delivery", "Delivered", "Collected", "Cancelled"].map((s) => `<option ${s === st ? "selected" : ""}>${s}</option>`).join("")}</select>
        <select class="input" id="fsrc"><option value="">All sources</option>${["Online", "Phone", "WhatsApp", "Walk-in", "Pre-order"].map((s) => `<option ${s === src ? "selected" : ""}>${s}</option>`).join("")}</select><span class="spacer"></span><a class="btn" href="#/new-order">${icon("plus", 16)} New order</a></div>
      <div class="table-wrap"><table class="table"><thead><tr><th>Order</th><th>Date</th><th>Customer</th><th>Source</th><th>Type</th><th>Fulfilment</th><th>Payment</th><th>Status</th><th class="num">Total</th></tr></thead><tbody>
      ${list.map((o) => `<tr><td><a href="#/orders/${o.id}"><b>${o.id}</b></a></td><td>${dt(o.created)}</td><td>${esc(o.customerName)}<div class="small muted">${esc(o.phone || "")}</div></td><td>${esc(o.source)}</td><td>${esc(o.orderType)}</td><td>${esc(o.fulfilment)}</td><td>${esc(o.payment.method)}<div>${badge(o.payment.status)}</div></td><td>${badge(o.status)}</td><td class="num"><b>${fmt(o.total)}</b></td></tr>`).join("") || '<tr><td colspan="9" class="muted">No orders match.</td></tr>'}
      </tbody></table></div>`);
    $("#fs").onchange = (e) => (location.hash = qs("status", e.target.value)); $("#fsrc").onchange = (e) => (location.hash = qs("source", e.target.value));
  }

  function orderDetail(u, id) {
    const db = S.load(); const o = db.orders.find((x) => x.id === id); if (!o) return shell(u, "orders", "Order not found", "", '<a href="#/orders">Back to orders</a>');
    const v = o.delivery && db.vehicles.find((x) => x.id === o.delivery.vehicleId);
    const next = o.fulfilment === "Delivery" ? ["Received", "Being prepared", "Out for delivery", "Delivered", "Cancelled"] : ["Received", "Being prepared", "Ready for pickup", "Collected", "Cancelled"];
    shell(u, "orders", "Order " + o.id, `${esc(o.source)} order · ${dt(o.created)}${o.createdBy ? " · recorded by " + esc(userName(o.createdBy)) : ""}`, `
      <div class="cols-2" style="margin-top:0">
        <div class="panel"><header><h3>Items</h3><span class="spacer"></span><span class="badge info">${esc(o.orderType)}</span></header>
          <div class="table-wrap" style="border:0;border-radius:0"><table class="table"><thead><tr><th>Product</th><th>Price tier</th><th class="num">Cartons</th><th class="num">Per carton</th><th class="num">Subtotal</th></tr></thead><tbody>
          ${o.lines.map((l) => `<tr><td><b>${esc(l.name)}</b><div class="small muted">${esc(l.pack)}</div></td><td>${l.tier}</td><td class="num">${l.qty}</td><td class="num">${fmt(l.unit)}</td><td class="num">${fmt(l.subtotal)}</td></tr>`).join("")}
          <tr><td colspan="4" class="num"><b>Total</b></td><td class="num"><b>${fmt(o.total)}</b></td></tr></tbody></table></div></div>
        <div class="stack">
          <div class="panel"><header><h3>Customer</h3></header><div class="pbody small">${esc(o.customerName)}<br>${esc(o.phone || "")}<br>${o.fulfilment === "Delivery" ? icon("truck", 14) + " Delivery to " + esc(o.address || "—") : icon("store", 14) + " Pickup at Tantra Hills"}</div></div>
          <div class="panel"><header><h3>Status</h3><span class="spacer"></span>${badge(o.status)}</header><div class="pbody row wrap">${next.map((s) => `<button class="btn sm ${s === o.status ? "" : "outline"}" data-st="${s}" ${s === o.status ? "disabled" : ""}>${s}</button>`).join("")}</div></div>
          <div class="panel"><header><h3>Payment</h3><span class="spacer"></span>${badge(o.payment.status)}</header><div class="pbody stack small"><div>Method: <b>${esc(o.payment.method)}</b>${o.payment.clearedAt ? ` · confirmed ${dt(o.payment.clearedAt)}` : ""}</div>
            ${!/Cleared|Paid/.test(o.payment.status) ? `<button class="btn sm" id="pay">${o.payment.method === "Bank cheque" ? "Mark cheque as cleared" : "Confirm payment received"}</button>` : ""}</div></div>
          ${o.fulfilment === "Delivery" ? `<div class="panel"><header><h3>Delivery</h3></header><div class="pbody small stack">${v ? `<div>Vehicle <b>${esc(v.reg)}</b> (${esc(v.desc)}) · driver ${esc(userName(o.delivery.driverId))}</div>` : '<div class="muted">No vehicle assigned yet.</div>'}
            ${o.delivery && o.delivery.deliveredAt ? `<div>Delivered <b>${dt(o.delivery.deliveredAt)}</b> at <b>${esc(o.delivery.location)}</b>${o.delivery.receivedBy ? " · received by " + esc(o.delivery.receivedBy) : ""}</div>` : `<a class="btn sm outline" href="#/deliveries">Manage delivery</a>`}</div></div>` : ""}
        </div></div>`);
    root.querySelectorAll("[data-st]").forEach((b) => (b.onclick = () => { if (b.dataset.st === "Cancelled" && !confirm("Cancel order " + o.id + "? Its cartons go back into stock.")) return; S.setOrderStatus(o.id, b.dataset.st, u.id); toast("Status updated"); render(); }));
    const pay = $("#pay"); if (pay) pay.onclick = () => { S.confirmPayment(o.id, u.id); toast("Payment confirmed"); render(); };
  }

  function preorders(u) {
    const db = S.load();
    shell(u, "preorders", "Pre-orders", "Requests for out-of-stock products. Recording a restock fulfils them automatically, oldest first.", `
      <div class="table-wrap"><table class="table"><thead><tr><th>Pre-order</th><th>Requested</th><th>Customer</th><th>Product</th><th class="num">Cartons</th><th class="num">In stock</th><th>Status</th><th></th></tr></thead><tbody>
      ${db.preorders.map((po) => { const p = S.product(po.productId); return `<tr><td><b>${po.id}</b></td><td>${dt(po.created)}</td><td>${esc(po.customerName)}<div class="small muted">${esc(po.phone || "")}</div></td><td>${esc(p.name)}<div class="small muted">${esc(p.pack)}</div></td><td class="num">${po.qty}</td><td class="num">${p.stock}</td><td>${badge(po.status)}${po.orderId ? ` <a class="small" href="#/orders/${po.orderId}">${po.orderId}</a>` : ""}</td><td>${po.status === "Pending" ? `<button class="btn sm outline" data-restock="${p.id}">Record restock</button>` : ""}</td></tr>`; }).join("") || '<tr><td colspan="8" class="muted">No pre-orders.</td></tr>'}
      </tbody></table></div>`);
    bindRestock(u);
  }

  function stock(u, r) {
    const db = S.load(); const q = (r.params.get("q") || "").toLowerCase(), cat = r.params.get("cat") || "", lvl = r.params.get("level") || "";
    let list = db.products.filter((p) => (!q || p.name.toLowerCase().includes(q)) && (!cat || p.cat === cat));
    if (lvl === "low") list = list.filter((p) => p.stock > 0 && p.stock <= p.threshold); if (lvl === "out") list = list.filter((p) => p.stock === 0);
    const qs = (k, v) => { const p = new URLSearchParams(r.params); if (v) p.set(k, v); else p.delete(k); return "#/stock?" + p; };
    const totalCtns = db.products.reduce((s, p) => s + p.stock, 0);
    shell(u, "stock", "Stock", `${db.products.length} product lines · ${totalCtns.toLocaleString()} cartons in the main warehouse (demo figures)`, `
      <div class="filters-bar"><form id="sq" class="search" style="flex:0 1 300px;background:#fff">${icon("search", 16)}<input value="${esc(r.params.get("q") || "")}" placeholder="Search products"></form>
        <select class="input" id="sc"><option value="">All categories</option>${window.YAO_CATEGORIES.map((c) => `<option ${c === cat ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
        <select class="input" id="sl"><option value="">All stock levels</option><option value="low" ${lvl === "low" ? "selected" : ""}>Low stock</option><option value="out" ${lvl === "out" ? "selected" : ""}>Out of stock</option></select>
        <span class="small muted">${list.length} shown</span></div>
      <div class="table-wrap" style="max-height:calc(100vh - 230px)"><table class="table"><thead><tr><th>Product</th><th>Category</th><th>Pack</th><th class="num">Stock (ctns)</th><th class="num">Threshold</th><th>Level</th><th></th></tr></thead><tbody>
      ${list.slice(0, 200).map((p) => `<tr><td><div class="row">${thumb(p).replace('class="thumb"', 'class="thumb" style="width:36px;height:40px;border-radius:6px;overflow:hidden;display:grid;place-items:center;background:#eee;font-size:10px;color:#999;flex:none"')}<b class="small">${esc(p.name)}</b></div></td><td class="small">${esc(p.cat)}</td><td class="small">${esc(p.pack)}</td><td class="num"><b>${p.stock}</b></td><td class="num">${p.threshold}</td><td>${p.stock === 0 ? badge("Out of stock") : p.stock <= p.threshold ? badge("Low stock") : badge("In stock")}</td><td style="white-space:nowrap"><button class="btn sm" data-restock="${p.id}">${icon("download", 14)} Restock</button> <button class="btn sm outline" data-adjust="${p.id}">Count</button> <button class="btn sm ghost" data-photos="${p.id}" title="Photos">${icon("image", 14)} Photos</button></td></tr>`).join("")}
      </tbody></table></div>${list.length > 200 ? '<p class="small muted">Showing the first 200. Use search or filters to narrow down.</p>' : ""}`);
    $("#sq").onsubmit = (e) => { e.preventDefault(); location.hash = qs("q", $("#sq input").value.trim()); };
    $("#sc").onchange = (e) => (location.hash = qs("cat", e.target.value)); $("#sl").onchange = (e) => (location.hash = qs("level", e.target.value));
    bindRestock(u); bindPhotos();
    root.querySelectorAll("[data-adjust]").forEach((b) => (b.onclick = () => { const p = S.product(b.dataset.adjust); modal("Stock count correction", `<div class="stack"><b>${esc(p.name)}</b><div class="small muted">System shows ${p.stock} cartons. Enter the physical count.</div><div class="field"><label>Counted cartons</label><input class="input" id="cq" type="number" min="0" value="${p.stock}"></div><div class="field"><label>Reason</label><input class="input" id="cr" placeholder="e.g. Monthly stock take"></div><div class="err"></div></div>`, [["Cancel", "outline", () => true], ["Save count", "", (m) => { const n = parseInt(m.querySelector("#cq").value, 10); if (!(n >= 0)) throw new Error("Stock cannot be negative."); S.adjustStock(p.id, n, u.id, m.querySelector("#cr").value.trim() || "Count correction"); toast("Stock corrected"); render(); }]]); }));
  }

  function alerts(u) {
    const db = S.load(); const open = db.alerts.filter((a) => !a.resolved);
    shell(u, "alerts", "Low-stock alerts", `Raised when a product reaches its threshold (default ${db.settings.defaultThreshold} cartons). Resolved automatically after restock.`, `
      <div class="table-wrap"><table class="table"><thead><tr><th>Product</th><th>Category</th><th class="num">Stock</th><th class="num">Threshold</th><th>Alert</th><th>Raised</th><th></th></tr></thead><tbody>
      ${open.map((a) => { const p = S.product(a.productId); return `<tr><td><b>${esc(p.name)}</b><div class="small muted">${esc(p.pack)}</div></td><td class="small">${esc(p.cat)}</td><td class="num"><b>${p.stock}</b></td><td class="num">${p.threshold}</td><td>${badge(p.stock === 0 ? "Out of stock" : "Low stock")}</td><td>${dt(a.created)}</td><td><button class="btn sm" data-restock="${p.id}">Record restock</button></td></tr>`; }).join("") || '<tr><td colspan="7" class="muted">No open alerts.</td></tr>'}
      </tbody></table></div>`);
    bindRestock(u);
  }

  function activity(u) {
    const db = S.load();
    shell(u, "activity", "Stock activity", "Every stock change is time-stamped and linked to a user (NFR2)", `
      <div class="table-wrap"><table class="table"><thead><tr><th>When</th><th>Product</th><th>Movement</th><th class="num">Change</th><th class="num">Stock after</th><th>By</th><th>Reference</th></tr></thead><tbody>
      ${db.movements.slice(0, 150).map((m) => { const p = S.product(m.productId); return `<tr><td>${dt(m.at)}</td><td>${esc(p.name)}</td><td>${esc(m.type)}</td><td class="num" style="color:${m.qty < 0 ? "var(--danger)" : "var(--success)"};font-weight:700">${m.qty > 0 ? "+" : ""}${m.qty}</td><td class="num">${m.after}</td><td>${esc(userName(m.userId))}</td><td class="small">${esc(m.ref || "")}</td></tr>`; }).join("") || '<tr><td colspan="7" class="muted">No stock movements yet. Place an order or record a restock to see them here.</td></tr>'}
      </tbody></table></div>`);
  }

  function payments(u, r) {
    const db = S.load(); const f = r.params.get("f") || "pending";
    const list = db.orders.filter((o) => (f === "pending" ? !/Cleared|Paid/.test(o.payment.status) : f === "cheques" ? o.payment.method === "Bank cheque" : true));
    shell(u, "payments", "Payments", "Cash, MoMo, bank transfer and cheque. A cheque counts as paid only when it has cleared.", `
      <div class="filters-bar">${[["pending", "Awaiting confirmation"], ["cheques", "All cheques"], ["all", "All payments"]].map(([k, l]) => `<a class="chip ${f === k ? "on" : ""}" href="#/payments?f=${k}">${l}</a>`).join("")}</div>
      <div class="table-wrap"><table class="table"><thead><tr><th>Order</th><th>Customer</th><th>Method</th><th>Status</th><th>Confirmed</th><th class="num">Amount</th><th></th></tr></thead><tbody>
      ${list.map((o) => `<tr><td><a href="#/orders/${o.id}"><b>${o.id}</b></a><div class="small muted">${dt(o.created)}</div></td><td>${esc(o.customerName)}</td><td>${esc(o.payment.method)}</td><td>${badge(o.payment.status)}</td><td class="small">${o.payment.clearedAt ? dt(o.payment.clearedAt) + (o.payment.confirmedBy ? " · " + esc(userName(o.payment.confirmedBy)) : "") : "—"}</td><td class="num"><b>${fmt(o.total)}</b></td><td>${!/Cleared|Paid/.test(o.payment.status) ? `<button class="btn sm" data-pay="${o.id}">${o.payment.method === "Bank cheque" ? "Mark cleared" : "Confirm received"}</button>` : ""}</td></tr>`).join("") || '<tr><td colspan="7" class="muted">Nothing awaiting confirmation.</td></tr>'}
      </tbody></table></div>`);
    root.querySelectorAll("[data-pay]").forEach((b) => (b.onclick = () => modal("Confirm payment", `<p>Confirm that payment for order <b>${b.dataset.pay}</b> has been received${/cleared/i.test(b.textContent) ? " and the cheque has cleared into the company account" : ""}?</p>`, [["Cancel", "outline", () => true], ["Confirm", "", () => { S.confirmPayment(b.dataset.pay, u.id); toast("Payment confirmed"); render(); }]])));
  }

  function deliveries(u) {
    const db = S.load(); const drivers = db.users.filter((x) => x.role === "driver" && x.active);
    const list = db.orders.filter((o) => o.fulfilment === "Delivery" && (u.role !== "driver" || (o.delivery && o.delivery.driverId === u.id)));
    const open = list.filter((o) => o.status !== "Delivered" && o.status !== "Cancelled"), done = list.filter((o) => o.status === "Delivered");
    const busy = new Set(db.orders.filter((o) => o.status === "Out for delivery" && o.delivery).map((o) => o.delivery.vehicleId));
    const row = (o) => { const v = o.delivery && db.vehicles.find((x) => x.id === o.delivery.vehicleId); return `<tr><td><b>${o.id}</b><div class="small muted">${dt(o.created)}</div></td><td>${esc(o.customerName)}<div class="small muted">${esc(o.phone || "")}</div></td><td class="small">${esc(o.address || "—")}</td><td>${o.lines.reduce((s, l) => s + l.qty, 0)} ctns</td><td>${v ? `<b>${esc(v.reg)}</b><div class="small muted">${esc(userName(o.delivery.driverId))}</div>` : '<span class="muted small">Not assigned</span>'}</td><td>${o.delivery && o.delivery.deliveredAt ? `${dt(o.delivery.deliveredAt)}<div class="small muted">${esc(o.delivery.location)}</div>` : badge(o.status)}</td><td style="white-space:nowrap">${o.status === "Delivered" ? "" : `${u.role !== "driver" ? `<button class="btn sm outline" data-assign="${o.id}">${v ? "Change" : "Assign"} vehicle</button> ` : ""}${v ? `<button class="btn sm" data-deliver="${o.id}">Record delivery</button>` : ""}`}</td></tr>`; };
    shell(u, "deliveries", u.role === "driver" ? "My deliveries" : "Deliveries", "Each delivery records the vehicle, the time delivered and the location delivered (FR8)", `
      <div class="panel"><header><h3>Open deliveries</h3><span class="spacer"></span><span class="small muted">${open.length}</span></header><div class="table-wrap" style="border:0;border-radius:0"><table class="table"><thead><tr><th>Order</th><th>Customer</th><th>Address</th><th>Load</th><th>Vehicle / driver</th><th>Status</th><th></th></tr></thead><tbody>${open.map(row).join("") || '<tr><td colspan="7" class="muted">No open deliveries.</td></tr>'}</tbody></table></div></div>
      <div class="panel" style="margin-top:20px"><header><h3>Delivered</h3></header><div class="table-wrap" style="border:0;border-radius:0"><table class="table"><thead><tr><th>Order</th><th>Customer</th><th>Address</th><th>Load</th><th>Vehicle / driver</th><th>Delivered</th><th></th></tr></thead><tbody>${done.map(row).join("") || '<tr><td colspan="7" class="muted">None yet.</td></tr>'}</tbody></table></div></div>
      ${u.role !== "driver" ? `<div class="panel" style="margin-top:20px"><header><h3>Fleet (${db.vehicles.length} vehicles)</h3></header><div class="pbody" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px">${db.vehicles.map((v) => `<div class="card" style="padding:10px 12px"><b class="small">${esc(v.reg)}</b><div class="small muted">${esc(v.desc)}</div>${busy.has(v.id) ? badge("On delivery") : badge("Available")}</div>`).join("")}</div></div>` : ""}`);
    root.querySelectorAll("[data-assign]").forEach((b) => (b.onclick = () => modal("Assign vehicle · " + b.dataset.assign, `<div class="stack"><div class="field"><label>Vehicle</label><select class="input" id="av">${db.vehicles.map((v) => `<option value="${v.id}">${esc(v.reg)} · ${esc(v.desc)}${busy.has(v.id) ? " (on delivery)" : ""}</option>`).join("")}</select></div><div class="field"><label>Driver</label><select class="input" id="ad">${drivers.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join("")}</select></div><div class="err"></div></div>`, [["Cancel", "outline", () => true], ["Assign & dispatch", "", (m) => { S.assignDelivery(b.dataset.assign, m.querySelector("#av").value, m.querySelector("#ad").value, u.id); toast("Vehicle assigned · order out for delivery"); render(); }]])));
    root.querySelectorAll("[data-deliver]").forEach((b) => (b.onclick = () => {
      const o = db.orders.find((x) => x.id === b.dataset.deliver); const local = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      const m = modal("Record delivery · " + o.id, `<div class="stack"><div class="field"><label>Time delivered</label><input class="input" id="dt" type="datetime-local" value="${local}"></div>
        <div class="field"><label>Location delivered</label><div class="row"><input class="input" id="dl" value="${esc(o.address || "")}"><button type="button" class="btn outline sm" id="gps">${icon("crosshair", 14)} GPS</button></div><span class="small muted">Use GPS to attach the phone's coordinates (optional).</span></div>
        <div class="field"><label>Received by</label><input class="input" id="dr" placeholder="Name of person who received the goods"></div><div class="err"></div></div>`,
        [["Cancel", "outline", () => true], ["Save delivery", "", (mm) => { S.recordDelivery(o.id, { deliveredAt: new Date(mm.querySelector("#dt").value).toISOString(), location: mm.querySelector("#dl").value.trim(), receivedBy: mm.querySelector("#dr").value.trim() }, u.id); toast("Delivery recorded"); render(); }]]);
      m.querySelector("#gps").onclick = () => { if (!navigator.geolocation) return toast("GPS not available on this device"); navigator.geolocation.getCurrentPosition((pos) => { const i = m.querySelector("#dl"); i.value = (i.value ? i.value + " · " : "") + pos.coords.latitude.toFixed(5) + ", " + pos.coords.longitude.toFixed(5); }, () => toast("Could not read location")); };
    }));
  }

  function products(u, r) {
    const db = S.load(); const q = (r.params.get("q") || "").toLowerCase(), flag = r.params.get("flag");
    let list = db.products.filter((p) => !q || p.name.toLowerCase().includes(q)); if (flag) list = list.filter((p) => p.check || (p.w == null && p.r == null));
    const flagged = db.products.filter((p) => p.check || (p.w == null && p.r == null)).length;
    shell(u, "products", "Products & prices", "Wholesale and retail price per carton, and the low-stock threshold for each product", `
      <div class="filters-bar"><form id="pq" class="search" style="flex:0 1 300px;background:#fff">${icon("search", 16)}<input value="${esc(r.params.get("q") || "")}" placeholder="Search products"></form>
        <a class="chip ${!flag ? "on" : ""}" href="#/products">All (${db.products.length})</a><a class="chip ${flag ? "on" : ""}" href="#/products?flag=1">Prices to check (${flagged})</a><span class="spacer"></span><button class="btn" id="addp">${icon("plus", 16)} Add product</button></div>
      <div class="table-wrap" style="max-height:calc(100vh - 230px)"><table class="table"><thead><tr><th>Product</th><th>Category</th><th>Pack</th><th class="num">Wholesale</th><th class="num">Retail</th><th class="num">Threshold</th><th>Note</th><th></th></tr></thead><tbody>
      ${list.slice(0, 200).map((p) => `<tr><td><div class="row">${thumb(p).replace('class="thumb"', 'class="thumb" style="width:36px;height:40px;border-radius:6px;overflow:hidden;display:grid;place-items:center;background:#eee;font-size:10px;color:#999;flex:none"')}<b class="small">${esc(p.name)}</b>${p.offer ? ' <span class="badge success">Offer</span>' : ""}</div></td><td class="small">${esc(p.cat)}</td><td class="small">${esc(p.pack)}</td><td class="num">${fmt(p.w)}</td><td class="num">${fmt(p.r)}</td><td class="num">${p.threshold}</td><td>${p.check ? badge(p.check) : p.w == null && p.r == null ? badge("No price") : ""}</td><td style="white-space:nowrap"><button class="btn sm outline" data-edit="${p.id}">${icon("edit", 14)} Edit</button> <button class="btn sm ghost" data-photos="${p.id}">${icon("image", 14)} Photos</button></td></tr>`).join("")}
      </tbody></table></div>`);
    $("#pq").onsubmit = (e) => { e.preventDefault(); location.hash = "#/products?q=" + encodeURIComponent($("#pq input").value.trim()); };
    const form = (p) => `<div class="stack"><div class="field"><label>Product name</label><input class="input" id="en" value="${esc(p.name || "")}"></div>
      <div class="row"><div class="field" style="flex:1"><label>Category</label><select class="input" id="ec">${window.YAO_CATEGORIES.map((c) => `<option ${c === p.cat ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div><div class="field" style="flex:1"><label>Pack size</label><input class="input" id="ek" value="${esc(p.pack || "")}" placeholder="e.g. 12 × 1 L"></div></div>
      <div class="row"><div class="field" style="flex:1"><label>Wholesale per carton (GH₵)</label><input class="input" id="ew" type="number" step="0.01" value="${p.w ?? ""}"></div><div class="field" style="flex:1"><label>Retail per carton (GH₵)</label><input class="input" id="er" type="number" step="0.01" value="${p.r ?? ""}"></div></div>
      <div class="field"><label>Low-stock threshold (cartons)</label><input class="input" id="et" type="number" min="0" value="${p.threshold ?? db.settings.defaultThreshold}"></div><div class="err"></div></div>`;
    const read = (m) => { const w = m.querySelector("#ew").value, rr = m.querySelector("#er").value; const o = { name: m.querySelector("#en").value.trim(), cat: m.querySelector("#ec").value, pack: m.querySelector("#ek").value.trim(), w: w === "" ? null : Number(w), r: rr === "" ? null : Number(rr), threshold: parseInt(m.querySelector("#et").value, 10) || 0 }; if (!o.name) throw new Error("Enter a product name."); if (o.w != null && o.r != null && o.r < o.w) throw new Error("Retail price should not be lower than the wholesale price."); return o; };
    root.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => { const p = S.product(b.dataset.edit); modal("Edit product", form(p), [["Cancel", "outline", () => true], ["Save changes", "", (m) => { const o = read(m); o.check = null; C.updateProduct(p.id, o, u.id).then(() => { toast("Product updated"); render(); }).catch((e) => { toast(e.message); C.sync().then(render); }); }]]); }));
    $("#addp").onclick = () => modal("Add product", form({}), [["Cancel", "outline", () => true], ["Add product", "", (m) => { C.addProduct(read(m), u.id).then(() => { toast("Product added"); render(); }).catch((e) => toast(e.message)); }]]);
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
          <div class="panel"><header><h3>Customer accounts</h3><span class="spacer"></span><span class="small muted">${custs.length}</span></header><div class="pbody small">Customers create their own accounts on the website. See them all, with their orders, under <a href="#/customers"><b>Customers</b></a>.</div></div>
          <div class="panel"><header><h3>Demo data</h3></header><div class="pbody stack"><div class="small muted">Reset all orders, stock and accounts to the starting demo state.</div><div><button class="btn danger" id="resetdb">Reset demo data</button></div>${online ? '<div class="small muted">Accounts and sign-in records are kept in Supabase and are not affected.</div>' : ""}</div></div>
        </div></div>`);
    $("#adduser").onclick = () => modal("Add staff user", `<div class="stack"><div class="field"><label>Full name</label><input class="input" id="un"></div><div class="field"><label>Email (used to sign in)</label><input class="input" id="ue" type="email"></div><div class="field"><label>Phone</label><input class="input" id="up"></div>
      <div class="field"><label>Role</label><select class="input" id="ur"><option value="staff">Warehouse Staff</option><option value="driver">Driver</option><option value="admin">Admin (Manager)</option></select></div>
      <div class="field"><label>Temporary password (min. 8 characters)</label><input class="input" id="uw" type="text"></div><div class="err"></div></div>`,
      [["Cancel", "outline", () => true], ["Create user", "", (m) => { S.register({ type: "staff", role: m.querySelector("#ur").value, name: m.querySelector("#un").value, email: m.querySelector("#ue").value, phone: m.querySelector("#up").value, password: m.querySelector("#uw").value }).then(() => { toast("User created"); render(); }).catch((e) => toast(e.message)); }]]);
    root.querySelectorAll("[data-reset]").forEach((b) => (b.onclick = () => modal("Reset password", `<div class="stack"><div class="field"><label>New temporary password</label><input class="input" id="np" type="text" minlength="8"></div><div class="err"></div></div>`, [["Cancel", "outline", () => true], ["Reset", "", (m) => { const v = m.querySelector("#np").value; if (v.length < 8) throw new Error("Use at least 8 characters."); (online ? YaoAuth.adminSetPassword(b.dataset.reset, v) : S.setPassword(b.dataset.reset, v)).then(() => toast("Password reset")).catch((e) => toast(e.message)); }]])));
    root.querySelectorAll("[data-toggle]").forEach((b) => (b.onclick = () => { if (online) { const x = staff.find((y) => y.id === b.dataset.toggle); YaoAuth.setActive(x.id, !x.active).then(render).catch((e) => toast(e.message)); return; } const d = S.load(); const x = d.users.find((y) => y.id === b.dataset.toggle); x.active = !x.active; S.save(d); render(); }));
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
  const PAGES = { dashboard, "new-order": newOrder, orders, preorders, stock, alerts, activity, payments, deliveries, products, users, settings: users, logins, offers, customers };
  function render() {
    const u = S.currentUser("staff"); const r = route(); const page = r.parts[0];
    if (page === "reset") return resetPage();
    if (!u) { if (page === "forgot") return forgotPage(); if (page !== "login") history.replaceState(null, "", "#/login"); return loginPage(); }
    const allowed = S.ROLE_PAGES[u.role];
    if (!allowed.includes(page)) { location.hash = "#/" + allowed[0]; return; }
    window.scrollTo(0, 0); PAGES[page](u, r);
  }
  window.addEventListener("hashchange", render);
  window.addEventListener("storage", (e) => { if (e.key === "yao-proto-db-v1" && !document.querySelector(".modal-back")) render(); });
  C.onMessage((msg) => toast(msg));
  S.ready().then(() => (window.YaoAuth ? YaoAuth.init("company") : null)).then(() => C.sync("company")).then(render);
  // pick up stock and offers changed on other computers when the tab is used again
  let lastSync = Date.now();
  window.addEventListener("focus", () => { if (Date.now() - lastSync < 30000 || document.querySelector(".modal-back") || !S.currentUser("staff")) return; lastSync = Date.now(); C.sync("company").then(render); });
})();
