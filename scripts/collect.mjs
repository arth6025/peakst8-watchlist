// 9 PM job: read new posts from the work channels and fold them into data/tasks.json.
// Usage: MM_TOKEN=… node scripts/collect.mjs [--dry]
import { load, save, mm, istDate, nowIso } from './lib.mjs';

const DRY = process.argv.includes('--dry');
const d = load();
const cfg = d.config;
const api = mm(cfg);
const since = Date.parse(d.updated) || Date.now() - 864e5;
d.threads ||= {};
const teamUsers = (d.team || []).map((x) => x.user);

const TYPES = { '#feature': 'feature', '#bug': 'bug', '#improve': 'improvement', '#improvement': 'improvement' };
const STAGES = { '#requested': 'Requested', '#note': 'Product note', '#review': 'Product review', '#techreview': 'Tech review',
  '#assigned': 'Assigned', '#building': 'Building', '#testing': 'Testing', '#shipped': 'Shipped' };

// --- message parsing ---------------------------------------------------------
const URL_RE = /https?:\/\/[^\s)>\]]+/g;
function refsOf(text) {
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
    else if (/meet\.google|zoom\.us|calendar\./.test(url) || /[?&](sig|token|X-Amz)/i.test(url)) continue; // never keep these
    else label = 'Link';
    out.push({ label, url });
  }
  return out;
}
const clean = (text) => text
  .replace(URL_RE, '')
  .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '')                 // emails
  .replace(/(\+?\d[\d\s-]{8,}\d)/g, '')                    // phone numbers
  .replace(/(₹|rs\.?|inr)\s?[\d,.]+\s?(k|l|lakh|cr)?/gi, '') // money
  .replace(/[*_`>#]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 140);

const lc = (s) => s.toLowerCase();
function projectOf(text) {
  // "Festival: …" / "Shout: Passport, …" → the leading project words
  const m = text.match(/^\s*(?:shout:\s*)?([^:,\n]{2,40})[:,]/i);
  return m ? lc(m[1]) : '';
}
// Returns the workstream a message names, or null if it doesn't name one.
function workstreamOf(text) {
  const t = lc(text), lead = projectOf(text);
  for (const [ws, words] of Object.entries(cfg.aliases)) if (words.some((w) => lead.includes(w))) return ws;
  for (const [ws, words] of Object.entries(cfg.aliases)) if (words.some((w) => new RegExp(`\\b${w}\\b`).test(t))) return ws;
  return null;
}
function taskFor(text, ws) {
  if (!ws) return null; // never guess a task for a message that names no project
  const t = lc(text);
  const open = d.tasks.filter((x) => x.workstream === ws);
  let best = null, score = 0;
  for (const x of d.tasks) {
    const s = (x.keywords || []).filter((k) => t.includes(lc(k))).length * (x.workstream === ws ? 2 : 1);
    if (s > score) { best = x; score = s; }
  }
  if (best) return best;
  // fall back to the most recently active open task in that workstream
  return open.filter((x) => x.status !== 'shipped').sort((a, b) => (a.last_activity < b.last_activity ? 1 : -1))[0] || null;
}

// --- read channels -----------------------------------------------------------
const summary = { added: 0, created: [], moved: [], shouts: 0, unmapped: 0 };
const me = await api.get('/users/me');
for (const ch of cfg.channels) {
  let res;
  try { res = await api.get(`/channels/${ch.id}/posts?since=${since}`); }
  catch (e) { console.warn(`skip ${ch.name}: ${e.message} (is the bot in this channel?)`); continue; }
  const posts = res.order.map((id) => res.posts[id]).filter((p) => !p.type && p.message && p.user_id !== me.id && p.create_at > since)
    .sort((a, b) => a.create_at - b.create_at);

  for (const p of posts) {
    const text = p.message.trim();
    const who = await api.username(p.user_id);
    const tags = (text.match(/#[a-z]+/gi) || []).map(lc);
    const shout = /^\s*shout:/i.test(text);
    let task = (p.root_id && d.tasks.find((x) => x.id === d.threads[p.root_id])) || null;
    const named = workstreamOf(text);
    const ws = named || ch.workstream;
    if (!p.root_id && text.length < 15 && !URL_RE.test(text)) continue; // "ok", "lunch?", "👍"
    URL_RE.lastIndex = 0;
    const newType = tags.map((x) => TYPES[x]).find(Boolean);

    if (!task && newType) {
      const id = 'PS-' + String(Math.max(...d.tasks.map((x) => +x.id.slice(3))) + 1).padStart(2, '0');
      task = { id, title: clean(text.replace(/^\s*[^:]{2,40}:\s*/, '')).slice(0, 90) || 'New task', type: newType, workstream: ws,
        owners: [who], reviewers: [ws === 'gtm' || ws === 'circle' || ws === 'clubs' ? 'arth' : 'shravan'], stage: 'Requested',
        status: 'on-track', requested: istDate(p.create_at), target: null, shipped: null, product_note: null,
        last_activity: istDate(p.create_at), next: 'Write the product note and get it reviewed.', keywords: [], links: [],
        gaps: [{ q: 'Is there a product note for this?', fix: `${who} drafts one in the product-notes repo.` }], timeline: [] };
      d.tasks.push(task); summary.created.push(`${id} ${task.title}`);
    }
    if (!task) task = taskFor(text, named);
    if (!task) { summary.unmapped++; continue; }
    if (task.timeline.some((e) => e.link === p.id)) continue;
    d.threads[p.root_id || p.id] = task.id;

    const refs = refsOf(text);
    const stage = tags.map((x) => STAGES[x]).find(Boolean) || (/\b(shipped|is live|went live|deployed to prod)\b/i.test(text) && task.stage === 'Testing' ? 'Shipped' : null);
    const flag = shout ? 'gap' : stage === 'Shipped' ? 'done' : undefined;
    task.timeline.push({ date: istDate(p.create_at), who, text: clean(text) || '(link shared)', link: p.id, ...(refs.length && { refs }), ...(flag && { flag }) });
    task.last_activity = istDate(p.create_at);
    if (!task.owners.includes(who) && teamUsers.includes(who)) task.owners.push(who);
    summary.added++;

    for (const r of refs) {
      if (r.label === 'Product note' && !task.product_note) { task.product_note = r.url; task.gaps = (task.gaps || []).filter((g) => !/product note/i.test(g.q || g)); }
      const kind = r.label.replace(/ #\d+$/, '');
      task.links = [...(task.links || []).filter((l) => l.label.replace(/ #\d+$/, '') !== kind), r];
    }
    if (stage && stage !== task.stage) { summary.moved.push(`${task.id}: ${task.stage} → ${stage}`); task.stage = stage; }
    if (stage === 'Shipped') { task.status = 'shipped'; task.shipped = istDate(p.create_at); }
    else if (stage && task.status === 'shipped') { task.status = 'on-track'; task.shipped = null; }
    if (shout) {
      summary.shouts++;
      task.status = 'at-risk';
      const ask = clean(text.replace(/^\s*shout:\s*/i, ''));
      task.gaps = [...(task.gaps || []), { q: `What does ${who} need to get unstuck on "${task.title}"?`, fix: ask }];
    } else if (task.status === 'stalled') task.status = 'on-track';
  }
}

d.updated = nowIso();
if (DRY) console.log(JSON.stringify(summary, null, 2));
else { save(d); console.log(`watchlist: +${summary.added} updates, ${summary.created.length} new, ${summary.moved.length} moved, ${summary.shouts} shouts, ${summary.unmapped} unmapped`); }
