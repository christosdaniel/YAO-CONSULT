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
  // A cart line is a product bought by the carton or by the bottle.
  const keyOf = (id, per) => id + "|" + (per === "bottle" ? "bottle" : "carton");
  const cart = {
    get: () => JSON.parse(localStorage.getItem(CART_KEY) || "[]").map((l) => Object.assign({ per: "carton" }, l)),
    set: (c) => { localStorage.setItem(CART_KEY, JSON.stringify(c)); renderHeader(); },
    add(id, qty, per) { per = per === "bottle" ? "bottle" : "carton"; const c = cart.get(); const l = c.find((x) => keyOf(x.productId, x.per) === keyOf(id, per)); if (l) l.qty += qty; else c.push({ productId: id, qty, per }); cart.set(c); },
    qty(key, qty) { cart.set(cart.get().map((l) => (keyOf(l.productId, l.per) === key ? { ...l, qty } : l)).filter((l) => l.qty > 0)); },
    clear() { cart.set([]); },
    lines() {
      const items = cart.get().filter((l) => S.product(l.productId) && (l.per !== "bottle" || S.perCarton(S.product(l.productId))));
      if (!items.length) return [];
      return S.priceLines(items).map((l, i) => Object.assign(l, { p: S.product(items[i].productId), key: keyOf(items[i].productId, items[i].per) }));
    },
  };
  const O = window.YaoOrders;
  const perWord = (per, n) => (per === "bottle" ? (n === 1 ? "bottle" : "bottles") : n === 1 ? "carton" : "cartons");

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
      const q = await C.quote(lines.map((l) => ({ productId: l.productId, qty: l.qty, per: l.per })));
      lines.forEach((l, i) => { l.unit = q[i].unit; l.subtotal = q[i].subtotal; l.available = q[i].available; });
    } catch (e) { lines.forEach((l) => { l.available = l.qty <= l.p.stock; }); }
    return lines;
  }
  const offerOf = (p) => S.activeOffer(p);
  // Price of one carton or one bottle, with the offer price when there is one.
  const offerPrice = (p, per) => { const o = offerOf(p); if (!o) return null; if (per !== "bottle") return o.price; if (o.bottlePrice != null) return o.bottlePrice; const n = S.perCarton(p); return n ? Math.round((o.price / n) * 100) / 100 : null; };
  const unitPriceOf = (p, per) => { const b = S.basePrice(p, per); const o = offerPrice(p, per); return o != null && b != null && o < b ? o : b; };
  const priceHtml = (p, per) => { const base = S.basePrice(p, per); const o = offerPrice(p, per); return o != null && base != null && o < base ? `<b>${fmt(o)}</b> <s class="muted">${fmt(base)}</s>` : `<b>${fmt(base)}</b>`; };
  const hasPrice = (p) => p.w != null || p.r != null;

  function card(p) {
    const oos = p.stock === 0;
    return `<article class="pcard">
      <a class="ph" href="#/product/${p.id}">${photo(p)}${stockBadge(p)}${offerOf(p) ? `<span class="badge offer-badge">${esc(offerOf(p).label || "Offer")}</span>` : ""}</a>
      <div class="body">
        <a class="name" href="#/product/${p.id}">${esc(p.name)}</a>
        <span class="small muted">${esc(p.pack || "Carton")}</span>
        ${hasPrice(p) ? `<div class="price">${priceHtml(p, "carton")} <span class="small muted">/ carton</span></div>${S.perCarton(p) ? `<div class="small price-b">${priceHtml(p, "bottle")} <span class="muted">/ bottle</span></div>` : ""}` : '<div class="price small muted">Price on request</div>'}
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
    const count = lines.length; // items in the cart (cartons and bottles are not added together)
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
      <div class="foot-bottom"><span>© 2026 Yao Consult & Business Ventures</span>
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
          <p>Order alcoholic and non-alcoholic drinks by the carton or by the bottle. Pick up at Tantra Hills or have it delivered.</p>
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
        <div class="how">${[["cart", "Add drinks to your cart", "Choose any mix of drinks, by the carton or by the bottle."], ["store", "Pickup or delivery", "Collect at Tantra Hills, or we bring it to you."], ["wallet", "Pay your way", "Cash, MoMo, bank transfer or bank cheque."], ["truck", "Track your order", "Follow every step under My orders, and see your driver's details on the way."]].map(([i, a, b]) => `<div class="card"><span class="ib">${icon(i, 22)}</span><h3>${a}</h3><p class="muted small">${b}</p></div>`).join("")}</div>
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
          ${S.perCarton(p) ? `<div class="per-toggle" role="radiogroup" aria-label="Buy by"><button type="button" data-per="carton" class="on" role="radio" aria-checked="true">${icon("package", 16)} Carton <span class="small">${esc(p.pack || "")}</span></button><button type="button" data-per="bottle" role="radio" aria-checked="false">${icon("wine", 16)} Bottle</button></div>` : `<div class="small muted">Sold by the carton</div>`}
          <div class="pdp-price"><span id="pp">${priceHtml(p, "carton")}</span> <span class="muted" id="per-lbl">per carton</span></div>
          <div class="buy-box">
            <div class="field"><label for="qty" id="qty-lbl">Cartons</label><div class="qty big"><button id="minus" aria-label="One less">−</button><input id="qty" inputmode="numeric" value="${qty}" aria-label="Quantity"><button id="plus" aria-label="One more">+</button></div></div>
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
    let ticket = 0, per = "carton";
    app.querySelectorAll("[data-per]").forEach((b) => (b.onclick = () => {
      per = b.dataset.per; app.querySelectorAll("[data-per]").forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-checked", x === b); });
      $("#pp").innerHTML = priceHtml(p, per); $("#per-lbl").textContent = "per " + per; $("#qty-lbl").textContent = per === "bottle" ? "Bottles" : "Cartons"; update();
    }));
    const update = async () => {
      qty = Math.max(1, Math.min(9999, parseInt($("#qty").value, 10) || 1)); $("#qty").value = qty;
      const mine = ++ticket;
      let q; try { q = (await C.quote([{ productId: p.id, qty, per }]))[0]; } catch (e) { const l = S.lineFor(p, qty, per); q = { unit: l.unit, subtotal: l.subtotal, available: S.unitsOf(p, qty, per) <= p.stock }; }
      if (mine !== ticket || !$("#pp")) return; // a newer quantity is on its way
      $("#subtotal").textContent = fmt(q.subtotal); $("#bb-total").textContent = fmt(q.subtotal);
      const short = p.stock > 0 && !q.available; const what = qty + " " + perWord(per, qty);
      $("#stock-msg").innerHTML = p.stock === 0 ? `<div class="note warn">${icon("hourglass", 16)} Out of stock. Pre-order now and we will contact you as soon as it is back.</div>` : short ? `<div class="note warn">We cannot supply ${what} right now. Lower the quantity, or pre-order and we will contact you when it is ready.</div>` : "";
      $("#actions").innerHTML = p.stock === 0 || short ? `<button class="btn big" id="preorder">${icon("hourglass", 16)} Pre-order ${what}</button>` : `<button class="btn big" id="add">${icon("cart", 16)} Add to cart</button><button class="btn accent big" id="buy">Buy now</button>`;
      const a = $("#add"); if (a) a.onclick = () => { cart.add(p.id, qty, per); toast(`${what} of ${p.name} added to cart`); };
      const b = $("#buy"); if (b) b.onclick = () => { cart.add(p.id, qty, per); location.hash = "#/checkout"; };
      const po = $("#preorder"); if (po) po.onclick = async () => {
        po.disabled = true;
        try { const { po: rec } = await O.createPreOrder({ customer: S.currentUser("customer"), productId: p.id, qty, per }); toast(`Pre-order ${rec.id} saved`); location.hash = "#/account"; }
        catch (e) { po.disabled = false; toast(e.message); }
      };
    };
    $("#qty").oninput = update; $("#minus").onclick = () => { $("#qty").value = qty - 1; update(); }; $("#plus").onclick = () => { $("#qty").value = qty + 1; update(); };
    update();
  }

  // Card "Add" button: choose carton or bottle and how many.
  function addSheet(p) {
    document.querySelectorAll(".sheet-back").forEach((x) => x.remove());
    const n = S.perCarton(p); let per = "carton", qty = 1, ticket = 0;
    const back = document.createElement("div"); back.className = "sheet-back";
    back.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Add ${esc(p.name)}">
      <div class="row"><b style="flex:1">${esc(p.name)}</b><button class="btn ghost sm" data-x aria-label="Close">${icon("x", 18)}</button></div>
      <div class="small muted">${esc(p.pack || "")}</div>
      ${n ? `<div class="per-toggle"><button type="button" data-per="carton" class="on">${icon("package", 16)} Carton<span class="small">${priceHtml(p, "carton")}</span></button><button type="button" data-per="bottle">${icon("wine", 16)} Bottle<span class="small">${priceHtml(p, "bottle")}</span></button></div>` : `<div class="small">Sold by the carton · ${priceHtml(p, "carton")}</div>`}
      <div class="row" style="justify-content:space-between"><div class="field"><label id="s-lbl">Cartons</label><div class="qty"><button data-d="-1" aria-label="One less">−</button><input id="s-qty" value="1" inputmode="numeric" aria-label="Quantity"><button data-d="1" aria-label="One more">+</button></div></div>
        <div style="text-align:right"><div class="small muted">Total</div><b id="s-total" style="font-size:20px"></b></div></div>
      <div id="s-msg"></div><button class="btn block big" id="s-add">${icon("cart", 16)} Add to cart</button></div>`;
    document.body.appendChild(back);
    const close = () => back.remove(); back.querySelector("[data-x]").onclick = close; back.onclick = (e) => { if (e.target === back) close(); };
    const upd = async () => {
      qty = Math.max(1, Math.min(9999, parseInt(back.querySelector("#s-qty").value, 10) || 1)); back.querySelector("#s-qty").value = qty;
      back.querySelector("#s-lbl").textContent = per === "bottle" ? "Bottles" : "Cartons"; const mine = ++ticket;
      let q; try { q = (await C.quote([{ productId: p.id, qty, per }]))[0]; } catch (e) { const l = S.lineFor(p, qty, per); q = { subtotal: l.subtotal, available: true }; }
      if (mine !== ticket) return;
      back.querySelector("#s-total").textContent = fmt(q.subtotal);
      back.querySelector("#s-msg").innerHTML = q.available ? "" : `<div class="note warn small">We cannot supply ${qty} ${perWord(per, qty)} right now. Open the product to pre-order.</div>`;
      back.querySelector("#s-add").disabled = !q.available;
    };
    back.querySelectorAll("[data-per]").forEach((b) => (b.onclick = () => { per = b.dataset.per; back.querySelectorAll("[data-per]").forEach((x) => x.classList.toggle("on", x === b)); upd(); }));
    back.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => { back.querySelector("#s-qty").value = qty + Number(b.dataset.d); upd(); }));
    back.querySelector("#s-qty").oninput = upd;
    back.querySelector("#s-add").onclick = () => { cart.add(p.id, qty, per); close(); toast(`${qty} ${perWord(per, qty)} of ${p.name} added to cart`); };
    upd();
  }

  function summaryBox(lines, extra = "") {
    const total = lines.reduce((s, l) => s + l.subtotal, 0);
    const c = lines.filter((l) => l.per !== "bottle").reduce((s, l) => s + l.qty, 0), b = lines.filter((l) => l.per === "bottle").reduce((s, l) => s + l.qty, 0);
    return `<div class="card pad summary"><h3>Order summary</h3>
      ${lines.map((l) => `<div class="sum-row small"><span>${l.qty} ${perWord(l.per, l.qty)} · ${esc(l.name)}</span><span>${fmt(l.subtotal)}</span></div>`).join("")}
      <div class="sum-row"><span>${[c ? c + " " + perWord("carton", c) : "", b ? b + " " + perWord("bottle", b) : ""].filter(Boolean).join(" + ")}</span><span></span></div>
      <div class="sum-row total"><span>Total</span><span>${fmt(total)}</span></div>
      <div class="small muted">Any delivery charge is confirmed by our team before dispatch.</div>${extra}</div>`;
  }

  async function cartPage() {
    const lines = await priced(cart.lines());
    if (route().path !== "cart") return;
    if (!lines.length) { app.innerHTML = `<div class="container empty-page">${icon("cart", 40)}<h1>Your cart is empty</h1><p class="muted">Add drinks by the carton or bottle to get started.</p><a class="btn" href="#/shop">Start shopping</a></div>`; return; }
    const total = lines.reduce((s, l) => s + l.subtotal, 0);
    app.innerHTML = `<div class="container cart-layout"><div><h1>Your cart</h1>
      ${lines.map((l) => `<div class="cart-line"><a class="thumb" href="#/product/${l.p.id}">${photo(l.p)}</a>
        <div class="cl-info"><a href="#/product/${l.p.id}"><b>${esc(l.name)}</b></a><div class="small muted">${esc(l.pack || "")}</div><div class="small">${fmt(l.unit)} per ${l.per === "bottle" ? "bottle" : "carton"}</div>${l.available === false ? `<div class="small" style="color:var(--danger)">Not enough in stock for this quantity. Lower it or pre-order from the product page.</div>` : ""}</div>
        <div class="cl-qty"><div class="qty"><button data-q="${l.key}" data-d="-1" aria-label="One less">−</button><input value="${l.qty}" data-qi="${l.key}" inputmode="numeric" aria-label="Quantity"><button data-q="${l.key}" data-d="1" aria-label="One more">+</button></div><div class="small muted" style="text-align:center">${perWord(l.per, l.qty)}</div></div>
        <div class="num cl-total"><b>${fmt(l.subtotal)}</b><button class="btn ghost sm" data-rm="${l.key}">${icon("x", 14)} Remove</button></div></div>`).join("")}
      <div class="row" style="margin-top:16px"><a class="btn outline" href="#/shop">Continue shopping</a></div></div>
      <div>${summaryBox(lines, `<a class="btn block big" style="margin-top:16px" href="#/checkout">Checkout</a>`)}</div></div>
      <div class="sticky-buy"><div><small class="muted">Total</small><b>${fmt(total)}</b></div><a class="btn big" href="#/checkout">Checkout</a></div>`;
    app.querySelectorAll("[data-q]").forEach((b) => (b.onclick = () => { const l = cart.get().find((x) => keyOf(x.productId, x.per) === b.dataset.q); cart.qty(b.dataset.q, l.qty + Number(b.dataset.d)); cartPage(); }));
    app.querySelectorAll("[data-qi]").forEach((i) => (i.onchange = () => { cart.qty(i.dataset.qi, Math.max(0, parseInt(i.value, 10) || 0)); cartPage(); }));
    app.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = () => { cart.qty(b.dataset.rm, 0); cartPage(); }));
  }

  async function checkout() {
    const u = S.currentUser("customer");
    if (!u) { sessionStorage.setItem("yao-after-login", "#/checkout"); location.hash = "#/login"; return; }
    const lines = await priced(cart.lines()); if (!lines.length) { location.hash = "#/cart"; return; }
    if (route().path !== "checkout") return;
    let fulfil = "Pickup", method = "MoMo";
    const loc = { address: u.address || "", landmark: u.landmark || "", lat: u.lat == null ? null : u.lat, lng: u.lng == null ? null : u.lng, save: true };
    const draw = () => {
      app.innerHTML = `<div class="container cart-layout"><div class="stack"><h1>Checkout</h1>
        <div class="card pad stack"><h3>1. Pickup or delivery</h3>
          <label class="choice ${fulfil === "Pickup" ? "on" : ""}"><input type="radio" name="f" value="Pickup" ${fulfil === "Pickup" ? "checked" : ""}><span>${icon("store", 20)}</span><span><strong>Pickup at the warehouse</strong><span class="small muted">Tantra Hills, Accra · 8:00 am – 6:30 pm. We call you when it is ready.</span></span></label>
          <label class="choice ${fulfil === "Delivery" ? "on" : ""}"><input type="radio" name="f" value="Delivery" ${fulfil === "Delivery" ? "checked" : ""}><span>${icon("truck", 20)}</span><span><strong>Delivery</strong><span class="small muted">We bring it to your location. Your driver calls you before they arrive.</span></span></label>
          ${fulfil === "Delivery" ? `<div class="stack" id="where">
            <div class="field"><label for="addr">Delivery address</label><input class="input" id="addr" value="${esc(loc.address)}" placeholder="e.g. House 12, Zongo Junction Road, Madina"></div>
            <div class="field"><label for="lmk">Landmark (helps the driver find you)</label><input class="input" id="lmk" value="${esc(loc.landmark)}" placeholder="e.g. Opposite the filling station"></div>
            <div class="row wrap"><button type="button" class="btn outline sm" id="gps">${icon("pin", 16)} Use my current location</button><button type="button" class="btn ghost sm" id="find">Find the address on the map</button></div>
            <div class="map" id="pick-map" aria-label="Map: drag the pin to your delivery spot"></div>
            <div class="small muted" id="pin-txt">${YaoMap.has(loc) ? "Pin set. Drag it if it is not exactly where you want the delivery." : "Tap the map or drag the pin to the exact delivery spot."}</div>
            <label class="row small"><input type="checkbox" id="save-loc" ${loc.save ? "checked" : ""}> Save this location to my account for next time</label>
          </div>` : ""}
        </div>
        <div class="card pad stack"><h3>2. Payment method</h3>
          ${[["MoMo", "Mobile money", "Pay to our MoMo number; staff confirm receipt."], ["Bank transfer", "Bank transfer", "Transfer to our account; staff confirm receipt."], ["Cash", "Cash", "Pay on " + (fulfil === "Delivery" ? "delivery" : "pickup") + "."], ["Bank cheque", "Bank cheque", "Your order is held as Pending until the cheque has cleared into our account."]].map(([v, t, d]) => `<label class="choice ${method === v ? "on" : ""}"><input type="radio" name="m" value="${v}" ${method === v ? "checked" : ""}><span><strong>${t}</strong><span class="small muted">${d}</span></span></label>`).join("")}
        </div>
        <div class="card pad"><h3>3. Your details</h3><div class="small">${esc(u.name)}${u.business ? " · " + esc(u.business) : ""} · ${esc(u.phone || "")} · ${esc(u.email)}</div>${fulfil === "Delivery" && !u.phone ? `<div class="note warn small">Add your phone number under My account so the driver can reach you.</div>` : ""}</div>
        <div id="err"></div></div>
        <div>${summaryBox(lines, `<button class="btn block big" id="place" style="margin-top:16px">Place order</button>`)}</div></div>`;
      app.querySelectorAll('[name="f"]').forEach((i) => (i.onchange = () => { fulfil = i.value; draw(); }));
      app.querySelectorAll('[name="m"]').forEach((i) => (i.onchange = () => { method = i.value; draw(); }));
      if (fulfil === "Delivery") {
        $("#addr").oninput = (e) => (loc.address = e.target.value); $("#lmk").oninput = (e) => (loc.landmark = e.target.value); $("#save-loc").onchange = (e) => (loc.save = e.target.checked);
        const pin = YaoMap.picker($("#pick-map"), { lat: loc.lat, lng: loc.lng, onChange: (p) => { loc.lat = p.lat; loc.lng = p.lng; const t = $("#pin-txt"); if (t) t.textContent = "Pin set. Drag it if it is not exactly where you want the delivery."; } });
        $("#gps").onclick = async (ev) => { const b = ev.currentTarget; b.disabled = true; try { await pin.locate(); toast("Location found."); } catch (e) { toast(e.message); } b.disabled = false; };
        $("#find").onclick = async () => { try { await pin.search([loc.address, loc.landmark].filter(Boolean).join(", ")); } catch (e) { toast(e.message); } };
      }
      $("#place").onclick = async (ev) => {
        const btn = ev.currentTarget;
        try {
          const del = fulfil === "Delivery";
          if (del && !loc.address.trim() && !YaoMap.has(loc)) throw new Error("Please enter the delivery address or set your location on the map.");
          btn.disabled = true; btn.textContent = "Placing order…";
          const fresh = await priced(cart.lines()); // latest prices and stock
          const short = fresh.find((l) => l.available === false);
          if (short) throw new Error(`We do not have enough ${short.name} for that quantity right now. Lower the quantity in your cart, or pre-order it.`);
          const o = await O.placeOrder({ customer: u, source: "Online", items: fresh.map((l) => ({ productId: l.productId, qty: l.qty, per: l.per })), fulfilment: fulfil, method,
            address: del ? loc.address.trim() : null, landmark: del ? loc.landmark.trim() : null, lat: del ? loc.lat : null, lng: del ? loc.lng : null, saveLocation: del && loc.save });
          cart.clear(); C.sync("website"); location.hash = "#/order/" + o.id + "?new=1";
        } catch (e) { btn.disabled = false; btn.textContent = "Place order"; $("#err").innerHTML = `<div class="form-error">${esc(e.message)}</div>`; }
      };
    };
    draw();
  }

  const lineText = (l) => `${l.qty} ${perWord(l.per, l.qty)} × ${esc(l.name)}`;
  function driverCard(d) {
    if (!d) return "";
    const wa = O.waUrl(d.phone);
    return `<div class="card pad driver-card"><h3>${icon("truck", 18)} Your driver</h3>
      <div class="row" style="gap:14px;align-items:center">${d.photo ? `<img class="avatar lg" src="${esc(d.photo)}" alt="">` : `<span class="avatar lg">${esc((d.name || "?").split(" ").map((w) => w[0]).join("").slice(0, 2))}</span>`}
        <div style="flex:1"><b>${esc(d.name)}</b><div class="small muted">${esc(d.truckType || "Truck")} · <b>${esc(d.plate || "")}</b></div>
        <div class="small">${d.status === "On the way" ? "On the way to you" + (d.startedAt ? " since " + S.dt(d.startedAt) : "") : d.status === "Delivered" ? "Delivered " + (d.deliveredAt ? S.dt(d.deliveredAt) : "") : "Has your order and will set off soon"}</div></div></div>
      ${d.phone && d.status !== "Delivered" ? `<div class="row wrap" style="margin-top:12px"><a class="btn sm" href="tel:${esc(d.phone)}">${icon("phone", 16)} Call ${esc(d.phone)}</a>${wa ? `<a class="btn accent sm" href="${wa}" target="_blank" rel="noopener">${icon("message", 16)} WhatsApp</a>` : ""}</div>` : ""}</div>`;
  }
  function orderPage(r) {
    const db = S.load(); const o = db.orders.find((x) => x.id === r.parts[1]); const u = S.currentUser("customer");
    if (!o || !u || !O.isMine(o, u)) { app.innerHTML = `<div class="container" style="padding:64px 0"><h1>Order not found</h1><a href="#/account">Back to my orders</a></div>`; return; }
    const flow = o.fulfilment === "Delivery" ? ["Received", "Confirmed", "Driver assigned", "Out for delivery", "Delivered"] : ["Received", "Confirmed", "Ready for pickup", "Collected"];
    const alias = { "Awaiting payment": "Received", Preparing: "Confirmed" };
    const cur = Math.max(0, flow.indexOf(alias[o.status] || o.status)); const finished = o.status === flow[flow.length - 1];
    const d = O.driverFor(o);
    const note = { Confirmed: "We have confirmed your order and are getting it ready.", "Driver assigned": d ? "Your driver has accepted the delivery." : "A driver is being arranged.", "Out for delivery": "Your order is on its way.", "Ready for pickup": "Come to the warehouse to collect it." };
    app.innerHTML = `<div class="container cart-layout"><div class="stack">
      ${o.status === "Cancelled" ? `<div class="form-error">This order was cancelled.</div>` : r.params.get("new") ? `<div class="form-ok">${icon("check", 16)} Thank you. Your order has been placed.</div>` : ""}
      <h1>Order ${esc(o.id)}</h1><div class="muted">Placed ${S.dt(o.created)} · ${esc(o.fulfilment)}${o.fulfilment === "Delivery" ? "" : " at Tantra Hills warehouse"}</div>
      ${o.status !== "Cancelled" ? driverCard(d) : ""}
      ${o.fulfilment === "Delivery" ? `<div class="card pad stack"><h3>${icon("pin", 18)} Delivery location</h3><div class="small">${esc(o.address || "")}${o.landmark ? `<br><span class="muted">Landmark: ${esc(o.landmark)}</span>` : ""}</div>${YaoMap.has(o) ? `<div class="map" id="o-map"></div>` : `<div class="small muted">No map pin was set. The driver will call you for directions.</div>`}</div>` : ""}
      <div class="card pad"><h3>Payment</h3><div class="row wrap"><b>${esc(o.payment.method)}</b><span class="badge ${/Cleared|Paid/.test(o.payment.status) ? "success" : "warning"}">${esc(o.payment.status)}</span></div>
        ${o.payment.method === "Bank cheque" && o.payment.status !== "Cleared" ? '<p class="small muted">We will start preparing your order once the cheque has cleared into our account.</p>' : ""}</div>
      ${o.status !== "Cancelled" ? `<div class="card pad"><h3>Order progress</h3><div class="timeline">${flow.map((st, i) => `<div class="tl ${i < cur || finished ? "done" : i === cur ? "now" : ""}"><span class="dot">${i < cur || finished ? "✓" : i + 1}</span><div><b>${st}</b>${i === cur && !finished && note[st] ? `<div class="small muted">${note[st]}</div>` : ""}${st === "Delivered" && finished && d && d.deliveredAt ? `<div class="small muted">${S.dt(d.deliveredAt)}</div>` : ""}</div></div>`).join("")}</div>
        ${o.status === "Awaiting payment" ? '<span class="badge warning">Awaiting payment confirmation</span>' : ""}</div>` : ""}
      <div class="row wrap"><a class="btn" href="#/account">My orders</a><a class="btn outline" href="#/shop">Keep shopping</a>${/^(Received|Awaiting payment)$/.test(o.status) ? '<button class="btn ghost" id="cancel-order">Cancel this order</button>' : ""}</div></div>
      <div>${summaryBox(o.lines)}</div></div>`;
    if ($("#o-map")) YaoMap.show($("#o-map"), [{ lat: o.lat, lng: o.lng, label: "Delivery location", kind: "home" }]);
    const c = $("#cancel-order");
    if (c) c.onclick = async () => { if (!confirm("Cancel order " + o.id + "?")) return; c.disabled = true; try { await O.cancelMine(o.id, u.id); C.sync("website"); toast("Order " + o.id + " cancelled."); go(); } catch (err) { c.disabled = false; toast(err.message); } };
  }

  function authPage(mode) {
    const after = sessionStorage.getItem("yao-after-login") || "#/";
    app.innerHTML = `<div class="auth-wrap"><div class="auth-side"><span class="pill" style="align-self:flex-start">Customer account</span><h1 style="font-size:38px">Order drinks by the carton or bottle, any time.</h1>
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
        await O.sync("website"); O.subscribe(live);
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
    const orders = db.orders.filter((o) => O.isMine(o, u));
    const pre = db.preorders.filter((p) => p.customerId === u.id || (u.sbId && p.customerId === u.sbId));
    const notes = db.notifications.filter((n) => n.customerId === u.id).slice(0, 5);
    const tone = (s) => (/Delivered|Collected|Fulfilled/.test(s) ? "success" : /Cancelled/.test(s) ? "danger" : /Awaiting|Pending/.test(s) ? "warning" : "info");
    app.innerHTML = `<div class="page-head"><div class="container row wrap"><div><h1 style="margin:0">Hello, ${esc(u.name.split(" ")[0])}</h1><div class="muted">${esc(u.business || "")} ${esc(u.email)}</div></div><span class="spacer"></span><button class="btn outline sm" id="logout">${icon("logout", 16)} Sign out</button></div></div>
      <div class="container acct-wrap" style="padding:28px 0 64px;display:grid;gap:24px">
        ${notes.length ? `<div class="card pad"><h3>${icon("bell", 18)} Updates</h3>${notes.map((n) => `<div class="small" style="padding:6px 0;border-bottom:1px solid var(--line)">${n.read ? "" : '<span class="badge info">New</span> '}${esc(n.text)} <span class="muted">· ${S.dt(n.at)}</span></div>`).join("")}</div>` : ""}
        <div><h2>My orders</h2>${orders.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Order</th><th>Date</th><th>Items</th><th>Fulfilment</th><th>Payment</th><th>Status</th><th class="num">Total</th></tr></thead><tbody>
          ${orders.map((o) => `<tr><td><a href="#/order/${o.id}"><b>${o.id}</b></a></td><td>${S.dt(o.created)}</td><td>${o.lines.map(lineText).join("<br>")}</td><td>${esc(o.fulfilment)}</td><td>${esc(o.payment.method)}<br><span class="badge ${/Cleared|Paid/.test(o.payment.status) ? "success" : "warning"}">${esc(o.payment.status)}</span></td><td><span class="badge ${tone(o.status)}">${esc(o.status)}</span></td><td class="num">${fmt(o.total)}</td></tr>`).join("")}
          </tbody></table></div>` : '<div class="card pad">No orders yet. <a href="#/shop">Start shopping</a></div>'}</div>
        <div><h2>My pre-orders</h2>${pre.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Pre-order</th><th>Product</th><th>Quantity</th><th>Requested</th><th>Status</th></tr></thead><tbody>
          ${pre.map((x) => { const p = S.product(x.productId); return `<tr><td><b>${x.id}</b></td><td>${esc(p ? p.name : "")}</td><td>${x.qty} ${perWord(x.per, x.qty)}</td><td>${S.dt(x.created)}</td><td><span class="badge ${tone(x.status)}">${x.status}${x.orderId ? " → " + x.orderId : ""}</span>${x.status === "Pending" ? ` <button class="btn ghost sm" data-cancel-po="${x.id}">Cancel</button>` : ""}</td></tr>`; }).join("")}
          </tbody></table></div>` : '<div class="card pad muted">No pre-orders. When a product is out of stock you can pre-order it from its page.</div>'}</div>
        ${window.YaoAuth && YaoAuth.enabled ? `<div class="card pad"><h3>${icon("lock", 18)} Recent sign-ins</h3><div id="logins" class="small muted">Loading…</div></div>` : ""}
        <div class="acct-grid">
          <form class="card pad stack" id="profile"><h3>${icon("user", 18)} My details</h3>
            <div class="field"><label>Full name</label><input class="input" name="name" required value="${esc(u.name)}"></div>
            <div class="field"><label>Business name</label><input class="input" name="business" value="${esc(u.business || "")}"></div>
            <div class="field"><label>Phone / WhatsApp</label><input class="input" name="phone" value="${esc(u.phone || "")}"></div>
            <div class="field"><label>Default delivery address</label><input class="input" name="address" value="${esc(u.address || "")}"></div>
            <div class="field"><label>Landmark</label><input class="input" name="landmark" value="${esc(u.landmark || "")}"></div>
            <div class="small muted">${YaoMap.has(u) ? icon("pin", 14) + " Delivery pin saved." : "No delivery pin saved yet. You can set one at checkout."}</div>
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
    app.querySelectorAll("[data-cancel-po]").forEach((b) => (b.onclick = async () => { if (!confirm("Cancel pre-order " + b.dataset.cancelPo + "?")) return; b.disabled = true; try { await O.cancelPreOrder(b.dataset.cancelPo, u.id); toast("Pre-order cancelled."); go(); } catch (err) { b.disabled = false; toast(err.message); } }));
    if (notes.some((n) => !n.read)) setTimeout(() => O.markRead(u.id).catch(() => {}), 4000);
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
    const p = S.product(b.dataset.add); if (p) addSheet(p);
  });
  window.addEventListener("hashchange", go);
  window.addEventListener("yao-db", () => renderHeader());
  function live() { // re-draw order and account pages when an order changes (not while the customer is typing)
    const a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
    if (/^(order|account)/.test(route().path) && !document.querySelector(".sheet-back")) go();
  }
  S.ready().then(() => (window.YaoAuth ? YaoAuth.init("website") : null)).then(() => C.sync("website")).then(() => O.sync("website")).then(() => { renderFooter(); go(); O.subscribe(live); });
})();
