// What she must never look at, and what is hidden from the text before you even see the preview.

// Password managers and key stores: if one of these is the window, she refuses; if one is anywhere on screen,
// she refuses to look at the whole screen (a single window is still fine).
const GUARDED_APPS = [
  /1password/i, /bitwarden/i, /lastpass/i, /dashlane/i, /keepass/i, /enpass/i, /proton pass/i, /nordpass/i,
  /keeper/i, /roboform/i, /^passwords$/i, /keychain access/i, /secrets/i, /authenticator/i, /strongbox/i
];
// browser windows that say they are private
const PRIVATE_TITLE = /\b(private browsing|incognito|inprivate|private window)\b/i;
// pages that are about passwords or payment, whatever the app
const SENSITIVE_TITLE = /\b(sign in|log in|login|password|passcode|2fa|two-factor|verification code|checkout|payment|credit card|bank)\b/i;

function guardedWindow(w) {
  if (GUARDED_APPS.some((r) => r.test(w.owner))) return 'password manager';
  if (PRIVATE_TITLE.test(w.name)) return 'private window';
  if (SENSITIVE_TITLE.test(w.name)) return 'sign-in or payment page';
  return null;
}

function luhn(d) {
  let s = 0, alt = false;
  for (let i = d.length - 1; i >= 0; i--) { let n = +d[i]; if (alt) { n *= 2; if (n > 9) n -= 9; } s += n; alt = !alt; }
  return s % 10 === 0;
}

// Replaces things that look secret with [hidden]. Returns the cleaned text and how many were hidden.
function redact(text) {
  let n = 0;
  const hide = (_m) => { n++; return '[hidden]'; };
  let t = String(text);
  t = t.replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, hide);
  t = t.replace(/\b(sk|pk|rk)-[A-Za-z0-9_-]{16,}\b/g, hide);                          // API keys
  t = t.replace(/\b(ghp|gho|ghs|github_pat|xox[abprs]|AKIA|AIza|ya29)[A-Za-z0-9_\-.]{12,}\b/g, hide);
  t = t.replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, hide);  // JWT
  t = t.replace(/\b(password|passcode|passwd|pwd|secret|token|api[_ -]?key|pin|cvv|cvc)\b\s*[:=]\s*\S+/gi, (m) => { n++; return m.split(/[:=]/)[0] + ': [hidden]'; });
  t = t.replace(/\b(?:\d[ -]?){13,19}\b/g, (m) => { const d = m.replace(/\D/g, ''); return d.length >= 13 && luhn(d) ? hide() + (/\s$/.test(m) ? ' ' : '') : m; });   // card numbers
  t = t.replace(/\b\d{3}-\d{2}-\d{4}\b/g, hide);                                       // US social security
  t = t.replace(/\b[A-Za-z0-9+/_-]{32,}\b/g, (m) => (/\d/.test(m) && /[A-Za-z]/.test(m) ? hide() : m));   // long random-looking strings
  return { text: t, hidden: n };
}

module.exports = { guardedWindow, redact, GUARDED_APPS };
