# peakst8 Watchlist

One page that shows every piece of work the team is building: what it is, who owns it, which stage it's at,
when it was asked for, and where it's stuck. It is rebuilt from Mattermost every day at 9 PM, so nobody has
to update it by hand, and nobody gets caught off guard on launch day.

Built for the **platform team**: Arvind, Shravan, Hansel, Jithin, Jijin, Shoumik, Mahiyar, and Rohit (Yoska,
backend support). Visible only to people signed in with a **@peakst8.club** email (Cloudflare Access).

## What's in it

- **Workstreams:** Club onboarding, peakst8 Circle, peakst8 passport (business objectives); GTM & community and
  Platform & infra (horizontals); peakst8 Festival and Founders Peak (servicing).
- **Every task** belongs to a project (passport, Festival, Founders Peak…) and has a type (feature / bug / improvement), owners, reviewers, a stage, a status,
  dates, the next action, its gaps and a timeline where each line links back to the Mattermost message.
- **Views:** by workstream, by team member (all eight listed, with what each has open and what needs
  attention, including anyone with nothing tracked), and a pipeline board by stage.
- **Top numbers:** in flight, shipped, at risk, stalled (3+ days without an update), blocked, no product note.

## How work moves

| Stage | Done when |
|---|---|
| Requested | Someone asks for it in Mattermost. |
| Product note | A note exists in [product-notes](https://github.com/peakst8-Basecamp/product-notes). |
| Product review | Arvind or Shravan has reviewed it. |
| Tech review | An engineer has looked at the approach. |
| Assigned | An engineer owns it. |
| Building | Work has started (branch, PR, staging). |
| Testing | Test results are posted. |
| Shipped | It's live **and** announced in the channel. |

## How to talk so it tracks you

- Start a request with `#feature`, `#bug` or `#improve`. It becomes a task with the next ID.
- Start every update with the project name: `Festival: slots added, testing tomorrow`.
- Post test results and the go-live announcement in the channel. Without them, it isn't shipped.

## Run it (two scheduled Claude tasks)

| When | Task | What it does |
|---|---|---|
| 10 AM, weekdays | [`scheduler/daily-nudge.md`](scheduler/daily-nudge.md) | Posts the watchlist tracker in #team-platform: what to post, today's numbers, the longest-quiet task, the link. |
| 9 PM, every day | [`scheduler/watchlist-update.md`](scheduler/watchlist-update.md) | Reads the day's work channels, updates `data/tasks.json`, pushes. The page redeploys. |

Setup on the machine that runs them (Claude desktop app, Code tab):

1. Clone this repo and install the skill: `cp skill/SKILL.md ~/.claude/skills/peakst8-watch/SKILL.md`.
2. Connect the **Mattermost** connector (`https://mattermost.ps8.in/plugins/mattermost-ai/mcp-server/mcp`), signed in
   as a team member who is in the work channels.
3. Create the two scheduled tasks from the prompts in `scheduler/` (Claude → Scheduled → New task, or ask Claude
   "create a scheduled task from scheduler/daily-nudge.md").
4. Give the machine push access to this repo.

Only one machine should run them, so the nudge isn't posted twice.

## Files

```
index.html        the page (static, no build step)
data/tasks.json   all tasks — the only thing the daily run changes
skill/SKILL.md    the Claude skill that does the daily update (installed at ~/.claude/skills/peakst8-watch)
scheduler/        the two scheduled-task prompts: 10 AM nudge, 9 PM update
DEPLOY.md         Cloudflare Pages + Access setup (team-only link)
```

Run locally: `python3 -m http.server 8080` in this folder, then open http://localhost:8080.
