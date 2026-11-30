# 🧠 Internal Scheduler · peakst8 Watchlist

**A crawler for #team-platform.** It goes through every message the team posts in the work channels on Mattermost,
works out which project and task each one belongs to, and keeps the watchlist up to date: every task, owner,
stage, link and gap, in one place. Nobody updates it by hand.

```
Mattermost posts ──► crawler (21:00 IST, daily) ──► data/tasks.json ──► watchlist page
                     daily nudge (10:00 IST) ──► #team-platform: "post your update + link"
```

- **Always current:** it re-reads everything posted since its last run, so no update is missed, even if a run is skipped.
- **Links are proof:** PRs, Figma files and docs in a post show up as buttons on the task.
- **Honest view:** what shipped, what's stuck and who could use a hand, straight from what was actually posted.

| When | Job | What it does |
|---|---|---|
| **10:00 IST**, Mon–Fri | `nudge` | Posts the daily update prompt in #team-platform, with today's watchlist numbers and the link. |
| **21:00 IST**, every day | `collect` | Reads the day's posts from the work channels and updates `data/tasks.json`. The page redeploys. |

Both run on **GitHub Actions**. No server, no laptop.

---

## Set it up (about 20 minutes)

### 1. The repo
- It lives at `peakst8-Basecamp/internal-scheduler` (public). Move or rename it if you prefer.

### 2. Turn on the cron
- The workflow is at `.github/workflows/watchlist.yml`. It starts running once it's pushed to `main`.
  - Pushing a workflow file needs a token with the `workflow` scope (`gh auth refresh -s workflow`).

### 3. Create the Mattermost bot
- Go to System Console → **Integrations → Bot Accounts → Add Bot Account**.
  - Username `watchlist`, display name `🧠 Watchlist`, role **Member**.
- Copy the **access token**. You only see it once.
- Add `@watchlist` to every channel it reads (it posts only in #team-platform):
  - `team-platform`
  - `project-founders-peak`
  - `project-peakst8-festival-2027`
  - `peakst8-festival--operations`
  - `peakst8-passport`
  - `project-pumap3`
  - `marketing--content`
  - `community--event-listing`

### 4. Add the settings to the repo
- Go to repo → **Settings → Secrets and variables → Actions**.

  | Type | Name | Value |
  |---|---|---|
  | Secret | `MM_TOKEN` | the bot token from step 3 |
  | Variable | `MM_URL` | `https://mattermost.ps8.in` |
  | Variable | `NUDGE_CHANNEL_ID` | `pusqgktcqffypmfwaqcbk7w8ch` (#team-platform) |
  | Variable | `WATCHLIST_URL` | `https://watch.ps8.in` |

### 5. Test it
- Go to **Actions → watchlist → Run workflow**.
  - Pick `nudge`. The post shows up in #team-platform. It won't post twice on the same day.
  - Pick `collect`. A `watch: <date>` commit appears with the updated `data/tasks.json`.
- To preview without posting or writing anything:
  ```bash
  node scripts/nudge.mjs --dry
  MM_TOKEN=<token> node scripts/collect.mjs --dry
  ```

### 6. Host the page (team-only)
- Go to Cloudflare → **Workers & Pages → Create → Pages → Connect to Git** and pick this repo.
  - Framework **None**, build command empty, output directory `/`.
  - Custom domain: `watch.ps8.in`.
- Go to Cloudflare **Zero Trust → Access → Applications → Add → Self-hosted**.
  - Domain: `watch.ps8.in`, plus the `*.pages.dev` preview URL.
  - Policy: **Allow** · Include → **Emails ending in** `@peakst8.club`.
  - Login: One-time PIN (and Google, if set up).
- Every `collect` commit redeploys the page in about a minute.

### 7. Switch off the old version
- Ask Arvind to turn off his two Claude scheduled tasks, `team-platform-daily-update` and `peakst8-watchlist-daily`, so nothing posts twice.

---

## How the team posts

| What | How | Example |
|---|---|---|
| New work | Start with the project and one of three tags | `Passport #feature: multi-currency checkout` |
| Daily update | Reply in the 🧠 thread: project, done, next, link | `Festival: slots live · next testing · PR: <link>` |
| Stuck | Start with **Shout:** | `Shout: Passport, stuck on pricing, need Shravan` |
| Move a stage | Add a stage tag | `#building` `#testing` `#shipped` |

- **Tags:** `#feature` something new · `#bug` something broken · `#improve` make it better
- **Stages:** `#requested` → `#note` → `#review` → `#techreview` → `#assigned` → `#building` → `#testing` → `#shipped`
- **Links count as proof:** GitHub PRs, Figma, Google Docs or Sheets, Notion and Claude artifacts show up as buttons on the task.

## How `collect` reads a post

1. **A reply in a thread** goes to the same task as the thread.
2. **A post with a type tag and no matching task** becomes a new task: owner = poster, stage Requested.
3. **A post that names a project** ("Festival: …") goes to the best-matching task in that project, using `keywords`.
4. **Short chatter** ("ok", "lunch?") and posts that name no project are skipped.
5. **Shout:** marks the task *At risk* and adds a gap: *What does X need to get unstuck?*
6. **Cleaned before saving:** amounts, phone numbers and emails are removed. Meet and calendar links and signed URLs are never stored.

## Change things

Everything is in `data/tasks.json`:
- `config.channels`: which channels are read, and each channel's default project.
- `config.aliases`: the words that name each project ("fp", "founders peak", …).
- `team`: the eight people, with emoji and roles.
- `tasks[].keywords`: helps route posts to the right task.

## Files

```
index.html               the page (static, no build)
data/tasks.json          tasks + config: the only file the cron changes
scripts/collect.mjs      21:00 job: Mattermost → tasks.json
scripts/nudge.mjs        10:00 job: daily tracker post
scripts/lib.mjs          shared helpers (API, IST dates, status rules)
.github/workflows/       GitHub Actions workflow (10:00 nudge, 21:00 collect)
claude/                  optional: the same jobs as Claude skills, for richer summaries
```

Questions: 🧭 Arvind (GTM & outreach) · 🛂 Shravan (product & design) · ⚙️ Jithin (runs it).
