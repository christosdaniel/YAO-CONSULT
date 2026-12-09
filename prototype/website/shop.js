/* Yao Consult — customer website (responsive). Hash routes:
 * Customer website only. It never shows stock levels, pricing rules,
 * product totals or fleet details (those stay in the company web app).
 * #/  #/shop?cat=&q=&stock=  #/product/:id  #/cart  #/checkout  #/order/:id
 * #/login  #/register  #/account  #/contact
 */
(function () {
  "use strict";
  const B = window.YAO_BASE || "";
  const S = window.YaoStore, $ = (s, el = document) => el.querySelector(s), esc = S.esc, fmt = S.fmt;
  const app = $("#app");
  const CART_KEY = "yao-cart";
  const WA = "https://wa.me/233244099138";
  const EMAIL = "paulmensah@yahoo.com";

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
  // The website never shows stock levels, pricing rules or fleet details.
  const stockBadge = (p) => (p.stock === 0 ? '<span class="badge danger">Out of stock</span>' : '<span class="badge success">In stock</span>');
  const price = (p) => (p.r != null ? p.r : p.w);
  const initials = (n) => n.replace(/[^A-Za-z ]/g, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  // Products without a photo get a tidy category picture instead of a gap.
  const photo = (p) => { const u = S.photoUrl(p); return u ? `<img src="${u}" alt="${esc(p.name)}" loading="lazy">` : `<div class="noimg cat-art" data-cat="${esc(p.cat)}">${icon(window.CAT_ICONS[p.cat] || "package", 46)}<span class="initials">${esc(initials(p.name))}</span></div>`; };
  const C = window.YaoCatalogue;
  // Prices for the basket come from the server (quantity rule and offers).
  async function priced(lines) {
    if (!lines.length) return lines;
    try {
      const q = await C.quote(lines.map((l) => ({ productId: l.productId, qty: l.qty })));
      lines.forEach((l, i) => { l.unit = q[i].unit; l.subtotal = q[i].subtotal; l.available = q[i].available; });
    } catch (e) { lines.forEach((l) => { l.available = l.qty <= l.p.stock; }); }
    return lines;
  }
  const offerOf = (p) => S.activeOffer(p);
  const priceHtml = (p, big) => { const o = offerOf(p); const base = price(p); return o && base != null && o.price < base ? `<b class="${big ? "" : ""}">${fmt(o.price)}</b> <s class="muted">${fmt(base)}</s>` : `<b>${fmt(base)}</b>`; };
  const hasPrice = (p) => p.w != null || p.r != null;

  function card(p) {
    const oos = p.stock === 0;
    return `<article class="pcard">
      <a class="ph" href="#/product/${p.id}">${photo(p)}${stockBadge(p)}${offerOf(p) ? `<span class="badge offer-badge">${esc(offerOf(p).label || "Offer")}</span>` : ""}</a>
      <div class="body">
        <a class="name" href="#/product/${p.id}">${esc(p.name)}</a>
        <span class="small muted">${esc(p.pack || "Carton")}</span>
        ${hasPrice(p) ? `<div class="price">${priceHtml(p)} <span class="small muted">/ carton</span></div>` : '<div class="price small muted">Price on request</div>'}
        <span class="spacer"></span>
        ${!hasPrice(p) ? `<a class="btn outline block" href="${WA}" target="_blank" rel="noopener">${icon("message", 16)} Ask for price</a>` : oos ? `<a class="btn outline block" href="#/product/${p.id}">${icon("hourglass", 16)} Pre-order</a>` : `<button class="btn block" data-add="${p.id}">${icon("cart", 16)} Add</button>`}
      </div></article>`;
  }

  // ---------- header / footer ----------
  function renderHeader() {
    const u = S.currentUser("customer");
    if (!u) {
      // Signed out: only the sign-in pages are open, so show a slim header.
      $("#site-header").innerHTML = `<div class="util"><div class="container"><a href="tel:0244099138">${icon("phone", 14, "lime")} Call / WhatsApp 0244 099 138</a><span class="spacer"></span><span class="hide-sm">${icon("clock", 14, "lime")} Open 8:00 am – 6:30 pm</span></div></div>
        <header class="site-head"><div class="container main"><a class="logo" href="#/login"><img src="${B}assets/logo.png" alt="Yao Consult & Business Ventures"></a><span class="spacer"></span><a class="btn outline sm" href="#/login">Sign in</a><a class="btn sm" href="#/register">Create account</a></div></header>`;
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
        <a class="logo" href="#/"><img src="${B}assets/logo.png" alt="Yao Consult & Business Ventures"></a>
        <form class="search" id="search-form">${icon("search", 18)}<input id="q" name="q" placeholder="Search drinks, e.g. Hennessy, Malta, Verna…" value="${esc(route().params.get("q") || "")}"></form>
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
    $("#tabbar").innerHTML = [["#/", "home", "Home", r === ""], ["#/shop", "grid", "Shop", r === "shop" || r.startsWith("product")], ["#/cart", "cart", "Cart" + (count ? ` (${count})` : ""), r === "cart" || r === "checkout"], ["#/account", "list", "My orders", r === "account" || r.startsWith("order")], ["#/contact", "phone", "Help", r === "contact"]].map(([h, i, l, on]) => `<a href="${h}" class="${on ? "on" : ""}">${icon(i, 22)}${l}</a>`).join("");
  }
  function renderFooter() {
    $("#site-footer").innerHTML = `<footer class="site-foot"><div class="container">
      <div class="foot-cols">
        <div><span class="foot-logo"><img src="${B}assets/logo.png" alt="Yao Consult"></span><p>Main distributor of alcoholic and non-alcoholic beverages in Ghana, supplying shops, bars, events and homes from our warehouse at Tantra Hills, Accra.</p></div>
        <div><h4>Shop</h4><ul>${window.YAO_CATEGORIES.slice(0, 6).map((c) => `<li><a href="#/shop?cat=${encodeURIComponent(c)}">${esc(c)}</a></li>`).join("")}</ul></div>
        <div><h4>Customer care</h4><ul><li><a href="#/account">Track my order</a></li><li><a href="#/account">My pre-orders</a></li><li><a href="#/contact">Pickup & delivery</a></li><li><a href="#/contact">Payment methods</a></li></ul></div>
        <div><h4>Contact us</h4><ul><li>${icon("phone", 16)} 0244 099 138</li><li><a href="${WA}" target="_blank" rel="noopener">${icon("message", 16)} WhatsApp 0244 099 138</a></li><li><a href="mailto:${EMAIL}">${icon("mail", 16)} ${EMAIL}</a></li><li>${icon("pin", 16)} Tantra Hills, Accra</li><li>${icon("clock", 16)} 8:00 am – 6:30 pm</li></ul></div>
      </div>
      <div class="foot-bottom"><span>© 2026 Yao Consult & Business Ventures · Prices in Ghana cedis (GH₵), per carton</span>
      <span class="row wrap">We accept <span class="paychip">Cash</span><span class="paychip">MoMo</span><span class="paychip">Bank transfer</span><span class="paychip">Bank cheque</span></span></div>
    </div></footer>`;
  }

  // ---------- routing ----------
  function route() { const h = location.hash.replace(/^#\/?/, ""); const [path, qs] = h.split("?"); return { path: path || "", parts: (path || "").split("/"), params: new URLSearchParams(qs || "") }; }
  function go() {
    const r = route(); window.scrollTo(0, 0);
    const open = ["login", "register", "forgot", "reset"];
    const u = S.currentUser("customer");
    // The website starts at sign-in: every other page needs a customer account.
    if (!u && !open.includes(r.parts[0])) { if (r.path) sessionStorage.setItem("yao-after-login", location.hash); location.replace("#/login"); return; }
    if (u && open.includes(r.parts[0]) && r.parts[0] !== "reset") { location.replace("#/"); return; }
    renderHeader();
    document.body.classList.toggle("signed-out", !u);
    const page = { "": home, shop, product, cart: cartPage, checkout, order: orderPage, login: () => authPage("login"), register: () => authPage("register"), forgot: forgotPage, reset: resetPage, account, contact }[r.parts[0]] || home;
    page(r);
  }

  // ---------- pages ----------
  function home() {
    const db = S.load();
    const pick = (re) => db.products.find((p) => re.test(p.name) && hasPrice(p));
    const best = [/^Hennessy VS$/i, /Moet Nectar Rose/i, /Belaire Rare Rose/i, /JW Aged 18/i, /Jameson black barrel/i, /Glenfiddich 15/i, /Martel vsop/i, /Don Julio Anejo/i].map(pick).filter(Boolean);
    const everyday = [/MALTA GUINNESS \(GH\)/i, /Coke\/fante\/sprite Pet/i, /^Verna Water$/i, /CERES Ltr 100/i].map(pick).filter(Boolean);
    const onOffer = db.products.filter((p) => offerOf(p) && hasPrice(p)).sort((a, b) => (b.photo ? 1 : 0) - (a.photo ? 1 : 0));
    const u = S.currentUser("customer");
    app.innerHTML = `
      <section class="hero"><div class="container">
        <div><span class="pill">Welcome back, ${esc(u.name.split(" ")[0])}</span>
          <h1 style="margin-top:16px">Every drink your business needs, straight from our warehouse.</h1>
          <p>Order alcoholic and non-alcoholic drinks by the carton. Pick up at Tantra Hills or have it delivered.</p>
          <div class="row wrap" style="margin-top:18px"><a class="btn accent" href="#/shop">Shop all drinks ${icon("arrow", 16)}</a><a class="btn outline light" href="#/account">${icon("list", 16)} My orders</a></div>
        </div>
        <div class="hero-img"><img src="${B}assets/photos/photo_17.jpg" alt="Johnnie Walker range"></div>
      </div></section>
      <section class="section container"><div class="sec-head"><h2>Shop by category</h2></div>
        <div class="cats">${window.YAO_CATEGORIES.map((c) => `<a class="cat" href="#/shop?cat=${encodeURIComponent(c)}"><span class="ib">${icon(window.CAT_ICONS[c] || "package", 24)}</span><b>${esc(c)}</b></a>`).join("")}</div></section>
${onOffer.length ? `<section class="section container"><div class="sec-head"><h2>${icon("tag", 22)} Offers</h2><a href="#/shop?offers=1"><b>See all</b> ${icon("arrow", 16)}</a></div>
        <div class="products">${onOffer.slice(0, 4).map(card).join("")}</div></section>` : ""}
      <section class="section container"><div class="sec-head"><h2>Best sellers</h2><a href="#/shop"><b>See all</b> ${icon("arrow", 16)}</a></div>
        <div class="products">${best.map(card).join("")}</div></section>
      <section class="section container"><div class="sec-head"><h2>Everyday drinks</h2><a href="#/shop?cat=Soft%20Drinks"><b>See all</b> ${icon("arrow", 16)}</a></div>
        <div class="products">${everyday.map(card).join("")}</div></section>
      <section class="section container"><div class="sec-head"><h2>How it works</h2></div>
        <div class="how">${[["cart", "Add drinks to your cart", "Choose any mix of drinks and the number of cartons."], ["store", "Pickup or delivery", "Collect at Tantra Hills, or we bring it to you."], ["wallet", "Pay your way", "Cash, MoMo, bank transfer or bank cheque."], ["truck", "Track your order", "Follow every step under My orders."]].map(([i, a, b]) => `<div class="card"><span class="ib">${icon(i, 22)}</span><h3>${a}</h3><p class="muted small">${b}</p></div>`).join("")}</div>
        <div class="banner"><div><h2>Need help with an order?</h2><div>Call or WhatsApp 0244 099 138, 8:00 am – 6:30 pm.</div></div><div class="row wrap"><a class="btn" href="tel:0244099138">${icon("phone", 16)} Call us</a><a class="btn outline" href="${WA}" target="_blank" rel="noopener">${icon("message", 16)} WhatsApp</a></div></div>
      </section>`;
  }

  function shop(r) {
    const db = S.load();
    const cat = r.params.get("cat") || "", q = (r.params.get("q") || "").toLowerCase(), stock = r.params.get("stock") || "", offers = r.params.get("offers"), sort = r.params.get("sort") || "";
    let list = db.products.filter((p) => (!cat || p.cat === cat) && (!q || (p.name + " " + p.cat + " " + p.sub).toLowerCase().includes(q)));
    if (offers) list = list.filter((p) => offerOf(p) && hasPrice(p));
    if (stock === "in") list = list.filter((p) => p.stock > 0);
    const val = (p, d) => (hasPrice(p) ? price(p) : d);
    if (sort === "low") list.sort((a, b) => val(a, 1e12) - val(b, 1e12)); else if (sort === "high") list.sort((a, b) => val(b, -1) - val(a, -1)); else if (sort === "az") list.sort((a, b) => a.name.localeCompare(b.name)); else list.sort((a, b) => (b.photo ? 1 : 0) - (a.photo ? 1 : 0));
    const qs = (k, v) => { const p = new URLSearchParams(r.params); p.delete("n"); if (v) p.set(k, v); else p.delete(k); return "#/shop?" + p.toString(); };
    const shown = list.slice(0, Number(r.params.get("n") || 24));
    app.innerHTML = `
      <div class="page-head"><div class="container"><div class="crumbs"><a href="#/">Home</a> › <a href="#/shop">Shop</a>${cat ? " › <b>" + esc(cat) + "</b>" : ""}</div>
        <h1 class="shop-title">${offers ? "Offers" : q ? `Results for “${esc(r.params.get("q"))}”` : esc(cat || "All drinks")}</h1></div></div>
      <div class="container">
        <nav class="cat-chips" aria-label="Categories"><a class="chip ${!cat ? "on" : ""}" href="${qs("cat", "")}">All</a>${window.YAO_CATEGORIES.map((c) => `<a class="chip ${c === cat ? "on" : ""}" href="${qs("cat", c)}">${esc(c)}</a>`).join("")}</nav>
        <div class="toolbar">
          <label class="switch"><input type="checkbox" id="instock" ${stock === "in" ? "checked" : ""}> In stock only</label>
          <select class="input" id="sort" aria-label="Sort"><option value="">Featured</option><option value="low" ${sort === "low" ? "selected" : ""}>Price: low to high</option><option value="high" ${sort === "high" ? "selected" : ""}>Price: high to low</option><option value="az" ${sort === "az" ? "selected" : ""}>Name: A to Z</option></select></div>
        ${list.length ? `<div class="products">${shown.map(card).join("")}</div>` : `<div class="card pad empty">${icon("search", 28)}<h3>No drinks found</h3><p class="muted">Try another word or category.</p><a class="btn outline" href="#/shop">Show all drinks</a></div>`}
        ${shown.length < list.length ? `<div style="text-align:center;margin:28px 0"><a class="btn outline" href="${qs("n", String(shown.length + 24))}">Show more</a></div>` : ""}
      </div>`;
    $("#sort").onchange = (e) => { location.hash = qs("sort", e.target.value); };
    $("#instock").onchange = (e) => { location.hash = qs("stock", e.target.checked ? "in" : ""); };
    const on = app.querySelector(".cat-chips .on"); if (on) on.scrollIntoView({ inline: "center", block: "nearest" });
  }

  function product(r) {
    const p = S.product(r.parts[1]); if (!p) return home();
    const db = S.load();
    let qty = 1;
    const related = db.products.filter((x) => x.cat === p.cat && x.id !== p.id && x.photo && hasPrice(x)).slice(0, 4);
    app.innerHTML = `<div class="container"><div class="crumbs" style="padding-top:18px"><a href="#/shop">Shop</a> › <a href="#/shop?cat=${encodeURIComponent(p.cat)}">${esc(p.cat)}</a></div>
      <div class="pdp"><div><div class="main-img" id="main-img">${photo(p)}</div>
        ${(p.photos || []).length > 1 ? `<div class="gallery">${p.photos.map((x, i) => `<button class="${i === 0 ? "on" : ""}" data-ph="${esc(S.photoSrc(x))}" aria-label="Photo ${i + 1}"><img src="${esc(S.photoSrc(x))}" alt="" loading="lazy"></button>`).join("")}</div>` : ""}</div>
      <div class="stack">
        <div class="row wrap"><span class="small muted" style="font-weight:600;letter-spacing:.04em">${esc(p.cat.toUpperCase())}</span>${stockBadge(p)}</div>
        <h1 class="pdp-title">${esc(p.name)}</h1>
        <div class="muted">${esc(p.pack || "Carton")}</div>
        ${hasPrice(p) ? `${offerOf(p) ? `<div class="offer-note">${icon("tag", 16)} <b>${esc(offerOf(p).label || "Offer")}</b>${offerOf(p).ends ? ` · until ${new Date(offerOf(p).ends).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : ""}</div>` : ""}
          <div class="pdp-price"><b id="unit">${fmt(offerOf(p) ? offerOf(p).price : price(p))}</b> ${offerOf(p) && price(p) > offerOf(p).price ? `<s class="muted">${fmt(price(p))}</s>` : ""} <span class="muted">per carton</span></div>
          <div class="buy-box">
            <div class="field"><label for="qty">Cartons</label><div class="qty big"><button id="minus" aria-label="One less">−</button><input id="qty" inputmode="numeric" value="${qty}" aria-label="Number of cartons"><button id="plus" aria-label="One more">+</button></div></div>
            <div><div class="small muted">Total</div><div id="subtotal" class="pdp-total"></div></div>
          </div>
          <div id="stock-msg"></div><div class="buy-bar"><div class="bb-total"><small class="muted">Total</small><b id="bb-total"></b></div><div class="buy-actions" id="actions"></div></div>` : `<div class="note">Call or WhatsApp us for today’s price.</div><a class="btn" href="${WA}" target="_blank" rel="noopener">${icon("message", 16)} Ask for price on WhatsApp</a>`}
        <div class="services">
          <div><span class="ib">${icon("store", 20)}</span><div><b>Pickup at the warehouse</b><div class="small muted">Tantra Hills, Accra · 8:00 am – 6:30 pm</div></div></div>
          <div><span class="ib">${icon("truck", 20)}</span><div><b>Delivery</b><div class="small muted">We bring your order to your shop, bar or home</div></div></div>
          <div><span class="ib">${icon("wallet", 20)}</span><div><b>Pay your way</b><div class="small muted">Cash, MoMo, bank transfer or bank cheque</div></div></div>
        </div>
      </div></div>
      ${related.length ? `<h2>You may also like</h2><div class="products" style="margin-bottom:56px">${related.map(card).join("")}</div>` : ""}</div>`;
    app.querySelectorAll("[data-ph]").forEach((b) => (b.onclick = () => { $("#main-img").innerHTML = `<img src="${b.dataset.ph}" alt="${esc(p.name)}">`; app.querySelectorAll("[data-ph]").forEach((x) => x.classList.toggle("on", x === b)); }));
    if (!hasPrice(p)) return;
    let ticket = 0;
    const update = async () => {
      qty = Math.max(1, Math.min(999, parseInt($("#qty").value, 10) || 1)); $("#qty").value = qty;
      const mine = ++ticket;
      let q; try { q = (await C.quote([{ productId: p.id, qty }]))[0]; } catch (e) { const l = S.lineFor(p, qty); q = { unit: l.unit, subtotal: l.subtotal, available: qty <= p.stock }; }
      if (mine !== ticket || !$("#unit")) return; // a newer quantity is on its way
      $("#unit").textContent = fmt(q.unit);
      $("#subtotal").textContent = fmt(q.subtotal); $("#bb-total").textContent = fmt(q.subtotal);
      const short = p.stock > 0 && !q.available;
      $("#stock-msg").innerHTML = p.stock === 0 ? `<div class="note warn">${icon("hourglass", 16)} Out of stock. Pre-order now and we will contact you as soon as it is back.</div>` : short ? `<div class="note warn">We cannot supply ${qty} cartons right now. Lower the quantity, or pre-order and we will contact you when it is ready.</div>` : "";
      $("#actions").innerHTML = p.stock === 0 || short ? `<button class="btn big" id="preorder">${icon("hourglass", 16)} Pre-order ${qty} carton${qty > 1 ? "s" : ""}</button>` : `<button class="btn big" id="add">${icon("cart", 16)} Add to cart</button><button class="btn accent big" id="buy">Buy now</button>`;
      const a = $("#add"); if (a) a.onclick = () => { cart.add(p.id, qty); toast(`${qty} × ${p.name} added to cart`); };
      const b = $("#buy"); if (b) b.onclick = () => { cart.add(p.id, qty); location.hash = "#/checkout"; };
      const po = $("#preorder"); if (po) po.onclick = () => {
        const u2 = S.currentUser("customer");
        const { po: rec } = S.createPreOrder({ customer: u2, productId: p.id, qty }); toast(`Pre-order ${rec.id} saved`); location.hash = "#/account";
      };
    };
    $("#qty").oninput = update; $("#minus").onclick = () => { $("#qty").value = qty - 1; update(); }; $("#plus").onclick = () => { $("#qty").value = qty + 1; update(); };
    update();
  }

  function summaryBox(lines, extra = "") {
    const total = lines.reduce((s, l) => s + l.subtotal, 0);
    const n = lines.reduce((s, l) => s + l.qty, 0);
    return `<div class="card pad summary"><h3>Order summary</h3>
      ${lines.map((l) => `<div class="sum-row small"><span>${l.qty} × ${esc(l.name)}</span><span>${fmt(l.subtotal)}</span></div>`).join("")}
      <div class="sum-row"><span>${n} carton${n > 1 ? "s" : ""}</span><span></span></div>
      <div class="sum-row total"><span>Total</span><span>${fmt(total)}</span></div>
      <div class="small muted">Any delivery charge is confirmed by our team before dispatch.</div>${extra}</div>`;
  }

  async function cartPage() {
    const lines = await priced(cart.lines());
    if (route().path !== "cart") return;
    if (!lines.length) { app.innerHTML = `<div class="container empty-page">${icon("cart", 40)}<h1>Your cart is empty</h1><p class="muted">Add drinks by the carton to get started.</p><a class="btn" href="#/shop">Start shopping</a></div>`; return; }
    const total = lines.reduce((s, l) => s + l.subtotal, 0);
    app.innerHTML = `<div class="container cart-layout"><div><h1>Your cart</h1>
      ${lines.map((l) => `<div class="cart-line"><a class="thumb" href="#/product/${l.p.id}">${photo(l.p)}</a>
        <div class="cl-info"><a href="#/product/${l.p.id}"><b>${esc(l.name)}</b></a><div class="small muted">${esc(l.pack || "")}</div><div class="small">${fmt(l.unit)} per carton</div>${l.available === false ? `<div class="small" style="color:var(--danger)">Not enough in stock for this quantity. Lower it or pre-order from the product page.</div>` : ""}</div>
        <div class="qty"><button data-q="${l.p.id}" data-d="-1" aria-label="One less">−</button><input value="${l.qty}" data-qi="${l.p.id}" inputmode="numeric" aria-label="Cartons"><button data-q="${l.p.id}" data-d="1" aria-label="One more">+</button></div>
        <div class="num cl-total"><b>${fmt(l.subtotal)}</b><button class="btn ghost sm" data-rm="${l.p.id}">${icon("x", 14)} Remove</button></div></div>`).join("")}
      <div class="row" style="margin-top:16px"><a class="btn outline" href="#/shop">Continue shopping</a></div></div>
      <div>${summaryBox(lines, `<a class="btn block big" style="margin-top:16px" href="#/checkout">Checkout</a>`)}</div></div>
      <div class="sticky-buy"><div><small class="muted">Total</small><b>${fmt(total)}</b></div><a class="btn big" href="#/checkout">Checkout</a></div>`;
    app.querySelectorAll("[data-q]").forEach((b) => (b.onclick = () => { const l = cart.get().find((x) => x.productId === b.dataset.q); cart.qty(b.dataset.q, l.qty + Number(b.dataset.d)); cartPage(); }));
    app.querySelectorAll("[data-qi]").forEach((i) => (i.onchange = () => { cart.qty(i.dataset.qi, Math.max(0, parseInt(i.value, 10) || 0)); cartPage(); }));
    app.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = () => { cart.qty(b.dataset.rm, 0); cartPage(); }));
  }

  async function checkout() {
    const u = S.currentUser("customer");
    if (!u) { sessionStorage.setItem("yao-after-login", "#/checkout"); location.hash = "#/login"; return; }
    const lines = await priced(cart.lines()); if (!lines.length) { location.hash = "#/cart"; return; }
    if (route().path !== "checkout") return;
    let fulfil = "Pickup", method = "MoMo";
    const draw = () => {
      app.innerHTML = `<div class="container cart-layout"><div class="stack"><h1>Checkout</h1>
        <div class="card pad stack"><h3>1. Pickup or delivery</h3>
          <label class="choice ${fulfil === "Pickup" ? "on" : ""}"><input type="radio" name="f" value="Pickup" ${fulfil === "Pickup" ? "checked" : ""}><span>${icon("store", 20)}</span><span><strong>Pickup at the warehouse</strong><span class="small muted">Tantra Hills, Accra · 8:00 am – 6:30 pm. We call you when it is ready.</span></span></label>
          <label class="choice ${fulfil === "Delivery" ? "on" : ""}"><input type="radio" name="f" value="Delivery" ${fulfil === "Delivery" ? "checked" : ""}><span>${icon("truck", 20)}</span><span><strong>Delivery</strong><span class="small muted">We bring it to your address and call you before we arrive.</span></span></label>
          <div class="field ${fulfil === "Delivery" ? "" : "hidden"}"><label>Delivery address / landmark</label><textarea class="input" id="addr" rows="2" placeholder="e.g. Madina Zongo Junction, opposite the filling station">${esc(u.address || "")}</textarea></div>
        </div>
        <div class="card pad stack"><h3>2. Payment method</h3>
          ${[["MoMo", "Mobile money", "Pay to our MoMo number; staff confirm receipt."], ["Bank transfer", "Bank transfer", "Transfer to our account; staff confirm receipt."], ["Cash", "Cash", "Pay on " + (fulfil === "Delivery" ? "delivery" : "pickup") + "."], ["Bank cheque", "Bank cheque", "Your order is held as Pending until the cheque has cleared into our account."]].map(([v, t, d]) => `<label class="choice ${method === v ? "on" : ""}"><input type="radio" name="m" value="${v}" ${method === v ? "checked" : ""}><span><strong>${t}</strong><span class="small muted">${d}</span></span></label>`).join("")}
        </div>
        <div class="card pad"><h3>3. Your details</h3><div class="small">${esc(u.name)}${u.business ? " · " + esc(u.business) : ""} · ${esc(u.phone || "")} · ${esc(u.email)}</div></div>
        <div id="err"></div></div>
        <div>${summaryBox(lines, `<button class="btn block big" id="place" style="margin-top:16px">Place order</button>`)}</div></div>`;
      app.querySelectorAll('[name="f"]').forEach((i) => (i.onchange = () => { fulfil = i.value; draw(); }));
      app.querySelectorAll('[name="m"]').forEach((i) => (i.onchange = () => { method = i.value; draw(); }));
      $("#place").onclick = async (ev) => {
        const btn = ev.currentTarget;
        try {
          const address = fulfil === "Delivery" ? $("#addr").value.trim() : null;
          if (fulfil === "Delivery" && !address) throw new Error("Please enter a delivery address.");
          btn.disabled = true; btn.textContent = "Placing order…";
          const fresh = await priced(cart.lines()); // latest prices and stock
          const short = fresh.find((l) => l.available === false);
          if (short) throw new Error(`We do not have enough ${short.name} for that quantity right now. Lower the quantity in your cart, or pre-order it.`);
          const items = fresh.map((l) => ({ productId: l.productId, qty: l.qty, unit: l.unit }));
          const stockRef = await C.reserve(items); // takes the stock on the server (all or nothing)
          const o = S.placeOrder({ customer: u, source: "Online", items, fulfilment: fulfil, address, method, stockRef });
          cart.clear(); C.sync("website"); location.hash = "#/order/" + o.id + "?new=1";
        } catch (e) { btn.disabled = false; btn.textContent = "Place order"; $("#err").innerHTML = `<div class="form-error">${esc(e.message)}</div>`; }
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
    app.innerHTML = `<div class="container cart-layout"><div class="stack">
      ${o.status === "Cancelled" ? `<div class="form-error">This order was cancelled.</div>` : r.params.get("new") ? `<div class="form-ok">${icon("check", 16)} Thank you. Your order has been placed.</div>` : ""}
      <h1>Order ${esc(o.id)}</h1><div class="muted">Placed ${S.dt(o.created)} · ${esc(o.fulfilment)}${o.address ? " to " + esc(o.address) : " at Tantra Hills warehouse"}</div>
      <div class="card pad"><h3>Payment</h3><div class="row wrap"><b>${esc(o.payment.method)}</b><span class="badge ${/Cleared|Paid/.test(o.payment.status) ? "success" : "warning"}">${esc(o.payment.status)}</span></div>
        ${o.payment.method === "Bank cheque" && o.payment.status !== "Cleared" ? '<p class="small muted">We will start preparing your order once the cheque has cleared into our account.</p>' : ""}</div>
      <div class="card pad"><h3>Order progress</h3><div class="timeline">${flow.map((s, i) => `<div class="tl ${i < cur || o.status === flow[flow.length - 1] ? "done" : i === cur ? "now" : ""}"><span class="dot">${i < cur || o.status === flow[flow.length - 1] ? "✓" : i + 1}</span><div><b>${s}</b>${s === "Out for delivery" && cur === i ? `<div class="small muted">Your order is on its way</div>` : ""}${s === "Delivered" && o.delivery && o.delivery.deliveredAt ? `<div class="small muted">${S.dt(o.delivery.deliveredAt)} · ${esc(o.delivery.location)}</div>` : ""}</div></div>`).join("")}</div>
        ${o.status === "Awaiting payment" ? '<span class="badge warning">Awaiting payment confirmation</span>' : ""}</div>
      <div class="row wrap"><a class="btn" href="#/account">My orders</a><a class="btn outline" href="#/shop">Keep shopping</a>${/Received|Awaiting payment/.test(o.status) ? '<button class="btn ghost" id="cancel-order">Cancel this order</button>' : ""}</div></div>
      <div>${summaryBox(o.lines)}</div></div>`;
    const c = $("#cancel-order");
    if (c) c.onclick = () => { if (!confirm("Cancel order " + o.id + "?")) return; try { S.cancelOrder(o.id, u.id); C.release(o.stockRef).catch(() => {}); toast("Order " + o.id + " cancelled."); go(); } catch (err) { toast(err.message); } };
  }

  function authPage(mode) {
    const after = sessionStorage.getItem("yao-after-login") || "#/";
    app.innerHTML = `<div class="auth-wrap"><div class="auth-side"><span class="pill" style="align-self:flex-start">Customer account</span><h1 style="font-size:38px">Order drinks by the carton, any time.</h1>
      <div>${["Track every order from placement to delivery", "See the price of every drink before you order", "Pre-order out-of-stock drinks and get notified", "Re-order quickly for your shop, bar or event"].map((t) => `<div class="row" style="margin:10px 0">${icon("check", 18)} ${t}</div>`).join("")}</div></div>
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
    const linkErr = sessionStorage.getItem("yao-link-error");
    if (linkErr && mode === "login") { sessionStorage.removeItem("yao-link-error"); $("#err").innerHTML = `<div class="form-error">${esc(linkErr)}</div>`; }
    const resend = (email) => {
      $("#err").insertAdjacentHTML("beforeend", `<button type="button" class="btn outline sm" id="resend" style="margin-top:8px">Send the confirmation link again</button>`);
      $("#resend").onclick = async (ev) => {
        ev.currentTarget.disabled = true;
        try { await YaoAuth.resendConfirmation(email); $("#err").innerHTML = `<div class="form-ok">We sent a new confirmation link to ${esc(email)}. Open it within one hour.</div>`; }
        catch (x) { $("#err").innerHTML = `<div class="form-error">${esc(/rate|seconds|limit/i.test(x.message) ? "Too many emails were sent just now. Please wait a few minutes and try again." : x.message)}</div>`; }
      };
    };
    f.onsubmit = async (e) => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(f));
      try {
        if (mode === "register") await S.register(Object.assign(d, { type: "customer" }));
        await S.login("customer", d.email, d.password);
        sessionStorage.removeItem("yao-after-login"); location.hash = after;
      } catch (err) { $("#err").innerHTML = `<div class="${err.confirm ? "form-ok" : "form-error"}">${esc(err.message)}</div>`; if (err.confirm) f.reset(); if (err.unconfirmed && window.YaoAuth && YaoAuth.resendConfirmation) resend(err.unconfirmed); }
    };
  }

  function authShell(title, sub, body) {
    return `<div class="auth-wrap"><div class="auth-side"><span class="pill" style="align-self:flex-start">Account help</span><h1 style="font-size:38px">Reset your password</h1><p>${sub}</p></div>
      <div class="auth-form"><h1>${title}</h1><p class="muted" style="margin:0">Remembered it? <a href="#/login">Back to sign in</a></p>${body}</div></div>`;
  }
  // Set a new password after opening the link from the reset email.
  function resetPage() {
    app.innerHTML = authShell("Choose a new password", "You opened the link from our email. Choose a new password for your account.", `<form id="np" class="stack"><div class="field"><label>New password (8+ characters)</label><input class="input" name="password" type="password" minlength="8" required autocomplete="new-password"></div><div id="err"></div><button class="btn block big">Save new password</button></form>`);
    $("#np").onsubmit = async (e) => {
      e.preventDefault();
      try { await YaoAuth.setNewPassword(e.target.password.value); toast("Password changed. Sign in with your new password."); location.hash = "#/login"; }
      catch (err) { $("#err").innerHTML = `<div class="form-error">${esc(err.message)}</div>`; }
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
          if (step === 1) {
            email = d.email; sent = await S.requestReset("customer", email);
            if (sent.link) { app.innerHTML = authShell("Check your email", "We have sent you a link to reset your password.", `<div class="form-ok">${icon("mail", 16)} If an account exists for <b>${esc(email)}</b>, we have emailed a link to reset the password. Open it on this device.</div><a class="btn outline block" href="#/login">Back to sign in</a>`); return; }
            step = 2; draw();
          }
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
        ${window.YaoAuth && YaoAuth.enabled ? `<div class="card pad"><h3>${icon("lock", 18)} Recent sign-ins</h3><div id="logins" class="small muted">Loading…</div></div>` : ""}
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
    if ($("#logins")) YaoAuth.loginRecords({ mine: true, limit: 5 }).then((rows) => { $("#logins").innerHTML = rows.length ? rows.map((x) => `<div style="padding:6px 0;border-bottom:1px solid var(--line)"><b>${{ sign_in: "Signed in", sign_out: "Signed out", failed: "Failed sign-in", password_changed: "Password changed" }[x.event]}</b> · ${S.dt(x.created_at)}</div>`).join("") : "No sign-ins recorded yet."; }).catch(() => { $("#logins").textContent = "Could not load sign-in history."; });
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
          <a class="btn outline block" href="mailto:${EMAIL}">${icon("mail", 16)} ${EMAIL}</a>
          <div class="small muted">${icon("pin", 14)} Main Warehouse, Tantra Hills, Accra</div></div>
        <div class="card pad"><h3>Pickup & delivery</h3><p class="small">Collect your order at our Tantra Hills warehouse, or choose delivery at checkout and we bring it to you. You can follow your order under My orders.</p></div>
        <div class="card pad"><h3>Payment methods</h3><p class="small">Cash, MoMo, bank transfer and bank cheque. Orders paid by cheque are confirmed once the cheque has cleared.</p></div>
        <div class="card pad"><h3>Opening hours</h3><p class="small">We are open 8:00 am – 6:30 pm. Orders placed online outside these hours are handled the next working day.</p></div>
      </div>`;
  }

  // ---------- global handlers ----------
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-add]"); if (!b) return;
    const p = S.product(b.dataset.add); cart.add(p.id, 1); toast(`1 carton of ${p.name} added · change quantity in cart`);
  });
  window.addEventListener("hashchange", go);
  window.addEventListener("yao-db", () => renderHeader());
  S.ready().then(() => (window.YaoAuth ? YaoAuth.init("website") : null)).then(() => C.sync("website")).then(() => { renderFooter(); go(); });
})();
