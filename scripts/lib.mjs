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
export const nowIso = () => new Date().toLocaleString('sv-SE', { timeZone: IST }).replace(' ', 'T') + '+05:30';

const day = (d) => new Date(String(d).slice(0, 10));
export const days = (a, b) => Math.round((day(b) - day(a)) / 864e5);
export const workdays = (a, b) => { let n = 0; const d = day(a), e = day(b); while (d < e) { d.setDate(d.getDate() + 1); const w = d.getDay(); if (w && w < 6) n++; } return n; };

export function status(t, today) {
  if (t.status === 'shipped') return 'shipped';
  if (t.status === 'blocked') return 'blocked';
  if (t.status === 'stalled' || workdays(t.last_activity, today) >= 3) return 'stalled';
  if (t.status === 'at-risk' || (t.target && days(t.target, today) > 0)) return 'at-risk';
  return 'on-track';
}
