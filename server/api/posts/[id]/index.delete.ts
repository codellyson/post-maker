import type { Publish } from '../../../utils/meta'

// Delete a post. A post still waiting on Meta's schedule must be taken off it first, so nothing goes out after it is gone.
export default defineEventHandler(async (event) => {
  const post = await ownPost(event, getRouterParam(event, 'id'))
  const env = envOf(event)
  const row = (await env.DB.prepare('SELECT publish FROM posts WHERE id = ?').bind(post.id).first<{ publish: string | null }>())!
  const publish = (row.publish ? JSON.parse(row.publish) : {}) as Publish & { media?: string[] }
  if (publish.facebook?.state === 'scheduled' || publish.instagram?.state === 'scheduled')
    throw createError({ statusCode: 409, statusMessage: 'It is scheduled. Take it off the schedule first.' })
  const media = (publish.media ?? []).map(u => u.split('/m/')[1]).filter(n => n && /^[a-z0-9]{20,40}\.jpg$/.test(n)).map(n => `pub/${n}`)
  if (media.length) await env.MEDIA.delete(media)
  await env.DB.prepare('DELETE FROM posts WHERE id = ?').bind(post.id).run()
  return { ok: true }
})
