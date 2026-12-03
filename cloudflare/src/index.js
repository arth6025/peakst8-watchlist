// Runs on the cron in wrangler.toml and asks GitHub to start the watchlist workflow (workflow_dispatch).
// The job itself still runs on GitHub Actions: this only decides *when* it starts.
export default {
  async scheduled(event, env, ctx) {
    const url = `https://api.github.com/repos/${env.GH_REPO}/actions/workflows/${env.GH_WORKFLOW}/dispatches`;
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
    // GitHub answers 204 on success. Throwing marks the cron run as failed in the Cloudflare dashboard.
    if (res.status !== 204) {
      throw new Error(`workflow_dispatch failed: ${res.status} ${await res.text()}`);
    }
    console.log(`Started ${env.GH_WORKFLOW} on ${env.GH_REF} (cron ${event.cron})`);
  },
};
