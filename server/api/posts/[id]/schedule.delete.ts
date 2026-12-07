import type { Publish } from '../../../utils/meta'

// Take a post off the schedule. A Facebook post Meta has not published yet is deleted there too.
export default defineEventHandler(async (event) => {
  const post = await ownPost(event, getRouterParam(event, 'id'))
  const env = envOf(event)
  const row = (await env.DB.prepare('SELECT p.publish, pr.fb_page_id FROM posts p JOIN products pr ON pr.id = p.product_id WHERE p.id = ?').bind(post.id).first<{ publish: string | null; fb_page_id: string | null }>())!
  const publish = (row.publish ? JSON.parse(row.publish) : {}) as Publish
  if (publish.facebook?.state === 'scheduled' && publish.facebook.id && row.fb_page_id) {
    const { token } = await pageToken(env, userOf(event).workspaceId, row.fb_page_id)
    await graph(publish.facebook.id, { access_token: token }, 'DELETE')
  }
  await env.DB.prepare('UPDATE posts SET scheduled_at = NULL, scheduled_by = NULL, publish = NULL WHERE id = ?').bind(post.id).run()
  return { ok: true }
})
