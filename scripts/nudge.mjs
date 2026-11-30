// 10 AM job: post the daily watchlist tracker in #team-platform.
// Usage: MM_TOKEN=… node scripts/nudge.mjs [--dry]
import { load, mm, istDate, istLabel, status, workdays } from './lib.mjs';

const DRY = process.argv.includes('--dry');
const d = load();
const cfg = d.config;
const today = istDate();
const MARK = '#### 🧠 Watchlist';

const open = d.tasks.filter((t) => status(t, today) !== 'shipped');
const hand = open.filter((t) => ['stalled', 'at-risk', 'blocked'].includes(status(t, today)));
const shipped = d.tasks.filter((t) => t.shipped && workdays(t.shipped, today) <= 5);
const quiet = [...open].sort((a, b) => (a.last_activity > b.last_activity ? 1 : -1))[0];
const names = (t) => t.owners.map((u) => d.people[u] || u).join(', ');
const link = process.env.WATCHLIST_URL || cfg.watchlist_url;

const message = [
  `${MARK} · Daily Updates · ${istLabel()}`,
  `@channel Reply **in this thread** with your update. It lands on the watchlist at 9 PM 🙌`,
  ``,
  `- **Project · #feature / #bug / #improve**`,
  `- ✅ Done · ➡️ Next · 🚧 Blockers (stuck? start with **Shout:**)`,
  `- 🔗 The link you're working on: PR, Figma or doc`,
  ``,
  'e.g. `Festival #feature: slots live · next: testing · PR: <link>`',
  ``,
  `📊 **On the watchlist today:** ${open.length} in flight · ${hand.length} could use a hand · ${shipped.length} shipped this week`,
  quiet ? `👀 Longest since an update: **${quiet.title}** (${names(quiet)}). Can anyone lend a hand?` : null,
  link ? `🔗 ${link}` : null,
].filter((l) => l !== null).join('\n');

if (DRY) { console.log(message); process.exit(0); }

const api = mm(cfg);
const channel = process.env.NUDGE_CHANNEL_ID || cfg.nudge_channel;
const recent = await api.get(`/channels/${channel}/posts?per_page=30`);
const already = recent.order.some((id) => { const p = recent.posts[id]; return p.message.startsWith(MARK) && istDate(p.create_at) === today; });
if (already) { console.log('skipped: already posted today'); process.exit(0); }
await api.post('/posts', { channel_id: channel, message });
console.log('posted the daily nudge');
