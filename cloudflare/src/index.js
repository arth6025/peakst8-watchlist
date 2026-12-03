// Runs on the crons in wrangler.toml and asks GitHub to start the matching workflow (workflow_dispatch).
// The jobs themselves still run on GitHub Actions: this only decides *when* they start.

// Cron expression (must match wrangler.toml exactly) → workflow file in .github/workflows/
const JOBS = {
  '30 0 * * *': 'watchlist.yml',    // 06:00 IST: collect yesterday's posts into the watchlist
  '30 3 * * *': 'daily-update.yml', // 09:00 IST: post the daily-update prompt in #team-platform
};

const MAX_ATTEMPTS = 3;

export default {
  async scheduled(event, env, ctx) {
    const workflow = JOBS[event.cron];
    if (!workflow) throw new Error(`No workflow mapped to cron "${event.cron}": add it to JOBS in src/index.js`);
    await dispatch(env, workflow);
  },
};

async function dispatch(env, workflow) {
  const url = `https://api.github.com/repos/${env.GH_REPO}/actions/workflows/${workflow}/dispatches`;
  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.GH_TOKEN}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'watchlist-trigger',
        },
        body: JSON.stringify({ ref: env.GH_REF }),
      });
      if (res.status === 204) {
        console.log(`Started ${workflow} on ${env.GH_REF} (attempt ${attempt})`);
        return;
      }
      lastError = new Error(`${workflow}: GitHub returned ${res.status} ${(await res.text()).slice(0, 500)}`);
      // 401/403/404/422 = bad token, missing permission or wrong file/branch: retrying won't help.
      if (res.status < 500 && res.status !== 429) break;
    } catch (err) {
      lastError = err; // network error: worth a retry
    }
    if (attempt < MAX_ATTEMPTS) await new Promise((r) => setTimeout(r, attempt * 5000));
  }
  // Throwing marks the cron run as failed in the Cloudflare dashboard (Workers → watchlist-trigger → Logs).
  throw lastError;
}
