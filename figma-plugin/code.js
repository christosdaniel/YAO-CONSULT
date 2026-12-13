(async () => { try {
const PAGE = await figma.getNodeByIdAsync('0:1'); await figma.setCurrentPageAsync(PAGE);
const DB = await figma.getImageByHash('9e539d04a26b0e76557d41a7e505014e5c99c8d7').getBytesAsync();
function utf8(b) { let s = '', o = []; for (let i = 0; i < b.length;) { let c = b[i++]; if (c >= 0xf0) c = ((c & 7) << 18) | ((b[i++] & 63) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63); else if (c >= 0xe0) c = ((c & 15) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63); else if (c >= 0xc0) c = ((c & 31) << 6) | (b[i++] & 63); o.push(c); if (o.length > 4000) { s += String.fromCodePoint(...o); o = []; } } return s + String.fromCodePoint(...o); }
let D; for (let i = 8; i < DB.length;) { const len = ((DB[i] << 24) | (DB[i + 1] << 16) | (DB[i + 2] << 8) | DB[i + 3]) >>> 0; if (String.fromCharCode(DB[i + 4], DB[i + 5], DB[i + 6], DB[i + 7]) === 'yaDt') D = JSON.parse(utf8(DB.subarray(i + 8, i + 8 + len))); i += 12 + len; }
const HS = { photo_50: '58eef2f24b16e2442d30dffae98a6c2fdb44b534', photo_58: '23b69738ccce27f7ed9f407b71068aa7349a6662', photo_9: 'e73bd0f015ff384a03611e4f36c75c4f4b70ca2d', photo_38: 'fa63c5672a8ace5bfb00e4045af5bb47f1d0114a', photo_13: '6e897668fdc4f3bd9066a177be7f383c85b57d39', photo_33: '86edc3663f1af3330be534ddb30cb4790d609878', photo_42: '98cbda7fa06dd8e292c56c1b08e7016458e30651', logo: '79a5269e98a9e3607a9c3885a0c856206a6dcba3', photo_57: 'f3493f0f304ae343f9c7afdefd4fb16ae1f24143', photo_45: '817d72a1e2862fd49a06b941831f8f7b0ed37ae4', photo_12: 'e68063cfd3541a2769b4abe48d4128d1b523238f', photo_17: 'bbabfb3fb43f4e47faa92bc66c66cbb2fa68297e', photo_4: 'c423974ce57ad58660c9c250d57707adab7d052a', photo_32: '6b0733245e5cee13174b86851fafa2bbc1c9f94e', photo_39: '93539f1f38d736ac366c8ec73b7f40e50fa24c56', photo_53: '4d7ee284d7373d979e91f7277c429632ecbcc839', photo_64: 'b157e158312de11bfc8240c9c025a336afd09023', photo_46: '799f7763042f40fc25742c3e3f1b7a48e8cc6c76', photo_51: 'ad895f13227ea318965bc6bb829a79531a34c409', photo_14: '43b27688cdae3fca916db5d0520f5f407d7ac10e', photo_19: 'c5d87f939ef708e811e4633dcb0b33b0c667128c', photo_31: '1787f07e7e960a1c3edb4a48023cf324ebb4c329', photo_52: '722e5a4363739358857fbd5d55b70ce3ab6c36ca', photo_65: '1207e96f5ddad669869058de43bfb1969b46f837', photo_66: '60123e60d1a0bce434bf1b06739de27088a3e80f', photo_68: '4132b915756818b494edbf1a39507b8f58075f17', photo_69: '990d60d7f210685220f66252c46f394c6bcf0cc3', photo_70: '442e5859677d7f24957811cd26f394cbe1587875', photo_72: '462934e6d443140b5f7d25145952a9e9b180e2bc', photo_73: '3f8c70534d872713b907e1564e08963ea54270d2', photo_74: '4a0aa7528085bcd628facefba06dbe52c403d040', photo_75: 'b0b763f8198cccb1a2e8fb15a7e58b23d0258700', photo_76: 'cd57c8872d2e73bf415fd92ed38409145f2dd92b', photo_77: '3d5389650ebd264d009a4df3be7f74b9b7b9fded', photo_78: '1cab989612d1d748fe5c6ab3666caaa3db23f0a1', photo_79: '7c7303cf09412f24c1e2d8c3d0538c993448c5e0' };
const CODES = ['C01', 'C02', 'C03', 'C04', 'C05', 'C06', 'C07', 'C08', 'C09', 'C10', 'C11', 'C12', 'C13', 'C14', 'C15'];
const TITLE = { C01: 'Sign in', C02: 'Create account', C03: 'Forgot password', C04: 'Home', C05: 'Shop', C06: 'Product · carton', C07: 'Product · bottle', C08: 'Product · out of stock', C09: 'Cart', C10: 'Checkout · pickup', C11: 'Order tracking', C12: 'My account', C13: 'Help & contact', C14: 'Checkout · delivery', C15: 'Order placed' };
const DEV = { d: 'Desktop', m: 'Phone' };
const CATS = Object.keys(D.cats); const KC = (cat) => 'K' + String(CATS.indexOf(cat) + 1).padStart(2, '0');
const SN = (c, dv) => c[0] === 'K' ? `${c} · Category · ${CATS[+c.slice(1) - 1]} · ${DEV[dv]}` : c[0] === 'P' ? `${c} · ${D.prod[c].name} · ${DEV[dv]}` : `${c} · ${TITLE[c]} · ${DEV[dv]}`;
const SHN = (pid, per, dv) => `Sheet · ${pid} · ${per} · ${DEV[dv]}`;
const TON = (pid, per, dv) => `Toast · ${pid} · ${per} · ${DEV[dv]}`;
const byName = new Map(); for (const n of PAGE.children) byName.set(n.name, n);
const rgb = (h) => ({ r: parseInt(h.slice(1, 3), 16) / 255, g: parseInt(h.slice(3, 5), 16) / 255, b: parseInt(h.slice(5, 7), 16) / 255 });
const paint = (c) => (Array.isArray(c) ? { type: 'SOLID', color: rgb(c[0]), opacity: c[1] } : { type: 'SOLID', color: rgb(c) });
const rgba = (c) => (Array.isArray(c) ? { ...rgb(c[0]), a: c[1] } : { ...rgb(c), a: 1 });
const FONTS = { I400: ['Inter', 'Regular'], I500: ['Inter', 'Medium'], I600: ['Inter', 'Semi Bold'], I700: ['Inter', 'Bold'], I800: ['Inter', 'Extra Bold'], P600: ['Poppins', 'SemiBold'], P700: ['Poppins', 'Bold'] };
const FN = {}; for (const [k, [family, style]] of Object.entries(FONTS)) { try { await figma.loadFontAsync({ family, style }); FN[k] = { family, style }; } catch (e) {} }
const font = (ff, fw) => FN[ff + fw] || FN[ff + (fw >= 650 ? 700 : 600)] || FN['I' + (fw >= 650 ? 700 : fw >= 550 ? 600 : fw >= 450 ? 500 : 400)];
const ICONS = {}; { const f = byName.get('Icons · customer site'); if (f) for (const c of f.children) ICONS[c.name.slice(4)] = c; }
const MAP = await figma.getNodeByIdAsync('35:2679');
const ALIGN = { c: 'CENTER', r: 'RIGHT', e: 'RIGHT', j: 'JUSTIFIED' };
function draw(parent, a, ctx) {
  const t = a[0]; let n;
  if (t === 0) {
    const st = ctx.FS[a[5]];
    n = figma.createFrame(); n.name = st.n || 'div'; n.resize(Math.max(a[3], 1), Math.max(a[4], 1)); n.clipsContent = !!st.cl;
    const fills = []; if (st.bg) fills.push(paint(st.bg));
    if (st.gr && st.gr.length > 1) fills.push({ type: 'GRADIENT_LINEAR', gradientTransform: [[0.34, 0.94, -0.14], [-0.94, 0.34, 0.8]], gradientStops: st.gr.map((c, i) => ({ position: i / (st.gr.length - 1), color: rgba(c) })) });
    n.fills = fills;
    if (st.b) { n.strokes = [paint(st.b[0])]; n.strokeAlign = 'INSIDE'; if (Array.isArray(st.b[1])) { n.strokeTopWeight = st.b[1][0]; n.strokeRightWeight = st.b[1][1]; n.strokeBottomWeight = st.b[1][2]; n.strokeLeftWeight = st.b[1][3]; } else n.strokeWeight = st.b[1]; }
    if (st.r) { if (Array.isArray(st.r)) { n.topLeftRadius = st.r[0]; n.topRightRadius = st.r[1]; n.bottomRightRadius = st.r[2]; n.bottomLeftRadius = st.r[3]; } else n.cornerRadius = st.r; }
    if (st.sh) n.effects = [{ type: 'DROP_SHADOW', color: rgba(st.sh[0]), offset: { x: st.sh[1], y: st.sh[2] }, radius: st.sh[3], spread: st.sh[4] || 0, visible: true, blendMode: 'NORMAL' }];
    if (st.op !== undefined) n.opacity = st.op;
    if (st.chk) { if (st.rad) { const e = figma.createEllipse(); const s = Math.round(a[3] * 0.4); e.resize(s, s); e.fills = [paint('#ffffff')]; n.appendChild(e); e.x = (a[3] - s) / 2; e.y = (a[4] - s) / 2; } else { const k = figma.createText(); k.fontName = FN.I700; k.characters = '✓'; k.fontSize = Math.round(a[4] * 0.75); k.fills = [paint('#ffffff')]; k.textAutoResize = 'NONE'; k.resize(a[3], a[4]); k.textAlignHorizontal = 'CENTER'; k.textAlignVertical = 'CENTER'; n.appendChild(k); } }
    parent.appendChild(n); n.x = a[1]; n.y = a[2];
    if (a[6]) ctx.links.push([n, ctx.LN[a[6] - 1]]);
    for (const c of a[7] || []) draw(n, c, ctx);
    if (st.n === 'offer') { let at = 0; n.children.forEach((c, i) => { if (c.type === 'RECTANGLE') at = i + 1; }); const g = figma.createRectangle(); g.name = 'shade'; g.resize(a[3], a[4]); g.fills = [{ type: 'GRADIENT_LINEAR', gradientTransform: [[0, 1, 0], [-1, 0, 1]], gradientStops: [{ position: 0.3, color: { r: 4 / 255, g: 0, b: 90 / 255, a: 0 } }, { position: 1, color: { r: 4 / 255, g: 0, b: 90 / 255, a: 0.92 } }] }]; n.insertChild(at, g); }
    return n;
  }
  if (t === 1) {
    const s = ctx.TS[a[5]];
    n = figma.createText(); n.fontName = font(s[0], s[1]); n.characters = a[6]; n.fontSize = s[2]; n.lineHeight = { unit: 'PIXELS', value: s[4] };
    if (s[5]) n.letterSpacing = { unit: 'PIXELS', value: s[5] }; if (s[6]) n.textDecoration = s[6] === 'S' ? 'STRIKETHROUGH' : 'UNDERLINE';
    n.fills = [paint(s[3])]; n.name = a[6].slice(0, 40);
    if ((a[7] || 1) > 1) { n.textAutoResize = 'HEIGHT'; n.resize(a[3] + 4, a[4]); n.textAlignHorizontal = ALIGN[a[8]] || 'LEFT'; } else n.textAutoResize = 'WIDTH_AND_HEIGHT';
  } else if (t === 2) {
    n = figma.createRectangle(); n.name = a[5]; n.resize(Math.max(a[3], 1), Math.max(a[4], 1)); n.fills = [{ type: 'IMAGE', imageHash: HS[a[5]], scaleMode: a[6] ? 'FIT' : 'FILL' }]; if (a[7]) n.cornerRadius = a[7];
  } else if (t === 3) {
    n = ICONS[a[5]].createInstance(); if (Math.abs(n.width - a[3]) > 0.5 || Math.abs(n.height - a[4]) > 0.5) n.resize(Math.max(a[3], 1), Math.max(a[4], 1));
  } else {
    n = MAP.type === 'COMPONENT' ? MAP.createInstance() : MAP.clone(); n.resize(a[3], a[4]);
  }
  parent.appendChild(n); n.x = a[1]; n.y = a[2];
  return n;
}
const NAV = (n) => n && { type: 'NODE', destinationId: n.id, navigation: 'NAVIGATE', transition: null, resetScrollPosition: true };
const OV = (n, kind) => n && { type: 'NODE', destinationId: n.id, navigation: kind || 'OVERLAY', transition: null };
function target(l, code, dv) {
  const scr = (c) => NAV(byName.get(SN(c, dv)));
  if (/^(tel:|mailto:|https?:)/.test(l)) return { type: 'URL', url: l };
  if (l.startsWith('#/')) {
    const p = l.slice(2).split('?')[0];
    const m = { login: 'C01', register: 'C02', forgot: 'C03', '': 'C04', shop: 'C05', cart: 'C09', checkout: 'C10', account: 'C12', contact: 'C13' };
    if (p === 'shop') { const c = decodeURIComponent(((l.match(/[?&]cat=([^&]*)/) || [])[1] || '').replace(/\+/g, ' ')); if (c && CATS.includes(c)) return scr(KC(c)); }
    if (p in m) return scr(m[p]);
    if (p.startsWith('product/')) { const id = p.slice(8); if (D.prod[id]) return scr(id); if (id === 'P230') return scr('C08'); return scr('C06'); }
    if (p.startsWith('order/YC-1845')) return scr('C15'); if (p.startsWith('order/')) return scr('C11');
    return null;
  }
  if (l.startsWith('add:')) { const pid = l.slice(4); return OV(byName.get(SHN(pid, D.sheets[pid] && D.sheets[pid].carton === null ? 'single' : 'carton', dv))); }
  if (code[0] === 'P' && l === 'per:bottle') return D.sheets[code] && D.sheets[code].bottle ? OV(byName.get(SHN(code, 'bottle', dv))) : null;
  if (code[0] === 'P' && l.startsWith('btn:add:')) return OV(byName.get(TON(code, 'carton', dv)));
  if (l === 'per:bottle') return code === 'C06' ? scr('C07') : null;
  if (l === 'per:carton') return code === 'C07' ? scr('C06') : null;
  if (l.startsWith('btn:add:')) return OV(byName.get(TON('P216', code === 'C07' ? 'bottle' : 'carton', dv)));
  const b = { 'btn:buy': 'C10', 'btn:preorder': 'C12', 'btn:place': 'C15', 'btn:logout': 'C01', 'btn::Sign in': 'C04', 'btn::Create account': 'C04', 'btn::Send reset code': 'C01', 'radio:f:Delivery': 'C14', 'radio:f:Pickup': 'C10' };
  const k = Object.keys(b).find((k) => l === k || l.startsWith(k + ':'));
  return k ? scr(b[k]) : null;
}
const ERR = [];
function msg(l, code) {
  if (l.startsWith('btn:fill:')) return 'Demo details filled in. Press Sign in.';
  if (/^btn:(minus|plus):/.test(l) || l === 'btn::−' || l === 'btn::+') return 'Quantity updated';
  if (l === 'btn::Remove') return 'Removed from cart';
  if (l.startsWith('radio:m:')) return 'Payment method: ' + l.slice(8);
  if (l === 'btn::Cancel') return 'Pre-order cancelled.';
  if (l === 'btn::Save details') return 'Your details have been saved.';
  if (l === 'btn::Change password') return 'Password changed.';
  if (l.startsWith('btn:gps:')) return 'Location found.';
  if (l.startsWith('btn:find:')) return 'Address found on the map.';
  if (l.startsWith('btn:cancel-order:')) return 'Order YC-1845 cancelled.';
  if (code === 'C08' && l.startsWith('per:')) return 'Pre-order by the ' + l.slice(4);
  return null;
}
let GT = 0;
async function msgToast(text, dv) {
  const name = `Toast · msg · ${text} · ${DEV[dv]}`; let f = byName.get(name); if (f) return f;
  const W = dv === 'd' ? 1440 : 390, VH = dv === 'd' ? 900 : 844;
  f = figma.createFrame(); f.name = name; f.resize(W, VH); PAGE.appendChild(f); f.fills = []; f.clipsContent = true;
  const i = PAGE.children.filter((n) => n.name.startsWith('Toast · msg · ') && n.name.endsWith(DEV[dv])).length - 1;
  f.x = (i % 16) * (W + 100); f.y = (dv === 'd' ? -14000 : -18000) - Math.floor(i / 16) * (VH + 100);
  const pill = figma.createAutoLayout('HORIZONTAL', { name: 'toast' }); pill.paddingLeft = pill.paddingRight = 20; pill.paddingTop = pill.paddingBottom = 12; pill.cornerRadius = 10; pill.fills = [paint('#14142b')];
  pill.effects = [{ type: 'DROP_SHADOW', color: { r: 6 / 255, g: 0, b: 128 / 255, a: 0.1 }, offset: { x: 0, y: 12 }, radius: 32, spread: 0, visible: true, blendMode: 'NORMAL' }];
  const tx = figma.createText(); tx.fontName = FN.I400; tx.fontSize = 14; tx.lineHeight = { unit: 'PIXELS', value: 21 }; tx.fills = [paint('#ffffff')]; tx.characters = text;
  pill.appendChild(tx); f.appendChild(pill); pill.x = Math.round((W - pill.width) / 2); pill.y = VH - (dv === 'd' ? 24 : 150) - pill.height;
  await f.setReactionsAsync([{ trigger: { type: 'AFTER_TIMEOUT', timeout: 2.6 }, actions: [{ type: 'CLOSE' }] }, { trigger: { type: 'ON_CLICK' }, actions: [{ type: 'CLOSE' }] }]);
  byName.set(name, f); GT++; return f;
}
async function wire(links, code, dv, self, top) { let w = 0; for (const [n, l] of links) { let act = target(l, code, dv);
    if (act && act.destinationId === self) act = { type: 'NODE', destinationId: top.id, navigation: 'SCROLL_TO', transition: null };
    if (!act) { const m = msg(l, code); if (m) act = OV(await msgToast(m, dv)); }
    if (act) { try { await n.setReactionsAsync([{ trigger: { type: 'ON_CLICK' }, actions: [act] }]); w++; } catch (e) { ERR.push(code + dv + ' ' + l + ' ' + String(e).slice(0, 80)); } } } return w; }
async function renderScreen(key) {
  const dv = key.slice(-1), code = key.slice(0, -1), S = D.screens[key];
  const f = byName.get(SN(code, dv)); for (const c of [...f.children]) c.remove();
  f.fills = [paint(S.bg)];
  const ctx = { FS: S.FS, TS: S.TS, LN: S.LN, links: [] };
  for (const a of S.body) draw(f, a, ctx);
  for (const a of S.fixed) draw(f, a, ctx);
  f.numberOfFixedChildren = S.fixed.length;
  const w = await wire(ctx.links, code, dv, f.id, f.children[0]);
  return [key, f.id, f.children.length, ctx.links.length, w];
}

figma.notify('Building category and product screens… this takes a minute');
{ const ic = byName.get('Icons · customer site'); let y = 0; for (const c of ic.children) if (!/^ico\/(5[89]|6\d)$/.test(c.name)) y = Math.max(y, c.y + c.height); let ix = 20;
  for (let i = D.svgNew; i < 64; i++) { const old = ic.children.find((c) => c.name === 'ico/' + i); if (old) old.remove(); delete ICONS[i]; }
  for (let i = D.svgNew; i < D.svgs.length; i++) { const comp = figma.createComponentFromNode(figma.createNodeFromSvg(D.svgs[i])); comp.name = 'ico/' + i; ic.appendChild(comp); comp.x = ix; comp.y = y + 20; ix += comp.width + 20; ICONS[i] = comp; } }
const ALL = []; CATS.forEach((c, i) => ALL.push('K' + String(i + 1).padStart(2, '0'))); ALL.push(...Object.keys(D.prod)); ALL.push(...CODES);
let done = 0; for (const k of ALL) for (const dv of ['d', 'm']) { await renderScreen(k + dv); done++; }
PAGE.flowStartingPoints = PAGE.flowStartingPoints.filter((f) => !/^Flow \d+$/.test(f.name));
figma.closePlugin('Done: ' + done + ' screens drawn' + (ERR.length ? ', ' + ERR.length + ' links skipped' : ''));

} catch (e) { figma.closePlugin('Failed: ' + e); } })();
