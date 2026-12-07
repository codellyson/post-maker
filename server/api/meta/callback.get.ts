// Meta sends the person back here. Swap the code for a long-lived token, then store each Page's own token (encrypted).
export default defineEventHandler(async (event) => {
  const env = envOf(event)
  const app = requireMetaApp(env)
  const q = getQuery(event)
  const back = (msg: string) => sendRedirect(event, `/team?meta=${encodeURIComponent(msg)}`)
  if (q.error) return back(String(q.error_description ?? 'Facebook connection was cancelled.'))
  const state = getCookie(event, 'meta_state')
  deleteCookie(event, 'meta_state', { path: '/api/meta' })
  if (!state || state !== q.state || typeof q.code !== 'string') return back('That Facebook connection expired. Try again.')
  try {
    const redirect = `${getRequestURL(event).origin}/api/meta/callback`
    const short = await graph<{ access_token: string }>('oauth/access_token', { client_id: app.id, client_secret: app.secret, redirect_uri: redirect, code: q.code })
    const long = await graph<{ access_token: string }>('oauth/access_token', { grant_type: 'fb_exchange_token', client_id: app.id, client_secret: app.secret, fb_exchange_token: short.access_token })
    // Page tokens from a long-lived user token do not expire.
    const pages = await graph<{ data: { id: string; name: string; access_token: string; instagram_business_account?: { id: string; username?: string } }[] }>('me/accounts', {
      fields: 'id,name,access_token,instagram_business_account{id,username}', limit: 100, access_token: long.access_token,
    })
    if (!pages.data.length) return back('No Facebook Pages came back. Pick at least one Page when Facebook asks.')
    const u = userOf(event)
    const now = Date.now()
    const rows = await Promise.all(pages.data.map(async p => env.DB.prepare(
      `INSERT INTO meta_pages (workspace_id, page_id, name, token, ig_id, ig_username, connected_by, connected_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (workspace_id, page_id) DO UPDATE SET name = excluded.name, token = excluded.token, ig_id = excluded.ig_id, ig_username = excluded.ig_username, connected_by = excluded.connected_by, connected_at = excluded.connected_at`,
    ).bind(u.workspaceId, p.id, p.name, await seal(env, p.access_token), p.instagram_business_account?.id ?? null, p.instagram_business_account?.username ?? null, u.id, now)))
    await env.DB.batch(rows)
    return back(`Connected ${pages.data.length} Facebook ${pages.data.length === 1 ? 'Page' : 'Pages'}.`)
  } catch (e) {
    return back(e instanceof Error ? e.message : 'Facebook connection did not work.')
  }
})
