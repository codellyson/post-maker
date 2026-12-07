import type { Publish } from '../../../utils/meta'

const MIN_AHEAD = 11 * 60_000 // Meta wants at least 10 minutes
const MAX_AHEAD = 29 * 86_400_000 // and at most 30 days (some docs say 75; stay inside the smaller)

// Schedule an approved post on the product's Facebook Page and Instagram account, or publish it now (at: null).
// Facebook schedules it itself; Instagram is published by Post maker's scheduler when the time comes.
export default defineEventHandler(async (event) => {
  const post = await ownPost(event, getRouterParam(event, 'id'))
  const b = await body<{ at?: number | null; platforms?: string[]; media?: string[] }>(event, 20_000)
  const env = envOf(event)
  const u = userOf(event)
  const row = (await env.DB.prepare('SELECT p.copy, p.format, pr.fb_page_id, pr.ig_id FROM posts p JOIN products pr ON pr.id = p.product_id WHERE p.id = ?').bind(post.id)
    .first<{ copy: string; format: string; fb_page_id: string | null; ig_id: string | null }>())!
  const platforms = (b.platforms ?? []).filter(p => p === 'facebook' || p === 'instagram')
  if (!platforms.length) throw createError({ statusCode: 400, statusMessage: 'Pick Facebook, Instagram or both.' })
  if (!row.fb_page_id) throw createError({ statusCode: 400, statusMessage: 'Pick the Facebook Page this product publishes to, on its product page.' })
  if (platforms.includes('instagram') && !row.ig_id) throw createError({ statusCode: 400, statusMessage: 'That Page has no Instagram account linked.' })
  const origin = getRequestURL(event).origin
  const media = (b.media ?? []).filter(m => typeof m === 'string' && m.startsWith(`${origin}/m/`)).slice(0, 10)
  if (row.format === 'clip') throw createError({ statusCode: 400, statusMessage: 'Clips can’t be scheduled yet. Download the video and post it by hand.' })
  if (platforms.includes('instagram') && !media.length) throw createError({ statusCode: 400, statusMessage: 'Instagram needs the post’s images.' })
  const at = b.at == null ? null : Number(b.at)
  if (at !== null && (at < Date.now() + MIN_AHEAD || at > Date.now() + MAX_AHEAD)) throw createError({ statusCode: 400, statusMessage: 'Pick a time at least 11 minutes from now and within 29 days.' })

  const copy = JSON.parse(row.copy) as Record<string, string>
  const { token } = await pageToken(env, u.workspaceId, row.fb_page_id)
  const publish: Publish = {}
  const now = Date.now()
  const postings: D1PreparedStatement[] = []
  if (platforms.includes('facebook')) {
    try {
      const id = await scheduleFacebook(row.fb_page_id, token, copy.Facebook || copy.LinkedIn || '', media, at)
      publish.facebook = { state: at ? 'scheduled' : 'posted', id, url: `https://www.facebook.com/${id}` }
      if (!at) postings.push(env.DB.prepare('INSERT INTO postings (id, post_id, platform, user_id, posted_at) VALUES (?, ?, ?, ?, ?)').bind(newId(), post.id, 'Facebook', u.id, now))
    } catch (e) {
      publish.facebook = { state: 'failed', error: e instanceof Error ? e.message : String(e) }
    }
  }
  if (platforms.includes('instagram')) {
    if (at) publish.instagram = { state: 'scheduled' }
    else {
      try {
        const id = await publishInstagram(row.ig_id!, token, copy.Instagram || copy.Facebook || '', media)
        publish.instagram = { state: 'posted', id }
        postings.push(env.DB.prepare('INSERT INTO postings (id, post_id, platform, user_id, posted_at) VALUES (?, ?, ?, ?, ?)').bind(newId(), post.id, 'Instagram', u.id, now))
      } catch (e) {
        publish.instagram = { state: 'failed', error: e instanceof Error ? e.message : String(e) }
      }
    }
  }
  await env.DB.batch([
    env.DB.prepare("UPDATE posts SET status = 'approved', approved_by = COALESCE(approved_by, ?), approved_at = COALESCE(approved_at, ?), scheduled_at = ?, scheduled_by = ?, publish = ? WHERE id = ?")
      .bind(u.id, now, at ?? now, u.id, JSON.stringify({ ...publish, media }), post.id),
    ...postings,
  ])
  const failed = Object.entries(publish).filter(([, t]) => t?.state === 'failed')
  if (failed.length) throw createError({ statusCode: 502, statusMessage: failed.map(([k, t]) => `${k}: ${t!.error}`).join(' · ') })
  return { ok: true, publish }
})
