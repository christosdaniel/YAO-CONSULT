/* Supabase project that stores the accounts and the sign-in records of both
 * systems. The publishable key is meant to be public: what each visitor can
 * read or write is enforced by row-level security in the database
 * (see supabase/migrations). Remove this block to run the demo fully offline.
 */
window.YAO_SUPABASE = {
  url: "https://nirpiwckaowymxetstzd.supabase.co",
  key: "sb_publishable__jb8O9aXbAit0ZqbBHpTCg_ZJM_PA8k",
  // Where confirmation and password-reset emails send people back to when
  // the page itself was opened from a file or from localhost (those
  // addresses cannot be used in an email link).
  site: {
    website: "https://christosdaniel.github.io/YAO-CONSULT/prototype/website/",
    company: "https://christosdaniel.github.io/YAO-CONSULT/prototype/company/",
  },
};
