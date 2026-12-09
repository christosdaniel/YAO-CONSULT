/* Sign-in through Supabase Auth, with a record of every sign-in.
 *
 * Load after store.js and call YaoAuth.init("website") or
 * YaoAuth.init("company") before rendering. When Supabase is configured
 * (config.js) this replaces the demo log-in functions of YaoStore:
 *  - accounts and passwords live in Supabase Auth (bcrypt-hashed on the server)
 *  - public.profiles says whether an account is a customer (website) or
 *    staff (company web app) and, for staff, its role
 *  - public.login_events records sign-ins, sign-outs, failed attempts and
 *    password changes, per system
 * Orders, stock and the rest of the demo data stay in the browser. The
 * signed-in account is mirrored into that local data so the rest of the
 * prototype works unchanged.
 *
 * The two systems keep separate sessions (storageKey), and a customer
 * account cannot sign in to the company web app or the other way round.
 */
(function () {
  "use strict";
  const S = window.YaoStore;
  const cfg = window.YAO_SUPABASE;
  const enabled = !!(cfg && cfg.url && cfg.key && window.supabase && localStorage.getItem("yao-auth-mode") !== "local");
  const SESSION_KEYS = { customer: "yao-session-customer", staff: "yao-session-staff" };
  const APP_OF = { customer: "website", staff: "company" };
  let client = null, app = null, kind = null;
  // Sign-in, sign-out and password steps run one after another, so a
  // sign-out that is still finishing can never end the next person's session.
  let queue = Promise.resolve();
  const serial = (fn) => function () { const args = arguments; const run = queue.then(() => fn.apply(null, args)); queue = run.catch(() => {}); return run; };
  const signOutHere = () => client.auth.signOut({ scope: "local" });

  const page = () => location.href.split("#")[0].split("?")[0];
  // Email links must open the live site: a file:// or localhost address
  // only works on the computer that sent it.
  const here = () => (/^https:/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname)) || !(cfg && cfg.site && cfg.site[app]) ? page() : cfg.site[app];
  const ua = () => (navigator.userAgent || "").slice(0, 300);
  const fail = (msg) => { throw new Error(msg); };
  const netMsg = "We cannot reach the sign-in service. Check your internet connection and try again.";
  const check = (res) => { if (res.error) { if (/fetch|network/i.test(res.error.message || "") || res.error.name === "AuthRetryableFetchError") fail(netMsg); fail(res.error.message); } return res.data; };

  // ---------- local mirror ----------
  function mirror(p) {
    const db = S.load(); const email = p.email.toLowerCase();
    let u = db.users.find((x) => x.email === email && x.type === p.kind);
    if (!u) { u = { id: p.id, created: p.created_at || new Date().toISOString() }; db.users.push(u); }
    Object.assign(u, { sbId: p.id, type: p.kind, role: p.role || undefined, email, name: p.name, business: p.business, phone: p.phone, address: p.address, landmark: p.landmark || "", lat: p.lat, lng: p.lng, active: p.active });
    S.save(db); return u;
  }
  function startSession(k, localId) { localStorage.setItem(SESSION_KEYS[k], JSON.stringify({ userId: localId, at: new Date().toISOString() })); }
  function endSession(k) { localStorage.removeItem(SESSION_KEYS[k]); }
  const sbIdOf = (localId) => { const u = S.load().users.find((x) => x.id === localId); return u && (u.sbId || u.id); };

  async function profile(id) { return check(await client.from("profiles").select("*").eq("id", id).maybeSingle()); }
  async function logEvent(event, userId, email) {
    try { await client.from("login_events").insert({ user_id: userId, email, app, event, user_agent: ua() }); } catch (e) { /* never block the user */ }
  }
  async function logFailed(email) { try { await client.rpc("log_failed_login", { p_email: email, p_app: app, p_user_agent: ua() }); } catch (e) { /* ignore */ } }

  // ---------- startup ----------
  async function init(which) {
    app = which; kind = which === "website" ? "customer" : "staff";
    if (!enabled) return { mode: "local" };
    const recovering = /type=recovery/.test(location.hash);
    const fromEmail = /access_token=|error_description=/.test(location.hash);
    const linkError = /error_description=/.test(location.hash) ? (/expired|invalid/i.test(decodeURIComponent(location.hash)) ? "This email link has expired or was already used. Sign in below: if your email is not confirmed yet, you can ask for a new link." : decodeURIComponent((location.hash.match(/error_description=([^&]*)/) || [])[1] || "").replace(/\+/g, " ")) : null;
    client = window.supabase.createClient(cfg.url, cfg.key, { auth: { storageKey: "yao-auth-" + which, flowType: "implicit", detectSessionInUrl: true, persistSession: true, autoRefreshToken: true } });
    let session = null;
    try { session = (await client.auth.getSession()).data.session; } catch (e) { session = null; }
    if (fromEmail) history.replaceState(null, "", page() + (recovering && !linkError ? "#/reset" : linkError ? "#/login" : "#/"));
    if (linkError) sessionStorage.setItem("yao-link-error", linkError);
    client.auth.onAuthStateChange((evt) => { if (evt === "PASSWORD_RECOVERY") location.hash = "#/reset"; });
    if (!session) { endSession(kind); return { mode: "supabase", linkError }; }
    try {
      const p = await profile(session.user.id);
      if (p && p.kind === kind && p.active) { startSession(kind, mirror(p).id); }
      else { await signOutHere(); endSession(kind); }
    } catch (e) { /* offline: keep the local session as it is */ }
    return { mode: "supabase", recovering };
  }

  // ---------- replacements for the demo log-in ----------
  async function login(k, email, password) {
    email = String(email).trim().toLowerCase();
    const res = await client.auth.signInWithPassword({ email, password });
    if (res.error) {
      if (res.error.name === "AuthRetryableFetchError") fail(netMsg);
      await logFailed(email);
      if (/not confirmed/i.test(res.error.message)) { const e = new Error("Please confirm your email first. Open the link we sent to " + email + ". The link works for one hour."); e.unconfirmed = email; throw e; }
      fail("Email or password is incorrect.");
    }
    const p = await profile(res.data.user.id);
    if (!p || p.kind !== k) { await signOutHere(); await logFailed(email); fail("Email or password is incorrect."); }
    if (!p.active) { await signOutHere(); await logFailed(email); fail("This account has been disabled. Please contact the administrator."); }
    await logEvent("sign_in", p.id, email);
    const u = mirror(p); startSession(k, u.id); return u;
  }

  // Send the confirmation email again (the link in it works for one hour).
  async function resendConfirmation(email) {
    check(await client.auth.resend({ type: "signup", email: String(email).trim().toLowerCase(), options: { emailRedirectTo: here() } }));
  }

  async function register(info) {
    if (info.type === "staff") {
      // Admin creating a company account (checked again in the database).
      const id = check(await client.rpc("admin_create_staff", { p_email: info.email, p_password: info.password, p_name: info.name, p_role: info.role, p_phone: info.phone || "" }));
      const p = await profile(id); return mirror(p);
    }
    if ((info.password || "").length < 8) fail("Use at least 8 characters for your password.");
    const email = String(info.email).trim().toLowerCase();
    const res = await client.auth.signUp({ email, password: info.password, options: { emailRedirectTo: here(), data: { name: (info.name || "").trim(), business: (info.business || "").trim(), phone: (info.phone || "").trim(), address: (info.address || "").trim() } } });
    if (res.error) { if (/registered|exists/i.test(res.error.message)) fail("An account with this email already exists."); check(res); }
    if (!res.data.session) {
      const e = new Error("Account created. We sent a confirmation link to " + email + ". Open it, then sign in.");
      e.confirm = true; throw e;
    }
    await signOutHere(); // S.login signs in again and records the sign-in
    return { email };
  }

  function logout(k) {
    endSession(k);
    return serialLogout();
  }
  const serialLogout = serial(async () => {
    try { const { data } = await client.auth.getUser(); const u = data && data.user; if (u) await logEvent("sign_out", u.id, u.email); } catch (e) { /* offline */ }
    await signOutHere();
  });

  async function changePassword(localId, current, next) {
    const local = S.load().users.find((x) => x.id === localId);
    const res = await client.auth.signInWithPassword({ email: local.email, password: current });
    if (res.error) fail(res.error.name === "AuthRetryableFetchError" ? netMsg : "Your current password is not correct.");
    if ((next || "").length < 8) fail("Use at least 8 characters for the new password.");
    check(await client.auth.updateUser({ password: next }));
    await logEvent("password_changed", res.data.user.id, local.email);
  }

  async function requestReset(k, email) {
    email = String(email).trim().toLowerCase();
    check(await client.auth.resetPasswordForEmail(email, { redirectTo: here() }));
    return { email, link: true };
  }
  async function setNewPassword(password) {
    if ((password || "").length < 8) fail("Use at least 8 characters for the new password.");
    const data = check(await client.auth.updateUser({ password }));
    await logEvent("password_changed", data.user.id, data.user.email);
    await signOutHere(); endSession(kind);
  }

  function updateProfile(localId, patch) {
    const u = original.updateProfile(localId, patch);
    const row = {}; ["name", "business", "phone", "address", "landmark", "lat", "lng"].forEach((k) => { if (k in patch) row[k] = u[k]; });
    client.from("profiles").update(row).eq("id", u.sbId || u.id).then(({ error }) => { if (error) console.warn("Profile not saved online:", error.message); });
    return u;
  }

  // ---------- admin (company web app) ----------
  async function listAccounts(k) { return check(await client.from("profiles").select("*").eq("kind", k).order("created_at")); }
  // Every customer account with their last sign-in (admin and staff; checked in the database).
  async function listCustomers() { return check(await client.rpc("list_customers")) || []; }
  async function setActive(sbId, active) {
    check(await client.from("profiles").update({ active }).eq("id", sbId));
    const db = S.load(); const u = db.users.find((x) => (x.sbId || x.id) === sbId); if (u) { u.active = active; S.save(db); }
  }
  async function adminSetPassword(sbId, password) { check(await client.rpc("admin_set_password", { p_user: sbId, p_password: password })); }
  async function loginRecords(opts) {
    let q = client.from("login_events").select("*").order("created_at", { ascending: false }).limit((opts && opts.limit) || 100);
    if (opts && opts.app) q = q.eq("app", opts.app);
    if (opts && opts.event) q = q.eq("event", opts.event);
    if (opts && opts.mine) q = q.eq("user_id", (await client.auth.getUser()).data.user.id);
    return check(await q);
  }

  const original = { updateProfile: S.updateProfile };
  if (enabled) Object.assign(S, { login: serial(login), register: serial(register), logout, changePassword: serial(changePassword), requestReset, updateProfile, authMode: "supabase" });
  else S.authMode = "local";

  window.YaoAuth = { enabled, client: () => client, init, setNewPassword: serial(setNewPassword), listAccounts, setActive, adminSetPassword, loginRecords, listCustomers, sbIdOf, APP_OF, resendConfirmation: serial(resendConfirmation) };
})();
