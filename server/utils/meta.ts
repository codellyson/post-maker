import type { PublishTarget } from '#shared/types'

// Meta Graph API: connect a team's Facebook Pages (and their Instagram accounts), then publish to them.
// Calls go to the unversioned endpoint, which uses the API version set on the Meta app.
const GRAPH = 'https://graph.facebook.com'
export const META_SCOPES = ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts', 'business_management', 'instagram_basic', 'instagram_content_publish']

type Params = Record<string, string | number | boolean | undefined | object>

export async function graph<T = Record<string, unknown>>(path: string, params: Params, method: 'GET' | 'POST' | 'DELETE' = 'GET'): Promise<T> {
  const body = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined) body.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v))
  const url = method === 'GET' ? `${GRAPH}/${path}?${body}` : `${GRAPH}/${path}`
  const res = await fetch(url, method === 'GET' ? {} : { method, body })
  const json = await res.json().catch(() => ({})) as T & { error?: { message?: string } }
  if (!res.ok || json.error) throw new Error(`Meta: ${json.error?.message ?? `HTTP ${res.status}`}`)
  return json
}

export function requireMetaApp(env: Env) {
  if (!env.META_APP_ID || !env.META_APP_SECRET) throw createError({ statusCode: 503, statusMessage: 'Publishing is not set up yet: the Meta app ID and secret are missing.' })
  return { id: env.META_APP_ID, secret: env.META_APP_SECRET, config: env.META_CONFIG_ID }
}

export type Publish = { facebook?: PublishTarget; instagram?: PublishTarget }

// Facebook: Meta itself publishes at `at` (it must be 10 minutes to 30 days ahead); `at` null publishes now.
export async function scheduleFacebook(pageId: string, token: string, message: string, images: string[], at: number | null): Promise<string> {
  const when = at ? { published: false, scheduled_publish_time: Math.floor(at / 1000) } : { published: true }
  if (images.length === 1) {
    const r = await graph<{ id: string; post_id?: string }>(`${pageId}/photos`, { url: images[0], caption: message, access_token: token, ...when }, 'POST')
    return r.post_id ?? r.id
  }
  const media: { media_fbid: string }[] = []
  for (const url of images) {
    const r = await graph<{ id: string }>(`${pageId}/photos`, { url, published: false, temporary: true, access_token: token }, 'POST')
    media.push({ media_fbid: r.id })
  }
  const r = await graph<{ id: string }>(`${pageId}/feed`, { message, ...(media.length ? { attached_media: media } : {}), access_token: token, ...when }, 'POST')
  return r.id
}

// Instagram has no reliable scheduling through the API, so Post maker publishes at the time itself (see the scheduler).
export async function publishInstagram(igId: string, token: string, caption: string, images: string[]): Promise<string> {
  if (!images.length) throw new Error('Instagram needs at least one image.')
  let creation: string
  if (images.length === 1) {
    creation = (await graph<{ id: string }>(`${igId}/media`, { image_url: images[0], caption, access_token: token }, 'POST')).id
  } else {
    const children: string[] = []
    for (const url of images.slice(0, 10)) children.push((await graph<{ id: string }>(`${igId}/media`, { image_url: url, is_carousel_item: true, access_token: token }, 'POST')).id)
    creation = (await graph<{ id: string }>(`${igId}/media`, { media_type: 'CAROUSEL', children: children.join(','), caption, access_token: token }, 'POST')).id
  }
  return (await graph<{ id: string }>(`${igId}/media_publish`, { creation_id: creation, access_token: token }, 'POST')).id
}

export async function pageToken(env: Env, workspaceId: string, pageId: string) {
  const row = await env.DB.prepare('SELECT token, ig_id FROM meta_pages WHERE workspace_id = ? AND page_id = ?').bind(workspaceId, pageId).first<{ token: string; ig_id: string | null }>()
  if (!row) throw new Error('That Facebook Page is no longer connected. Connect Facebook again on the team page.')
  const token = await unseal(env, row.token).catch(() => { throw new Error('The saved Facebook connection could not be read. Connect Facebook again on the team page.') })
  return { token, igId: row.ig_id }
}
