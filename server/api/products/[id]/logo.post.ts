import type { Memory } from '#shared/types'

// The team sets the product's logo by hand, for when the site's own icon is wrong or missing. Re-reads keep it.
export default defineEventHandler(async (event) => {
  const id = await ownProduct(event, getRouterParam(event, 'id'))
  const file = (await readMultipartFormData(event) ?? []).find(p => p.name === 'file' && p.data?.length)
  if (!file || !/^image\/(png|svg\+xml|jpeg|webp)$/.test(file.type ?? '')) throw createError({ statusCode: 400, statusMessage: 'Send a PNG, SVG, JPEG or WebP logo.' })
  if (file.data.length > 1_000_000) throw createError({ statusCode: 400, statusMessage: 'The logo is over 1 MB.' })
  const env = envOf(event)
  await env.MEDIA.put(`logos/${id}`, file.data, { httpMetadata: { contentType: file.type! } })
  const row = (await env.DB.prepare('SELECT memory FROM products WHERE id = ?').bind(id).first<{ memory: string }>())!
  const memory = JSON.parse(row.memory) as Memory
  memory.brand = { colours: [], fonts: [], ...memory.brand, logoKey: `logos/${id}`, logoAt: Date.now(), logoByTeam: true }
  await env.DB.prepare('UPDATE products SET memory = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify(memory), Date.now(), id).run()
  return { ok: true }
})
