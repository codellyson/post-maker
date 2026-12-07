// The product's mark for its post visuals.
export default defineEventHandler(async (event) => {
  const id = await ownProduct(event, getRouterParam(event, 'id'))
  const obj = await envOf(event).MEDIA.get(`logos/${id}`)
  if (!obj) throw createError({ statusCode: 404, statusMessage: 'No logo yet.' })
  setHeader(event, 'content-type', obj.httpMetadata?.contentType ?? 'image/png')
  setHeader(event, 'cache-control', 'private, max-age=300')
  return new Uint8Array(await obj.arrayBuffer())
})
