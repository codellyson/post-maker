// Start connecting Facebook: send the person to Meta to pick the Pages Post maker may publish to.
export default defineEventHandler(async (event) => {
  const app = requireMetaApp(envOf(event))
  const state = randomToken()
  setCookie(event, 'meta_state', state, { httpOnly: true, secure: true, sameSite: 'lax', path: '/api/meta', maxAge: 600 })
  const redirect = `${getRequestURL(event).origin}/api/meta/callback`
  // Facebook Login for Business takes its permissions from a login configuration in the Meta app, not from scope.
  const q = new URLSearchParams({ client_id: app.id, redirect_uri: redirect, state, response_type: 'code', ...(app.config ? { config_id: app.config } : { scope: META_SCOPES.join(',') }) })
  return sendRedirect(event, `https://www.facebook.com/dialog/oauth?${q}`)
})
