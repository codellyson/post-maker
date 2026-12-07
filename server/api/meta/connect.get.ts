// Start connecting Facebook: send the person to Meta to pick the Pages Post maker may publish to.
export default defineEventHandler(async (event) => {
  const app = requireMetaApp(envOf(event))
  const state = randomToken()
  setCookie(event, 'meta_state', state, { httpOnly: true, secure: true, sameSite: 'lax', path: '/api/meta', maxAge: 600 })
  const redirect = `${getRequestURL(event).origin}/api/meta/callback`
  const q = new URLSearchParams({ client_id: app.id, redirect_uri: redirect, state, scope: META_SCOPES.join(','), response_type: 'code' })
  return sendRedirect(event, `https://www.facebook.com/dialog/oauth?${q}`)
})
