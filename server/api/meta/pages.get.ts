// The Pages (and linked Instagram accounts) this team can publish to. Tokens never leave the server.
export default defineEventHandler(async (event) => {
  const rows = await envOf(event).DB.prepare('SELECT page_id, name, ig_id, ig_username, connected_at FROM meta_pages WHERE workspace_id = ? ORDER BY name')
    .bind(userOf(event).workspaceId).all<{ page_id: string; name: string; ig_id: string | null; ig_username: string | null; connected_at: number }>()
  return { configured: !!(envOf(event).META_APP_ID && envOf(event).META_APP_SECRET), pages: rows.results }
})
