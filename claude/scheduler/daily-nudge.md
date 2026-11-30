# Daily nudge (10 AM, weekdays) — posts the watchlist tracker in #team-platform

Scheduled Claude task. Schedule: `0 10 * * 1-5` (Asia/Kolkata).

## Prompt

Post today's watchlist tracker in Mattermost **#team-platform** (https://mattermost.ps8.in, team `peakst8`,
channel id `pusqgktcqffypmfwaqcbk7w8ch`).

1. Read the latest ~15 posts in the channel with the Mattermost connector. If a post from today (Asia/Kolkata)
   already starts with `#### 🧠 Watchlist`, stop: it's already posted.
2. Read `data/tasks.json` from this repo (`git pull --ff-only` first). Count open tasks (status not shipped), tasks
   that could use a hand (stalled = no update for 3+ working days, at risk, or blocked) and tasks shipped in the last
   7 days. Pick the open task with the oldest `last_activity`.
3. Post exactly this, filling the `<…>` parts (date like `Tue 1 Dec`):

```
#### 🧠 Watchlist · Daily Updates · <Day DD Mon>
@channel Reply **in this thread** with your update. It lands on the watchlist at 9 PM 🙌

- **Project · #feature / #bug / #improve**
- ✅ Done · ➡️ Next · 🚧 Blockers (stuck? start with **Shout:**)
- 🔗 The link you're working on: PR, Figma or doc

e.g. `Festival #feature: slots live · next: testing · PR: <link>`

📊 **On the watchlist today:** <open> in flight · <attention> could use a hand · <shipped> shipped this week
👀 Longest since an update: **<task title>** (<owner first names>). Can anyone lend a hand?
🔗 <watchlist URL>
```

4. Post as `systembot` through the channel's incoming webhook if you have a signed-in browser session (never print
   or post the hook id or URL), otherwise with the connector's `create_post`.
5. Post once, nothing else, change no settings. End with one line: posted / skipped (already posted) / failed (why).
