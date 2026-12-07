import { today } from "#shared/types"

// Queue consumer and daily cron. Both run outside any request, with the Worker's env.
const WEEKLY_CRON = '0 6 * * 1'

export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('cloudflare:queue', async ({ batch, env }) => {
    for (const msg of (batch as MessageBatch<JobMessage>).messages) {
      await runJob(env as Env, msg.body.jobId)
      msg.ack()
    }
  })

  // Two crons (wrangler.jsonc): every 5 minutes the publishing scheduler; Monday 06:00 UTC the weekly batch.
  nitroApp.hooks.hook('cloudflare:scheduled', async ({ controller, env }) => {
    const e = env as Env
    if ((controller as { cron?: string }).cron !== WEEKLY_CRON) {
      await runScheduler(e)
      // Catch posts published by hand about once an hour.
      if (new Date().getUTCMinutes() < 5) await syncPublished(e)
      return
    }
    // Every ready product with nothing written today gets this week's batch.
    const day = today()
    const rows = await e.DB.prepare(
      // Skips products already working, at today's write cap, or in a team with no live session (nobody signed in for 30 days).
      `SELECT p.id, p.workspace_id FROM products p
       WHERE p.status = 'ready' AND p.id NOT IN (SELECT product_id FROM posts WHERE day = ?)
         AND NOT EXISTS (SELECT 1 FROM jobs j WHERE j.product_id = p.id AND j.status IN ('queued', 'running'))
         AND (SELECT COUNT(*) FROM jobs j WHERE j.product_id = p.id AND j.kind = 'write' AND j.created_at >= ?) < 8
         AND EXISTS (SELECT 1 FROM members m JOIN sessions s ON s.user_id = m.user_id WHERE m.workspace_id = p.workspace_id AND s.expires_at > ?)`,
    ).bind(day, Date.parse(`${day}T00:00:00Z`), Date.now()).all<{ id: string; workspace_id: string }>()
    for (const r of rows.results) await queueJob(e, r.workspace_id, 'write', r.id)
  })
})
