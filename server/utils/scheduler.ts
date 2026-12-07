import type { Publish } from './meta'

// Runs every few minutes from the cron. Publishes Instagram posts whose time has come, marks Facebook posts Meta
// has published as posted, and catches posts the team published by hand, so the status matches what is live.
export async function runScheduler(env: Env) {
  const db = env.DB
  const now = Date.now()
  const due = (await db.prepare(
    `SELECT p.id, p.copy, p.publish, p.scheduled_at, p.scheduled_by, pr.workspace_id, pr.fb_page_id, pr.ig_id
     FROM posts p JOIN products pr ON pr.id = p.product_id
     WHERE p.publish IS NOT NULL AND p.scheduled_at <= ? AND p.scheduled_at > ?`,
  ).bind(now, now - 3 * 86_400_000).all<{ id: string; copy: string; publish: string; scheduled_at: number; scheduled_by: string; workspace_id: string; fb_page_id: string | null; ig_id: string | null }>()).results

  for (const p of due) {
    const publish = JSON.parse(p.publish) as Publish & { media?: string[] }
    const ig = publish.instagram
    const fb = publish.facebook
    if (ig?.state !== 'scheduled' && fb?.state !== 'scheduled') continue
    if (!p.fb_page_id) continue
    const stmts: D1PreparedStatement[] = []
    const posting = (platform: string) => db.prepare('INSERT INTO postings (id, post_id, platform, user_id, posted_at) VALUES (?, ?, ?, ?, ?)').bind(newId(), p.id, platform, p.scheduled_by, Date.now())
    try {
      const { token } = await pageToken(env, p.workspace_id, p.fb_page_id)
      if (ig?.state === 'scheduled') {
        try {
          const copy = JSON.parse(p.copy) as Record<string, string>
          const id = await publishInstagram(p.ig_id!, token, copy.Instagram || copy.Facebook || '', publish.media ?? [])
          publish.instagram = { state: 'posted', id }
          stmts.push(posting('Instagram'))
        } catch (e) {
          publish.instagram = { state: 'failed', error: e instanceof Error ? e.message : String(e) }
        }
      }
      // Meta publishes Facebook posts itself; check a couple of minutes after the time.
      if (fb?.state === 'scheduled' && fb.id && p.scheduled_at <= now - 2 * 60_000) {
        const r = await graph<{ is_published?: boolean; permalink_url?: string }>(fb.id, { fields: 'is_published,permalink_url', access_token: token }).catch(() => null)
        if (r?.is_published) {
          publish.facebook = { ...fb, state: 'posted', url: r.permalink_url ?? fb.url }
          stmts.push(posting('Facebook'))
        }
      }
    } catch (e) {
      console.error('scheduler', p.id, e instanceof Error ? e.message : e)
      continue
    }
    stmts.push(db.prepare('UPDATE posts SET publish = ? WHERE id = ?').bind(JSON.stringify(publish), p.id))
    await db.batch(stmts)
  }
}

const norm = (s: string) => s.toLowerCase().replace(/https?:\/\/\S+/g, '').replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 80)

// Posts the team published by hand (or anywhere else) on the product's Page get marked posted, so nobody posts them twice.
export async function syncPublished(env: Env) {
  const db = env.DB
  const products = (await db.prepare(
    `SELECT pr.id, pr.workspace_id, pr.fb_page_id, mp.connected_by FROM products pr JOIN meta_pages mp ON mp.workspace_id = pr.workspace_id AND mp.page_id = pr.fb_page_id`,
  ).all<{ id: string; workspace_id: string; fb_page_id: string; connected_by: string }>()).results
  for (const pr of products) {
    try {
      const { token } = await pageToken(env, pr.workspace_id, pr.fb_page_id)
      const live = await graph<{ data: { id: string; message?: string; permalink_url?: string }[] }>(`${pr.fb_page_id}/published_posts`, { fields: 'message,permalink_url', limit: 25, access_token: token })
      const open = (await db.prepare(
        `SELECT id, copy FROM posts WHERE product_id = ? AND created_at > ? AND NOT EXISTS (SELECT 1 FROM postings g WHERE g.post_id = posts.id AND g.platform = 'Facebook')`,
      ).bind(pr.id, Date.now() - 45 * 86_400_000).all<{ id: string; copy: string }>()).results
      const stmts: D1PreparedStatement[] = []
      for (const post of open) {
        const fbText = norm((JSON.parse(post.copy) as Record<string, string>).Facebook ?? '')
        if (fbText.length < 30) continue
        const hit = live.data.find(l => l.message && norm(l.message).startsWith(fbText.slice(0, 60)))
        if (hit) stmts.push(db.prepare('INSERT INTO postings (id, post_id, platform, user_id, posted_at) VALUES (?, ?, ?, ?, ?)').bind(newId(), post.id, 'Facebook', pr.connected_by, Date.now()))
      }
      if (stmts.length) await db.batch(stmts)
    } catch (e) {
      console.error('sync', pr.id, e instanceof Error ? e.message : e)
    }
  }
}
