// Shared helpers: Mattermost API, the data file, dates in IST.
import fs from 'node:fs';

export const DATA = new URL('../data/tasks.json', import.meta.url);
export const load = () => JSON.parse(fs.readFileSync(DATA, 'utf8'));
export const save = (d) => fs.writeFileSync(DATA, JSON.stringify(d, null, 2) + '\n');

const need = (k) => { const v = process.env[k]; if (!v) { console.error(`Missing env ${k}`); process.exit(1); } return v; };

export function mm(cfg) {
  const base = (process.env.MM_URL || cfg.mm_url).replace(/\/$/, '') + '/api/v4';
  const headers = { Authorization: 'Bearer ' + need('MM_TOKEN'), 'Content-Type': 'application/json' };
  const call = async (path, init = {}) => {
    const r = await fetch(base + path, { headers, ...init });
    if (!r.ok) throw new Error(`${r.status} ${init.method || 'GET'} ${path}`);
    return r.json();
  };
  const users = new Map();
  return {
    get: (p) => call(p),
    post: (p, body) => call(p, { method: 'POST', body: JSON.stringify(body) }),
    username: async (id) => {
      if (!users.has(id)) { try { users.set(id, (await call('/users/' + id)).username); } catch { users.set(id, id.slice(0, 6)); } }
      return users.get(id);
    },
  };
}

// IST dates ("2026-12-01") and labels ("Tue 1 Dec")
const IST = 'Asia/Kolkata';
export const istDate = (ms = Date.now()) => new Date(ms).toLocaleDateString('en-CA', { timeZone: IST });
export const istLabel = (ms = Date.now()) => new Date(ms).toLocaleDateString('en-GB', { timeZone: IST, weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
export const nowIso = (ms = Date.now()) => new Date(ms).toLocaleString('sv-SE', { timeZone: IST }).replace(' ', 'T') + '+05:30';

const day = (d) => new Date(String(d).slice(0, 10));
export const days = (a, b) => Math.round((day(b) - day(a)) / 864e5);
export const workdays = (a, b) => { let n = 0; const d = day(a), e = day(b); while (d < e) { d.setDate(d.getDate() + 1); const w = d.getDay(); if (w && w < 6) n++; } return n; };

// --- message text: links and redaction (shared by collect, fetch and check) ---
export const URL_RE = /https?:\/\/[^\s)>\]]+/g;
const NEVER_KEEP = (url) => /meet\.google|zoom\.us|calendar\./.test(url) || /[?&](sig|token|X-Amz)/i.test(url);
export const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.]+/g;
export const PHONE_RE = /(\+?\d[\d\s-]{8,}\d)/g;
export const MONEY_RE = /(₹|rs\.?|inr)\s?[\d,.]+\s?(k|l|lakh|cr)?/gi;

// Work links in a message, labelled. Meet/calendar links and signed URLs are never kept.
export function refsOf(text) {
  const out = [];
  for (const url of text.match(URL_RE) || []) {
    let label = null;
    if (/github\.com\/.+\/pull\/(\d+)/.test(url)) label = 'PR #' + url.match(/pull\/(\d+)/)[1];
    else if (/github\.com\/.+\/issues\/(\d+)/.test(url)) label = 'Issue #' + url.match(/issues\/(\d+)/)[1];
    else if (/github\.(com|io)/.test(url)) label = /product-notes/.test(url) ? 'Product note' : 'GitHub';
    else if (/figma\.com/.test(url)) label = 'Figma';
    else if (/docs\.google\.com\/spreadsheets/.test(url)) label = 'Sheet';
    else if (/docs\.google\.com|drive\.google\.com/.test(url)) label = 'Doc';
    else if (/notion\.(so|site)/.test(url)) label = 'Notion';
    else if (/claude\.ai\/(artifact|code\/artifact)/.test(url)) label = 'Artifact';
    else if (NEVER_KEEP(url)) continue;
    else label = 'Link';
    out.push({ label, url });
  }
  return out;
}
// Removes emails, phone numbers, amounts and never-keep links; keeps the rest of the wording.
// Only the words between links are scrubbed, so long ids inside a link (Figma node ids) stay intact.
export function redact(text) {
  const scrub = (s) => s.replace(EMAIL_RE, '').replace(PHONE_RE, '').replace(MONEY_RE, '');
  let out = '', last = 0;
  for (const m of text.matchAll(URL_RE)) {
    out += scrub(text.slice(last, m.index)) + (NEVER_KEEP(m[0]) ? '' : m[0]);
    last = m.index + m[0].length;
  }
  return out + scrub(text.slice(last));
}
// One plain line for a timeline entry: redacted, no links or markdown, max 140 chars.
export const clean = (text) => redact(text)
  .replace(URL_RE, '')
  .replace(/[*_`>#]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 140);

export function status(t, today) {
  if (t.status === 'shipped') return 'shipped';
  if (t.status === 'blocked') return 'blocked';
  if (t.status === 'stalled' || workdays(t.last_activity, today) >= 3) return 'stalled';
  if (t.status === 'at-risk' || (t.target && days(t.target, today) > 0)) return 'at-risk';
  return 'on-track';
}
