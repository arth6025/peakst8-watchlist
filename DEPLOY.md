# Deploy: team-only link

GitHub Pages can't limit viewers to an email domain, so the repo stays **private** and the page is served by
Cloudflare Pages behind Cloudflare Access. peakst8.club and ps8.in already run on Cloudflare. Access is free for up
to 50 users. One-time setup, about 15 minutes, by whoever admins the Cloudflare account.

## 1. Cloudflare Pages

1. Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git**.
2. Pick the private repo **peakst8-watchlist** (authorise the Cloudflare GitHub app for it).
3. Build settings: framework **None**, build command *(empty)*, output directory `/`. Deploy.
4. **Custom domains → Set up a domain:** `watch.ps8.in`.

Every push to `main` (the daily run) redeploys in about a minute.

## 2. Cloudflare Access (only @peakst8.club)

1. **Zero Trust → Access → Applications → Add → Self-hosted.**
2. Application domain: `watch.ps8.in`. Also add the `*.peakst8-watchlist.pages.dev` preview domain so the raw
   Pages URL is locked too.
3. **Policy:** Action *Allow* · Include → **Emails ending in** `@peakst8.club`.
   The whole platform team, Rohit included, has @peakst8.club addresses. To limit it to the team only, use
   Include → **Emails** instead and list: arvind@, shravan@, hansel@, jithin@, jijin@, shoumik@, mahiyar@,
   rohit.sharma@ (all @peakst8.club).
4. **Login methods:** One-time PIN (works with any inbox) and, if set up, Google Workspace.
5. Session duration: 1 week.

Check: open `watch.ps8.in` in a private window. You should get the Cloudflare login, and a gmail.com address
should be refused.

## 3. Daily update

The `peakst8-watch` Claude skill runs as a scheduled task at 9 PM on weekdays on Arvind's Mac, reads Mattermost,
updates `data/tasks.json` and pushes. If the Mac is off, the next run catches up from the last `updated` time.
