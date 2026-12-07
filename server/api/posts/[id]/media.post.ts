// The post's images, rendered in the browser, stored where Meta can fetch them. Names are long and random, never listed.
export default defineEventHandler(async (event) => {
  const post = await ownPost(event, getRouterParam(event, 'id'))
  const parts = (await readMultipartFormData(event) ?? []).filter(p => p.name === 'file' && p.data?.length)
  if (!parts.length || parts.length > 10) throw createError({ statusCode: 400, statusMessage: 'Send one to ten images.' })
  const env = envOf(event)
  const origin = getRequestURL(event).origin
  const urls: string[] = []
  for (const p of parts) {
    if (p.type !== 'image/jpeg') throw createError({ statusCode: 400, statusMessage: 'Images must be JPEG (Instagram takes only JPEG).' })
    if (p.data.length > 8_000_000) throw createError({ statusCode: 400, statusMessage: 'An image is over 8 MB.' })
    const name = `${randomToken().replace(/[^a-z0-9]/gi, '').slice(0, 32).toLowerCase()}.jpg`
    await env.MEDIA.put(`pub/${name}`, p.data, { httpMetadata: { contentType: 'image/jpeg' }, customMetadata: { post: post.id } })
    urls.push(`${origin}/m/${name}`)
  }
  return { urls }
})
