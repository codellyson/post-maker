export default defineEventHandler(async (event) => {
  const id = await ownProduct(event, getRouterParam(event, 'id'))
  const env = envOf(event)
  // Stop anything still running for it first, so it doesn't write new files after the delete.
  await env.DB.prepare("UPDATE jobs SET status = 'failed', error = 'The product was deleted.', updated_at = ? WHERE product_id = ? AND status IN ('queued', 'running')").bind(Date.now(), id).run()
  const keys = (await env.DB.prepare('SELECT r2_key FROM shots WHERE product_id = ? UNION ALL SELECT r2_key FROM clips WHERE product_id = ?').bind(id, id).all<{ r2_key: string }>()).results.map(r => r.r2_key)
  if (keys.length) await env.MEDIA.delete(keys)
  await env.MEDIA.delete(`logos/${id}`)
  await env.DB.prepare('DELETE FROM products WHERE id = ?').bind(id).run()
  return { ok: true }
})
