// 9 PM job, step 1: read every new post in the work channels and write them, redacted, to inbox/posts.json
// for Claude to fold into data/tasks.json. Writes nothing else. Usage: MM_TOKEN=… node scripts/fetch.mjs
import fs from 'node:fs';
import { load, mm, nowIso, refsOf, redact } from './lib.mjs';

const startedAt = Date.now();
const d = load();
const cfg = d.config;
const api = mm(cfg);
const since = Date.parse(d.updated) || startedAt - 864e5;
const me = await api.get('/users/me');

const IST = (ms) => new Date(ms).toLocaleString('sv-SE', { timeZone: 'Asia/Kolkata' }).slice(0, 16);
const posts = [], seen = new Set(), skipped = [];
// Posts already on a task, so moving `updated` back (or a post at the edge of a run) never records one twice.
const recorded = new Set(d.tasks.flatMap((t) => (t.timeline || []).map((e) => e.link)));
const roots = new Map(); // root post id → short text, for replies whose thread started before `since`

for (const ch of cfg.channels) {
  let res;
  try { res = await api.get(`/channels/${ch.id}/posts?since=${since}`); }
  catch (e) { skipped.push(ch.name); console.warn(`skip ${ch.name}: ${e.message} (is the bot in this channel?)`); continue; }
  for (const id of res.order) {
    const p = res.posts[id];
    // Posts made after this run started are left for the next run (it starts reading at `until` = startedAt).
    if (p.type || !p.message?.trim() || p.user_id === me.id || p.create_at <= since || p.create_at > startedAt
      || seen.has(p.id) || recorded.has(p.id)) continue;
    seen.add(p.id);
    posts.push({
      id: p.id,
      root_id: p.root_id || null,
      channel: ch.name,
      channel_project: ch.workstream,
      who: await api.username(p.user_id),
      when: IST(p.create_at),
      text: redact(p.message.trim()).slice(0, 2000),
      refs: refsOf(p.message),
      thread_task: (p.root_id && d.threads?.[p.root_id]) || null,
      _at: p.create_at,
    });
  }
}

// Give Claude the opening post of each older thread so a bare reply ("done, PR up") has its context.
for (const p of posts) {
  if (!p.root_id || seen.has(p.root_id) || roots.has(p.root_id)) continue;
  try { const r = await api.get('/posts/' + p.root_id); roots.set(p.root_id, redact(r.message || '').slice(0, 400)); }
  catch { roots.set(p.root_id, null); }
}
for (const p of posts) if (p.root_id && roots.get(p.root_id)) p.thread_start = roots.get(p.root_id);

posts.sort((a, b) => a._at - b._at).forEach((p) => delete p._at);
fs.mkdirSync(new URL('../inbox/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../inbox/posts.json', import.meta.url), JSON.stringify({
  since: d.updated, until: nowIso(startedAt), channels_skipped: skipped, posts,
}, null, 2) + '\n');

console.log(`fetch: ${posts.length} new posts from ${cfg.channels.length - skipped.length}/${cfg.channels.length} channels`);
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `count=${posts.length}\n`);
