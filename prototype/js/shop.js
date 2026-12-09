/* Yao Consult — customer website (responsive). Hash routes:
 * #/  #/shop?cat=&q=&stock=  #/product/:id  #/cart  #/checkout  #/order/:id
 * #/login  #/register  #/account  #/contact
 */
(function () {
  "use strict";
  const S = window.YaoStore, $ = (s, el = document) => el.querySelector(s), esc = S.esc, fmt = S.fmt;
  const app = $("#app");
  const CART_KEY = "yao-cart";
  const WA = "https://wa.me/233244099138";

  // ---------- cart ----------
  const cart = {
    get: () => JSON.parse(localStorage.getItem(CART_KEY) || "[]"),
    set: (c) => { localStorage.setItem(CART_KEY, JSON.stringify(c)); renderHeader(); },
    add(id, qty) { const c = cart.get(); const l = c.find((x) => x.productId === id); if (l) l.qty += qty; else c.push({ productId: id, qty }); cart.set(c); },
    qty(id, qty) { cart.set(cart.get().map((l) => (l.productId === id ? { ...l, qty } : l)).filter((l) => l.qty > 0)); },
    clear() { cart.set([]); },
    lines() { return cart.get().map((l) => { const p = S.product(l.productId); return p ? Object.assign(S.lineFor(p, l.qty), { p }) : null; }).filter(Boolean); },
  };

  function toast(msg) { document.querySelectorAll(".toast").forEach((x) => x.remove()); const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }
  const stockBadge = (p) => (p.stock === 0 ? '<span class="badge danger">Out of stock</span>' : p.stock <= p.threshold ? `<span class="badge warning">Low stock · ${p.stock} ctns</span>` : '<span class="badge success">In stock</span>');
  const initials = (n) => n.replace(/[^A-Za-z ]/g, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const photo = (p) => { const u = S.photoUrl(p); return u ? `<img src="${u}" alt="${esc(p.name)}" loading="lazy">` : `<div class="noimg"><span class="initials">${esc(initials(p.name))}</span>Photo to be supplied</div>`; };
  const hasPrice = (p) => p.w != null || p.r != null;

  function card(p) {
    const oos = p.stock === 0;
    return `<article class="pcard">
      <a class="ph" href="#/product/${p.id}">${photo(p)}${stockBadge(p)}</a>
      <div class="body">
        <span class="small muted">${esc(p.cat)}${p.sub ? " · " + esc(p.sub) : ""}</span>
        <a class="name" href="#/product/${p.id}">${esc(p.name)}</a>
        <span class="small muted">${esc(p.pack || "Carton")}</span>
        ${hasPrice(p) ? `<div class="prices"><div class="w"><small>WHOLESALE</small><b>${fmt(p.w)}</b></div><div><small>RETAIL</small><b>${fmt(p.r)}</b></div></div><span class="small muted">per carton</span>` : '<div class="note warn" style="margin-top:8px">Price on request</div>'}
        <span class="spacer"></span>
        ${!hasPrice(p) ? `<a class="btn outline block" href="${WA}" target="_blank" rel="noopener">${icon("message", 16)} Ask for price</a>` : oos ? `<a class="btn outline block" href="#/product/${p.id}">${icon("hourglass", 16)} Pre-order</a>` : `<button class="btn block" data-add="${p.id}">${icon("cart", 16)} Add to cart</button>`}
      </div></article>`;
  }

  // ---------- header / footer ----------
  function renderHeader() {
    const u = S.currentUser("customer");
    if (!u) {
      // Signed out: only the sign-in pages are open, so show a slim header.
      $("#site-header").innerHTML = `<div class="util"><div class="container"><a href="tel:0244099138">${icon("phone", 14, "lime")} Call / WhatsApp 0244 099 138</a><span class="spacer"></span><span class="hide-sm">${icon("clock", 14, "lime")} Open 8:00 am – 6:30 pm</span></div></div>
        <header class="site-head"><div class="container main"><a class="logo" href="#/login"><img src="assets/logo.png" alt="Yao Consult & Business Ventures"></a><span class="spacer"></span><a class="btn outline sm" href="#/login">Sign in</a><a class="btn sm" href="#/register">Create account</a></div></header>`;
      $("#tabbar").innerHTML = "";
      return;
    }
    const lines = cart.lines();
    const count = lines.reduce((s, l) => s + l.qty, 0);
    const total = lines.reduce((s, l) => s + l.subtotal, 0);
    $("#site-header").innerHTML = `
      <div class="util"><div class="container">
        <a href="tel:0244099138">${icon("phone", 14, "lime")} Call / WhatsApp 0244 099 138</a>
        <span class="hide-sm">${icon("clock", 14, "lime")} Open 8:00 am – 6:30 pm</span><span class="spacer"></span>
        <span class="hide-sm">${icon("pin", 14, "lime")} Main Warehouse · Tantra Hills, Accra</span>
        <a class="track" href="#/account">${icon("truck", 14, "lime")} Track my order</a>
      </div></div>
      <header class="site-head"><div class="container main">
        <a class="logo" href="#/"><img src="assets/logo.png" alt="Yao Consult & Business Ventures"></a>
        <form class="search" id="search-form">${icon("search", 18)}<input id="q" name="q" placeholder="Search 500+ drinks — Hennessy, Malta Guinness, Verna…" value="${esc(route().params.get("q") || "")}"></form>
        <a class="head-link" href="${u ? "#/account" : "#/login"}">${icon("user", 22)}<span class="lbl"><small>${u ? "Hello, " + esc(u.name.split(" ")[0]) : "Hello, sign in"}</small><b>My account</b></span></a>
        <a class="head-link" href="#/cart">${icon("cart", 24)}${count ? `<span class="cart-count">${count}</span>` : ""}<span class="lbl"><small>Cart</small><b>${fmt(total)}</b></span></a>
      </div>
      <nav class="catnav"><div class="container">
        <a class="all" href="#/shop">${icon("menu", 16)} All categories</a>
        ${window.YAO_CATEGORIES.map((c) => `<a href="#/shop?cat=${encodeURIComponent(c)}">${esc(c)}</a>`).join("")}
        <a class="offers" href="#/shop?offers=1">${icon("tag", 16)} Offers</a>
      </div></nav></header>`;
    $("#search-form").onsubmit = (e) => { e.preventDefault(); location.hash = "#/shop?q=" + encodeURIComponent($("#q").value.trim()); };
    const r = route().path;
    $("#tabbar").innerHTML = [["#/", "home", "Home", r === ""], ["#/shop", "grid", "Shop", r === "shop"], ["#/cart", "cart", "Cart" + (count ? ` (${count})` : ""), r === "cart"], ["#/account", "list", "Orders", r === "account"], [u ? "#/account" : "#/login", "user", u ? "Account" : "Sign in", r === "login"]].map(([h, i, l, on]) => `<a href="${h}" class="${on ? "on" : ""}">${icon(i, 22)}${l}</a>`).join("");
  }
  function renderFooter() {
    $("#site-footer").innerHTML = `<footer class="site-foot"><div class="container">
      <div class="foot-cols">
        <div><span class="foot-logo"><img src="assets/logo.png" alt="Yao Consult"></span><p>Main distributor of alcoholic and non-alcoholic beverages in Ghana, serving retail, wholesale and bulk buyers from our main warehouse at Tantra Hills, Accra.</p></div>
        <div><h4>Shop</h4><ul>${window.YAO_CATEGORIES.slice(0, 6).map((c) => `<li><a href="#/shop?cat=${encodeURIComponent(c)}">${esc(c)}</a></li>`).join("")}</ul></div>
        <div><h4>Customer care</h4><ul><li><a href="#/account">Track my order</a></li><li><a href="#/account">My pre-orders</a></li><li><a href="#/contact">Pickup & delivery</a></li><li><a href="#/contact">Payment methods</a></li><li><a href="#/contact">Retail vs wholesale</a></li></ul></div>
        <div><h4>Contact us</h4><ul><li>${icon("phone", 16)} 0244 099 138</li><li><a href="${WA}" target="_blank" rel="noopener">${icon("message", 16)} WhatsApp 0244 099 138</a></li><li>${icon("mail", 16)} Email: to be confirmed</li><li>${icon("pin", 16)} Tantra Hills, Accra</li><li>${icon("clock", 16)} 8:00 am – 6:30 pm</li></ul></div>
      </div>
      <div class="foot-bottom"><span>© 2026 Yao Consult & Business Ventures · Prices in Ghana cedis (GH₵), per carton · Prototype with demo stock data</span>
      <span class="row wrap">We accept <span class="paychip">Cash</span><span class="paychip">MoMo</span><span class="paychip">Bank transfer</span><span class="paychip">Bank cheque</span></span></div>
    </div></footer>`;
  }

  // ---------- routing ----------
  function route() { const h = location.hash.replace(/^#\/?/, ""); const [path, qs] = h.split("?"); return { path: path || "", parts: (path || "").split("/"), params: new URLSearchParams(qs || "") }; }
  function go() {
    const r = route(); window.scrollTo(0, 0);
    const open = ["login", "register", "forgot"];
    const u = S.currentUser("customer");
    // The website starts at sign-in: every other page needs a customer account.
    if (!u && !open.includes(r.parts[0])) { if (r.path) sessionStorage.setItem("yao-after-login", location.hash); location.replace("#/login"); return; }
    if (u && open.includes(r.parts[0])) { location.replace("#/"); return; }
    renderHeader();
    document.body.classList.toggle("signed-out", !u);
    const page = { "": home, shop, product, cart: cartPage, checkout, order: orderPage, login: () => authPage("login"), register: () => authPage("register"), forgot: forgotPage, account, contact }[r.parts[0]] || home;
    page(r);
  }

  // ---------- pages ----------
  function home() {
    const db = S.load();
    const pick = (re) => db.products.find((p) => re.test(p.name) && p.w);
    const best = [/^Hennessy VS$/i, /Moet Nectar Rose/i, /Belaire Rare Rose/i, /JW Aged 18/i, /Jameson black barrel/i, /Glenfiddich 15/i, /Martel vsop/i, /Don Julio Anejo/i].map(pick).filter(Boolean);
    const everyday = [/MALTA GUINNESS \(GH\)/i, /Coke\/fante\/sprite Pet/i, /^Verna Water$/i, /CERES Ltr 100/i].map(pick).filter(Boolean);
    const counts = Object.fromEntries(window.YAO_CATEGORIES.map((c) => [c, db.products.filter((p) => p.cat === c).length]));
    app.innerHTML = `
      <section class="hero"><div class="container">
        <div><span class="pill">Main distributor · Retail · Wholesale · Bulk</span>
          <h1 style="margin-top:20px">Every drink your business needs, straight from our warehouse.</h1>
          <p>Shop 500+ alcoholic and non-alcoholic beverages at wholesale and retail carton prices. Pick up at Tantra Hills or get delivery by our own trucks.</p>
          <div class="row wrap" style="margin-top:24px"><a class="btn accent" href="#/shop">Shop now ${icon("arrow", 16)}</a><a class="btn outline" href="${WA}" target="_blank" rel="noopener">${icon("message", 16)} Order on WhatsApp</a></div>
          <div class="stats"><div><b>${db.products.length}</b><span>product lines</span></div><div><b>${db.vehicles.length}</b><span>delivery vehicles</span></div><div><b>4</b><span>ways to pay</span></div></div>
        </div>
        <div class="hero-img"><img src="assets/photos/photo_17.jpg" alt="Johnnie Walker range"><div class="tip"><span class="ib" style="background:var(--lime-50);border-radius:10px;padding:10px;color:var(--navy)">${icon("tag", 22)}</span><div><b>Wholesale price applied automatically</b><div class="small muted">when you order ${db.settings.wholesaleMinCartons} or more cartons of a product</div></div></div></div>
      </div></section>
      <section class="benefits"><div class="container">
        ${[["tag", "Wholesale & retail prices", "Shown per carton on every product"], ["truck", "Pickup or delivery", "Collect at Tantra Hills or use our trucks"], ["hourglass", "Pre-order when out of stock", "We deliver as soon as we restock"], ["wallet", "Pay your way", "Cash, MoMo, bank transfer or cheque"]].map(([i, a, b]) => `<div class="benefit"><span class="ib">${icon(i, 22)}</span><div><b>${a}</b><div class="small muted">${b}</div></div></div>`).join("")}
      </div></section>
      <section class="section container"><div class="sec-head"><div><h2>This week’s offers</h2><span class="muted">Hand-picked from the current price list</span></div><a href="#/shop?offers=1"><b>See all offers</b> ${icon("arrow", 16)}</a></div>
        <div class="offers">
          <a class="offer" href="#/shop?q=belaire" style="background-image:url(assets/photos/photo_1.jpg)"><div><span class="pill">Festive season</span><h3>Luc Belaire Rosé collection</h3><span>From GH₵ 2,280 per carton (wholesale)</span></div></a>
          <a class="offer" href="#/shop?q=hennessy" style="background-image:url(assets/photos/photo_42.jpg)"><div><span class="pill">Cognac by the carton</span><h3>Hennessy VS · 12 × 1 L</h3><span>GH₵ 7,200 wholesale · GH₵ 7,560 retail</span></div></a>
          <a class="offer" href="#/shop?q=four cousins" style="background-image:url(assets/photos/photo_51.jpg)"><div><span class="pill">South African wines</span><h3>Four Cousins · 6 × 75 cl</h3><span>GH₵ 1,100 wholesale · GH₵ 1,140 retail</span></div></a>
        </div></section>
      <section class="section container"><div class="sec-head"><div><h2>Shop by category</h2><span class="muted">${db.products.length} product lines across ${window.YAO_CATEGORIES.length} categories</span></div><a href="#/shop"><b>Browse all</b> ${icon("arrow", 16)}</a></div>
        <div class="cats">${window.YAO_CATEGORIES.map((c) => `<a class="cat" href="#/shop?cat=${encodeURIComponent(c)}"><span class="ib">${icon(window.CAT_ICONS[c] || "package", 24)}</span><div><b>${esc(c)}</b><div class="small muted">${counts[c]} products</div></div></a>`).join("")}</div></section>
      <section class="section container"><div class="sec-head"><div><h2>Best sellers</h2><span class="muted">Prices per carton · wholesale from ${db.settings.wholesaleMinCartons} cartons per product</span></div><a href="#/shop"><b>View catalogue</b> ${icon("arrow", 16)}</a></div>
        <div class="products">${best.map(card).join("")}</div></section>
      <section class="section container"><div class="sec-head"><div><h2>Everyday drinks by the carton</h2><span class="muted">Soft drinks, water, juices and malt for shops and events</span></div><a href="#/shop?cat=Soft%20Drinks"><b>Shop non-alcoholic</b> ${icon("arrow", 16)}</a></div>
        <div class="products">${everyday.map(card).join("")}</div></section>
      <section class="section container"><div class="sec-head"><div><h2>How ordering works</h2><span class="muted">From browsing to your doorstep in four steps</span></div></div>
        <div class="how">${[["Choose your drinks", "Add any mix of products. Several different drinks in one order make it a bulk order."], ["See the right price", `Retail price for 1–${db.settings.wholesaleMinCartons - 1} cartons, wholesale from ${db.settings.wholesaleMinCartons}, worked out for you.`], ["Pickup or delivery", "Collect at our Tantra Hills warehouse, or we deliver with our own vehicles."], ["Pay your way", "Cash, MoMo or bank transfer. Cheque orders are confirmed once the cheque clears."]].map(([a, b], i) => `<div class="card"><div class="step">${i + 1}</div><h3>${a}</h3><p class="muted small">${b}</p></div>`).join("")}</div>
        <div class="banner"><div><h2>Ordering for a shop, bar or event?</h2><div>Wholesale prices apply automatically. Prefer to talk? Call or WhatsApp 0244 099 138.</div></div><div class="row wrap"><a class="btn" href="#/shop">Start an order</a><a class="btn outline" href="${WA}" target="_blank" rel="noopener">Chat on WhatsApp</a></div></div>
      </section>`;
  }

  function shop(r) {
    const db = S.load();
    const cat = r.params.get("cat") || "", q = (r.params.get("q") || "").toLowerCase(), stock = r.params.get("stock") || "", offers = r.params.get("offers"), sort = r.params.get("sort") || "";
    let list = db.products.filter((p) => (!cat || p.cat === cat) && (!q || (p.name + " " + p.cat + " " + p.sub).toLowerCase().includes(q)));
    if (offers) list = list.filter((p) => /belaire|hennessy|four cousins|moet|jameson|malta/i.test(p.name) && p.w);
    if (stock === "in") list = list.filter((p) => p.stock > 0); if (stock === "out") list = list.filter((p) => p.stock === 0);
    if (sort === "low") list.sort((a, b) => (a.w ?? 1e9) - (b.w ?? 1e9)); else if (sort === "high") list.sort((a, b) => (b.w ?? -1) - (a.w ?? -1)); else list.sort((a, b) => (b.photo ? 1 : 0) - (a.photo ? 1 : 0));
    const qs = (k, v) => { const p = new URLSearchParams(r.params); if (v) p.set(k, v); else p.delete(k); return "#/shop?" + p.toString(); };
    const shown = list.slice(0, Number(r.params.get("n") || 24));
    app.innerHTML = `
      <div class="page-head"><div class="container"><div class="crumbs"><a href="#/">Home</a> › <a href="#/shop">Shop</a>${cat ? " › <b>" + esc(cat) + "</b>" : ""}</div>
        <div class="row wrap" style="margin-top:8px;align-items:baseline"><h1 style="font-size:32px;margin:0">${offers ? "Offers" : q ? `Results for “${esc(r.params.get("q"))}”` : esc(cat || "All products")}</h1><span class="muted">${list.length} products · prices per carton in GH₵</span></div></div></div>
      <div class="container shop-layout">
        <aside class="filters" id="filters">
          <h4 style="margin-top:0">Category</h4>
          <a class="f ${!cat ? "on" : ""}" href="${qs("cat", "")}">All products <span>${db.products.length}</span></a>
          ${window.YAO_CATEGORIES.map((c) => `<a class="f ${c === cat ? "on" : ""}" href="${qs("cat", c)}">${esc(c)} <span>${db.products.filter((p) => p.cat === c).length}</span></a>`).join("")}
          <h4>Availability</h4>
          <div class="chips"><a class="chip ${!stock ? "on" : ""}" href="${qs("stock", "")}">All</a><a class="chip ${stock === "in" ? "on" : ""}" href="${qs("stock", "in")}">In stock</a><a class="chip ${stock === "out" ? "on" : ""}" href="${qs("stock", "out")}">Pre-order</a></div>
          <h4>How prices work</h4>
          <div class="note">Retail price for 1–${db.settings.wholesaleMinCartons - 1} cartons of a product. Wholesale price from ${db.settings.wholesaleMinCartons} cartons. Applied automatically in your cart.</div>
        </aside>
        <div>
          <div class="toolbar"><span class="muted small">Showing ${shown.length} of ${list.length}</span>
            <div class="row"><button class="btn outline sm" id="toggle-filters" style="display:none">${icon("filter", 14)} Filters</button>
            <select class="input" id="sort" style="width:auto;padding:8px 12px"><option value="">Sort: Featured</option><option value="low" ${sort === "low" ? "selected" : ""}>Price: low to high</option><option value="high" ${sort === "high" ? "selected" : ""}>Price: high to low</option></select></div></div>
          ${list.length ? `<div class="products">${shown.map(card).join("")}</div>` : `<div class="card pad">No products match. <a href="#/shop">Clear filters</a></div>`}
          ${shown.length < list.length ? `<div style="text-align:center;margin-top:28px"><a class="btn outline" href="${qs("n", String(shown.length + 24))}">Show more products</a></div>` : ""}
        </div></div>`;
    $("#sort").onchange = (e) => { location.hash = qs("sort", e.target.value); };
    const tf = $("#toggle-filters"); if (matchMedia("(max-width:760px)").matches) { tf.style.display = ""; tf.onclick = () => $("#filters").classList.toggle("open"); }
  }

  function product(r) {
    const p = S.product(r.parts[1]); if (!p) return home();
    const db = S.load(); const min = db.settings.wholesaleMinCartons;
    let qty = p.stock === 0 ? 1 : min;
    const related = db.products.filter((x) => x.cat === p.cat && x.id !== p.id && x.photo && x.w).slice(0, 4);
    app.innerHTML = `<div class="container"><div class="crumbs" style="padding-top:22px"><a href="#/">Home</a> › <a href="#/shop?cat=${encodeURIComponent(p.cat)}">${esc(p.cat)}</a> › <b>${esc(p.name)}</b></div>
      <div class="pdp"><div class="main-img">${photo(p)}</div>
      <div class="stack">
        <div class="row wrap"><span class="small muted" style="font-weight:600;letter-spacing:.04em">${esc(p.cat.toUpperCase())}${p.sub ? " · " + esc(p.sub.toUpperCase()) : ""}</span>${p.stock === 0 ? '<span class="badge danger">Out of stock</span>' : `<span class="badge ${p.stock <= p.threshold ? "warning" : "success"}">${p.stock <= p.threshold ? "Low stock" : "In stock"} · ${p.stock} cartons</span>`}</div>
        <h1 style="font-size:36px">${esc(p.name)}</h1>
        <div class="muted">Carton: ${esc(p.pack || "see label")}${p.bottle ? ` · bottle price noted: GH₵ ${esc(p.bottle)}` : ""}</div>
        ${hasPrice(p) ? `<div class="tiers"><div class="tier" id="t-r"><div class="small"><b style="font-size:14px;font-family:var(--body);display:inline">Retail price</b></div><div class="small muted">1 – ${min - 1} cartons</div><b>${fmt(p.r)}</b><span class="small muted">per carton</span></div>
          <div class="tier" id="t-w"><div class="small"><b style="font-size:14px;font-family:var(--body);display:inline">Wholesale price</b></div><div class="small muted">${min} cartons or more</div><b>${fmt(p.w)}</b><span class="small muted">per carton</span></div></div>` : '<div class="note warn">This product has no carton price on the current list. Ask us on WhatsApp for today’s price.</div>'}
        ${p.check ? `<div class="note warn small">Price under review: ${esc(p.check)}</div>` : ""}
        ${hasPrice(p) ? `<div class="row wrap" style="gap:24px;align-items:flex-end"><div class="field"><label>Quantity (cartons)</label><div class="qty"><button id="minus">−</button><input id="qty" inputmode="numeric" value="${qty}"><button id="plus">+</button></div></div>
          <div><div class="small muted">Subtotal</div><div id="subtotal" style="font-family:var(--head);font-size:26px;font-weight:700"></div><div id="saving" class="small" style="color:var(--success);font-weight:600"></div></div></div>
          <div id="stock-msg"></div><div class="row wrap" id="actions"></div>` : `<a class="btn" href="${WA}" target="_blank" rel="noopener">${icon("message", 16)} Ask for price on WhatsApp</a>`}
        <div class="services">
          <div><span class="ib">${icon("store", 20)}</span><div><b>Pickup at the warehouse</b><div class="small muted">Tantra Hills, Accra · open 8:00 am – 6:30 pm</div></div></div>
          <div><span class="ib">${icon("truck", 20)}</span><div><b>Delivery by company vehicle</b><div class="small muted">Vehicle, time and drop-off location are recorded for every delivery</div></div></div>
          <div><span class="ib">${icon("wallet", 20)}</span><div><b>Pay your way</b><div class="small muted">Cash, MoMo, bank transfer or bank cheque (confirmed once cleared)</div></div></div>
        </div>
      </div></div>
      ${related.length ? `<h2>You may also like</h2><div class="products" style="margin-bottom:56px">${related.map(card).join("")}</div>` : ""}</div>`;
    if (!hasPrice(p)) return;
    const update = () => {
      qty = Math.max(1, parseInt($("#qty").value, 10) || 1); $("#qty").value = qty;
      const u = S.unitPrice(p, qty);
      $("#t-r").classList.toggle("on", u.tier === "Retail"); $("#t-w").classList.toggle("on", u.tier === "Wholesale");
      $("#subtotal").textContent = fmt(u.price * qty);
      $("#saving").textContent = u.tier === "Wholesale" && p.r > p.w ? `Wholesale applied · you save ${fmt((p.r - p.w) * qty)}` : p.w < p.r ? `Order ${min}+ cartons to get the wholesale price` : "";
      const short = qty > p.stock;
      $("#stock-msg").innerHTML = p.stock === 0 ? `<div class="note warn">${icon("hourglass", 16)} Out of stock. Pre-order now and we will turn it into an order as soon as we restock.</div>` : short ? `<div class="note warn">Only ${p.stock} cartons in stock. You can order up to ${p.stock}, or pre-order the full amount.</div>` : "";
      $("#actions").innerHTML = p.stock === 0 || short ? `<button class="btn" id="preorder">${icon("hourglass", 16)} Pre-order ${qty} cartons</button>${short && p.stock > 0 ? `<button class="btn outline" id="addmax">Add ${p.stock} to cart</button>` : ""}` : `<button class="btn" id="add">${icon("cart", 16)} Add to cart</button><button class="btn accent" id="buy">Buy now</button>`;
      const a = $("#add"); if (a) a.onclick = () => { cart.add(p.id, qty); toast(`${qty} × ${p.name} added to cart`); };
      const b = $("#buy"); if (b) b.onclick = () => { cart.add(p.id, qty); location.hash = "#/checkout"; };
      const m = $("#addmax"); if (m) m.onclick = () => { cart.add(p.id, p.stock); toast(`${p.stock} × ${p.name} added to cart`); };
      const po = $("#preorder"); if (po) po.onclick = () => {
        const u2 = S.currentUser("customer"); if (!u2) { sessionStorage.setItem("yao-after-login", location.hash); toast("Please sign in to pre-order"); location.hash = "#/login"; return; }
        const { po: rec } = S.createPreOrder({ customer: u2, productId: p.id, qty }); toast(`Pre-order ${rec.id} saved`); location.hash = "#/account";
      };
    };
    $("#qty").oninput = update; $("#minus").onclick = () => { $("#qty").value = qty - 1; update(); }; $("#plus").onclick = () => { $("#qty").value = qty + 1; update(); };
    update();
  }

  function summaryBox(lines, extra = "") {
    const total = lines.reduce((s, l) => s + l.subtotal, 0);
    const type = S.orderType(lines);
    return `<div class="card pad summary"><h3>Order summary</h3>
      <div class="sum-row"><span>Order type</span><span class="badge info">${type}</span></div>
      <div class="sum-row"><span>Items</span><span>${lines.reduce((s, l) => s + l.qty, 0)} cartons · ${lines.length} products</span></div>
      ${lines.map((l) => `<div class="sum-row small"><span>${l.qty} × ${esc(l.name)} <span class="muted">(${l.tier})</span></span><span>${fmt(l.subtotal)}</span></div>`).join("")}
      <div class="sum-row total"><span>Total</span><span>${fmt(total)}</span></div>
      <div class="small muted">Prices per carton. Delivery charges, if any, are confirmed by our team.</div>${extra}</div>`;
  }

  function cartPage() {
    const lines = cart.lines(); const db = S.load();
    if (!lines.length) { app.innerHTML = `<div class="container" style="padding:64px 0;text-align:center"><h1>Your cart is empty</h1><p class="muted">Browse our catalogue to add drinks by the carton.</p><a class="btn" href="#/shop">Start shopping</a></div>`; return; }
    app.innerHTML = `<div class="container cart-layout"><div><h1>Your cart</h1><p class="muted">Retail price for 1–${db.settings.wholesaleMinCartons - 1} cartons of a product, wholesale from ${db.settings.wholesaleMinCartons}. Change a quantity to see the price update.</p>
      ${lines.map((l) => `<div class="cart-line"><div class="thumb">${photo(l.p)}</div>
        <div><a href="#/product/${l.p.id}"><b>${esc(l.name)}</b></a><div class="small muted">${esc(l.pack || "")} · ${fmt(l.unit)} per carton</div><span class="badge ${l.tier === "Wholesale" ? "info" : "neutral"}" style="margin-top:6px">${l.tier} price</span>${l.qty > l.p.stock ? `<div class="small" style="color:var(--danger)">Only ${l.p.stock} in stock</div>` : ""}</div>
        <div class="qty"><button data-q="${l.p.id}" data-d="-1">−</button><input value="${l.qty}" data-qi="${l.p.id}"><button data-q="${l.p.id}" data-d="1">+</button></div>
        <div class="num"><b>${fmt(l.subtotal)}</b><div><button class="btn ghost sm" data-rm="${l.p.id}">Remove</button></div></div></div>`).join("")}
      <div class="row" style="margin-top:16px"><a class="btn outline" href="#/shop">Continue shopping</a></div></div>
      <div>${summaryBox(lines, `<a class="btn block" style="margin-top:16px" href="#/checkout">Proceed to checkout</a>`)}</div></div>`;
    app.querySelectorAll("[data-q]").forEach((b) => (b.onclick = () => { const l = cart.get().find((x) => x.productId === b.dataset.q); cart.qty(b.dataset.q, l.qty + Number(b.dataset.d)); cartPage(); }));
    app.querySelectorAll("[data-qi]").forEach((i) => (i.onchange = () => { cart.qty(i.dataset.qi, Math.max(0, parseInt(i.value, 10) || 0)); cartPage(); }));
    app.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = () => { cart.qty(b.dataset.rm, 0); cartPage(); }));
  }

  function checkout() {
    const u = S.currentUser("customer");
    if (!u) { sessionStorage.setItem("yao-after-login", "#/checkout"); location.hash = "#/login"; return; }
    const lines = cart.lines(); if (!lines.length) { location.hash = "#/cart"; return; }
    let fulfil = "Pickup", method = "MoMo";
    const draw = () => {
      app.innerHTML = `<div class="container cart-layout"><div class="stack"><h1>Checkout</h1>
        <div class="card pad stack"><h3>1. Pickup or delivery</h3>
          <label class="choice ${fulfil === "Pickup" ? "on" : ""}"><input type="radio" name="f" value="Pickup" ${fulfil === "Pickup" ? "checked" : ""}><span>${icon("store", 20)}</span><span><strong>Pickup at the warehouse</strong><span class="small muted">Tantra Hills, Accra · 8:00 am – 6:30 pm. We call you when it is ready.</span></span></label>
          <label class="choice ${fulfil === "Delivery" ? "on" : ""}"><input type="radio" name="f" value="Delivery" ${fulfil === "Delivery" ? "checked" : ""}><span>${icon("truck", 20)}</span><span><strong>Delivery by company vehicle</strong><span class="small muted">We record the vehicle, delivery time and location for every delivery.</span></span></label>
          <div class="field ${fulfil === "Delivery" ? "" : "hidden"}"><label>Delivery address / landmark</label><textarea class="input" id="addr" rows="2" placeholder="e.g. Madina Zongo Junction, opposite the filling station">${esc(u.address || "")}</textarea></div>
        </div>
        <div class="card pad stack"><h3>2. Payment method</h3>
          ${[["MoMo", "Mobile money", "Pay to our MoMo number; staff confirm receipt."], ["Bank transfer", "Bank transfer", "Transfer to our account; staff confirm receipt."], ["Cash", "Cash", "Pay on " + (fulfil === "Delivery" ? "delivery" : "pickup") + "."], ["Bank cheque", "Bank cheque", "Your order is held as Pending until the cheque has cleared into our account."]].map(([v, t, d]) => `<label class="choice ${method === v ? "on" : ""}"><input type="radio" name="m" value="${v}" ${method === v ? "checked" : ""}><span><strong>${t}</strong><span class="small muted">${d}</span></span></label>`).join("")}
        </div>
        <div class="card pad"><h3>3. Your details</h3><div class="small">${esc(u.name)}${u.business ? " · " + esc(u.business) : ""} · ${esc(u.phone || "")} · ${esc(u.email)}</div></div>
        <div id="err"></div></div>
        <div>${summaryBox(lines, `<button class="btn block" id="place" style="margin-top:16px">Place order</button>`)}</div></div>`;
      app.querySelectorAll('[name="f"]').forEach((i) => (i.onchange = () => { fulfil = i.value; draw(); }));
      app.querySelectorAll('[name="m"]').forEach((i) => (i.onchange = () => { method = i.value; draw(); }));
      $("#place").onclick = () => {
        try {
          const address = fulfil === "Delivery" ? $("#addr").value.trim() : null;
          if (fulfil === "Delivery" && !address) throw new Error("Please enter a delivery address.");
          const o = S.placeOrder({ customer: u, source: "Online", items: lines.map((l) => ({ productId: l.productId, qty: l.qty })), fulfilment: fulfil, address, method });
          cart.clear(); location.hash = "#/order/" + o.id + "?new=1";
        } catch (e) { $("#err").innerHTML = `<div class="form-error">${esc(e.message)}</div>`; }
      };
    };
    draw();
  }

  const STEPS = ["Received", "Awaiting payment", "Being prepared", "Ready for pickup", "Out for delivery", "Delivered", "Collected"];
  function orderPage(r) {
    const db = S.load(); const o = db.orders.find((x) => x.id === r.parts[1]); const u = S.currentUser("customer");
    if (!o || !u || o.customerId !== u.id) { app.innerHTML = `<div class="container" style="padding:64px 0"><h1>Order not found</h1><a href="#/account">Back to my orders</a></div>`; return; }
    const flow = o.fulfilment === "Delivery" ? ["Received", "Being prepared", "Out for delivery", "Delivered"] : ["Received", "Being prepared", "Ready for pickup", "Collected"];
    const cur = Math.max(0, flow.indexOf(o.status));
    const v = o.delivery && db.vehicles.find((x) => x.id === o.delivery.vehicleId);
    app.innerHTML = `<div class="container cart-layout"><div class="stack">
      ${o.status === "Cancelled" ? `<div class="form-error">This order was cancelled.</div>` : r.params.get("new") ? `<div class="form-ok">${icon("check", 16)} Thank you. Your order has been placed.</div>` : ""}
      <h1>Order ${esc(o.id)}</h1><div class="muted">Placed ${S.dt(o.created)} · ${esc(o.fulfilment)}${o.address ? " to " + esc(o.address) : " at Tantra Hills warehouse"}</div>
      <div class="card pad"><h3>Payment</h3><div class="row wrap"><b>${esc(o.payment.method)}</b><span class="badge ${/Cleared|Paid/.test(o.payment.status) ? "success" : "warning"}">${esc(o.payment.status)}</span></div>
        ${o.payment.method === "Bank cheque" && o.payment.status !== "Cleared" ? '<p class="small muted">We will start preparing your order once the cheque has cleared into our account.</p>' : ""}</div>
      <div class="card pad"><h3>Order progress</h3><div class="timeline">${flow.map((s, i) => `<div class="tl ${i < cur || o.status === flow[flow.length - 1] ? "done" : i === cur ? "now" : ""}"><span class="dot">${i < cur || o.status === flow[flow.length - 1] ? "✓" : i + 1}</span><div><b>${s}</b>${s === "Out for delivery" && v ? `<div class="small muted">Vehicle ${esc(v.reg)} (${esc(v.desc)})</div>` : ""}${s === "Delivered" && o.delivery && o.delivery.deliveredAt ? `<div class="small muted">${S.dt(o.delivery.deliveredAt)} · ${esc(o.delivery.location)}</div>` : ""}</div></div>`).join("")}</div>
        ${o.status === "Awaiting payment" ? '<span class="badge warning">Awaiting payment confirmation</span>' : ""}</div>
      <div class="row wrap"><a class="btn" href="#/account">My orders</a><a class="btn outline" href="#/shop">Keep shopping</a>${/Received|Awaiting payment/.test(o.status) ? '<button class="btn ghost" id="cancel-order">Cancel this order</button>' : ""}</div></div>
      <div>${summaryBox(o.lines)}</div></div>`;
    const c = $("#cancel-order");
    if (c) c.onclick = () => { if (!confirm("Cancel order " + o.id + "? The drinks go back into stock.")) return; try { S.cancelOrder(o.id, u.id); toast("Order " + o.id + " cancelled."); go(); } catch (err) { toast(err.message); } };
  }

  function authPage(mode) {
    const after = sessionStorage.getItem("yao-after-login") || "#/";
    app.innerHTML = `<div class="auth-wrap"><div class="auth-side"><span class="pill" style="align-self:flex-start">Customer account</span><h1 style="font-size:38px">Order drinks by the carton, any time.</h1>
      <div>${["Track every order from placement to delivery", "See wholesale and retail prices side by side", "Pre-order out-of-stock drinks and get notified", "Re-order quickly for your shop, bar or event"].map((t) => `<div class="row" style="margin:10px 0">${icon("check", 18)} ${t}</div>`).join("")}</div></div>
      <div class="auth-form"><h1>${mode === "login" ? "Sign in" : "Create your account"}</h1>
        <p class="muted" style="margin:0">${mode === "login" ? 'New customer? <a href="#/register">Create an account</a>' : 'Already have an account? <a href="#/login">Sign in</a>'}</p>
        <form id="auth" class="stack">
          ${mode === "register" ? `<div class="field"><label>Full name</label><input class="input" name="name" required autocomplete="name"></div>
          <div class="field"><label>Business name (optional)</label><input class="input" name="business" placeholder="e.g. Kofi's Cold Store"></div>
          <div class="field"><label>Phone / WhatsApp</label><input class="input" name="phone" required inputmode="tel" placeholder="024 000 0000"></div>
          <div class="field"><label>Delivery address (optional)</label><input class="input" name="address"></div>` : ""}
          <div class="field"><label>Email</label><input class="input" name="email" type="email" required autocomplete="email"></div>
          <div class="field"><label>Password</label><input class="input" name="password" type="password" required minlength="${mode === "register" ? 8 : 1}" autocomplete="${mode === "login" ? "current-password" : "new-password"}"></div>
          ${mode === "login" ? '<div class="forgot-link"><a class="small" href="#/forgot">Forgot password?</a></div>' : ""}
          <div id="err"></div>
          <button class="btn block">${mode === "login" ? "Sign in" : "Create account"}</button>
        </form>
        ${mode === "login" ? '<div class="demo-box"><b>Demo customer:</b> kofi@example.com / demo1234 <button class="btn ghost sm" id="fill">Fill in</button></div>' : '<p class="small muted">By creating an account you agree that we store your contact details to process your orders.</p>'}
      </div></div>`;
    const f = $("#auth");
    const fill = $("#fill"); if (fill) fill.onclick = () => { f.email.value = "kofi@example.com"; f.password.value = "demo1234"; };
    f.onsubmit = async (e) => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(f));
      try {
        if (mode === "register") await S.register(Object.assign(d, { type: "customer" }));
        await S.login("customer", d.email, d.password);
        sessionStorage.removeItem("yao-after-login"); location.hash = after;
      } catch (err) { $("#err").innerHTML = `<div class="form-error">${esc(err.message)}</div>`; }
    };
  }

  function forgotPage() {
    let step = 1, email = "", sent = null;
    const draw = () => {
      app.innerHTML = `<div class="auth-wrap"><div class="auth-side"><span class="pill" style="align-self:flex-start">Account help</span><h1 style="font-size:38px">Reset your password</h1><p>We send a 6-digit code to the phone number on your account. Enter it here with a new password.</p></div>
        <div class="auth-form"><h1>${step === 1 ? "Forgot password" : "Enter your code"}</h1>
          <p class="muted" style="margin:0">Remembered it? <a href="#/login">Back to sign in</a></p>
          ${step === 1 ? `<form id="fp" class="stack"><div class="field"><label>Email on your account</label><input class="input" name="email" type="email" required value="${esc(email)}"></div><div id="err"></div><button class="btn block">Send reset code</button></form>`
          : `<div class="demo-box"><b>Prototype:</b> in the live system this code goes by SMS to ${esc(sent.phone || "your phone")}. Your code is <b id="code">${sent.code}</b></div>
            <form id="fp" class="stack"><div class="field"><label>6-digit code</label><input class="input" name="code" inputmode="numeric" required maxlength="6"></div>
            <div class="field"><label>New password (8+ characters)</label><input class="input" name="password" type="password" minlength="8" required autocomplete="new-password"></div>
            <div id="err"></div><button class="btn block">Set new password</button></form>`}
        </div></div>`;
      $("#fp").onsubmit = async (e) => {
        e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
        try {
          if (step === 1) { email = d.email; sent = S.requestReset("customer", email); step = 2; draw(); }
          else { await S.resetPassword("customer", email, d.code, d.password); toast("Password changed. Sign in with your new password."); location.hash = "#/login"; }
        } catch (err) { $("#err").innerHTML = `<div class="form-error">${esc(err.message)}</div>`; }
      };
    };
    draw();
  }

  function account() {
    const u = S.currentUser("customer");
    if (!u) { sessionStorage.setItem("yao-after-login", "#/account"); location.hash = "#/login"; return; }
    const db = S.load();
    const orders = db.orders.filter((o) => o.customerId === u.id);
    const pre = db.preorders.filter((p) => p.customerId === u.id);
    const notes = db.notifications.filter((n) => n.customerId === u.id).slice(0, 5);
    const tone = (s) => (/Delivered|Collected|Fulfilled/.test(s) ? "success" : /Cancelled/.test(s) ? "danger" : /Awaiting|Pending/.test(s) ? "warning" : "info");
    app.innerHTML = `<div class="page-head"><div class="container row wrap"><div><h1 style="margin:0">Hello, ${esc(u.name.split(" ")[0])}</h1><div class="muted">${esc(u.business || "")} ${esc(u.email)}</div></div><span class="spacer"></span><button class="btn outline sm" id="logout">${icon("logout", 16)} Sign out</button></div></div>
      <div class="container" style="padding:28px 0 64px;display:grid;gap:24px">
        ${notes.length ? `<div class="card pad"><h3>${icon("bell", 18)} Updates</h3>${notes.map((n) => `<div class="small" style="padding:6px 0;border-bottom:1px solid var(--line)">${esc(n.text)} <span class="muted">· ${S.dt(n.at)}</span></div>`).join("")}</div>` : ""}
        <div><h2>My orders</h2>${orders.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Order</th><th>Date</th><th>Items</th><th>Fulfilment</th><th>Payment</th><th>Status</th><th class="num">Total</th></tr></thead><tbody>
          ${orders.map((o) => `<tr><td><a href="#/order/${o.id}"><b>${o.id}</b></a></td><td>${S.dt(o.created)}</td><td>${o.lines.map((l) => l.qty + " × " + esc(l.name)).join("<br>")}</td><td>${esc(o.fulfilment)}</td><td>${esc(o.payment.method)}<br><span class="badge ${/Cleared|Paid/.test(o.payment.status) ? "success" : "warning"}">${esc(o.payment.status)}</span></td><td><span class="badge ${tone(o.status)}">${esc(o.status)}</span></td><td class="num">${fmt(o.total)}</td></tr>`).join("")}
          </tbody></table></div>` : '<div class="card pad">No orders yet. <a href="#/shop">Start shopping</a></div>'}</div>
        <div><h2>My pre-orders</h2>${pre.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Pre-order</th><th>Product</th><th>Cartons</th><th>Requested</th><th>Status</th></tr></thead><tbody>
          ${pre.map((x) => { const p = S.product(x.productId); return `<tr><td><b>${x.id}</b></td><td>${esc(p ? p.name : "")}</td><td>${x.qty}</td><td>${S.dt(x.created)}</td><td><span class="badge ${tone(x.status)}">${x.status}${x.orderId ? " → " + x.orderId : ""}</span>${x.status === "Pending" ? ` <button class="btn ghost sm" data-cancel-po="${x.id}">Cancel</button>` : ""}</td></tr>`; }).join("")}
          </tbody></table></div>` : '<div class="card pad muted">No pre-orders. When a product is out of stock you can pre-order it from its page.</div>'}</div>
        <div class="acct-grid">
          <form class="card pad stack" id="profile"><h3>${icon("user", 18)} My details</h3>
            <div class="field"><label>Full name</label><input class="input" name="name" required value="${esc(u.name)}"></div>
            <div class="field"><label>Business name</label><input class="input" name="business" value="${esc(u.business || "")}"></div>
            <div class="field"><label>Phone / WhatsApp</label><input class="input" name="phone" value="${esc(u.phone || "")}"></div>
            <div class="field"><label>Default delivery address</label><input class="input" name="address" value="${esc(u.address || "")}"></div>
            <div id="perr"></div><button class="btn">Save details</button></form>
          <form class="card pad stack" id="pw"><h3>${icon("lock", 18)} Change password</h3>
            <div class="field"><label>Current password</label><input class="input" name="current" type="password" required autocomplete="current-password"></div>
            <div class="field"><label>New password (8+ characters)</label><input class="input" name="next" type="password" minlength="8" required autocomplete="new-password"></div>
            <div id="pwerr"></div><button class="btn outline">Change password</button></form>
        </div>
      </div>`;
    $("#logout").onclick = () => { S.logout("customer"); cart.clear(); location.hash = "#/login"; };
    $("#profile").onsubmit = (e) => { e.preventDefault(); try { S.updateProfile(u.id, Object.fromEntries(new FormData(e.target))); toast("Your details have been saved."); go(); } catch (err) { $("#perr").innerHTML = `<div class="form-error">${esc(err.message)}</div>`; } };
    $("#pw").onsubmit = async (e) => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); try { await S.changePassword(u.id, d.current, d.next); e.target.reset(); toast("Password changed."); } catch (err) { $("#pwerr").innerHTML = `<div class="form-error">${esc(err.message)}</div>`; } };
    app.querySelectorAll("[data-cancel-po]").forEach((b) => (b.onclick = () => { if (!confirm("Cancel pre-order " + b.dataset.cancelPo + "?")) return; try { S.cancelPreOrder(b.dataset.cancelPo, u.id); toast("Pre-order cancelled."); go(); } catch (err) { toast(err.message); } }));
  }

  function contact() {
    app.innerHTML = `<div class="page-head"><div class="container"><h1 style="margin:0">Contact & help</h1><div class="muted">We are open 8:00 am – 6:30 pm</div></div></div>
      <div class="container" style="padding:32px 0 64px;display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:24px">
        <div class="card pad stack"><h3>Talk to us</h3>
          <a class="btn block" href="tel:0244099138">${icon("phone", 16)} Call 0244 099 138</a>
          <a class="btn accent block" href="${WA}" target="_blank" rel="noopener">${icon("message", 16)} WhatsApp 0244 099 138</a>
          <a class="btn outline block" href="#" onclick="return false">${icon("mail", 16)} Email (address to be confirmed)</a>
          <div class="small muted">${icon("pin", 14)} Main Warehouse, Tantra Hills, Accra</div></div>
        <div class="card pad"><h3>Pickup & delivery</h3><p class="small">Collect your order at our Tantra Hills warehouse, or choose delivery by one of our company vehicles. For every delivery we record the vehicle, the time and the drop-off location.</p></div>
        <div class="card pad"><h3>Payment methods</h3><p class="small">Cash, MoMo, bank transfer and bank cheque. Orders paid by cheque are confirmed once the cheque has cleared into our account.</p></div>
        <div class="card pad"><h3>Retail, wholesale & bulk</h3><p class="small">Retail price applies to 1–3 cartons of a product and wholesale price from 4 cartons. An order with several different drinks is a bulk order; each line gets its own price.</p></div>
      </div>`;
  }

  // ---------- global handlers ----------
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-add]"); if (!b) return;
    const p = S.product(b.dataset.add); cart.add(p.id, 1); toast(`1 carton of ${p.name} added · change quantity in cart`);
  });
  window.addEventListener("hashchange", go);
  window.addEventListener("yao-db", () => renderHeader());
  S.ready().then(() => { renderFooter(); go(); });
})();
