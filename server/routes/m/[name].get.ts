// Public post images for Meta to fetch when it publishes. Only random names under pub/ are served.
export default defineEventHandler(async (event) => {
  const name = getRouterParam(event, 'name') ?? ''
  if (!/^[a-z0-9]{20,40}\.jpg$/.test(name)) throw createError({ statusCode: 404 })
  const obj = await envOf(event).MEDIA.get(`pub/${name}`)
  if (!obj) throw createError({ statusCode: 404 })
  setHeader(event, 'content-type', 'image/jpeg')
  setHeader(event, 'cache-control', 'public, max-age=31536000, immutable')
  return new Uint8Array(await obj.arrayBuffer())
})
