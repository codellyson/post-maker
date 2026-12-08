import type { Clip, Job, Post, Product, Shipped, Shot } from '#shared/types'

type Me = { email: string; role: string; workspace: { id: string; name: string } | null; members: { email: string; role: string }[] }

export const useMe = () => useState<Me | null>('me', () => null)
export const useProducts = () => useState<Product[]>('products', () => [])
// False until the product list has loaded once, so pages don't flash "no products yet" while it loads.
export const useProductsLoaded = () => useState('products-loaded', () => false)
// The product shown in the pivot header and on Today.
export const useCurrent = () => useState<string | null>('current', () => null)

export async function loadMe() {
  const me = useMe()
  try {
    me.value = await $fetch<Me>('/api/me')
  } catch {
    me.value = null
  }
  return me.value
}

export async function loadProducts() {
  const products = useProducts()
  products.value = await $fetch<Product[]>('/api/products')
  useProductsLoaded().value = true
  const current = useCurrent()
  if (!current.value || !products.value.some(p => p.id === current.value)) current.value = products.value[0]?.id ?? null
  return products.value
}

export async function signOut() {
  await $fetch('/api/auth/logout', { method: 'POST' }).catch(() => {})
  useMe().value = null
  useProducts().value = []
  await navigateTo('/')
}

export const fillVar = (f: string) => `var(--color-${f})`

// Readable message from a failed $fetch.
export const errorText = (e: unknown) => {
  const err = e as { data?: { statusMessage?: string; message?: string }; statusMessage?: string; message?: string }
  return err?.data?.statusMessage || err?.data?.message || err?.statusMessage || err?.message || 'Something went wrong. Try again.'
}

type ToastAction = { label: string; run: () => void }
const toastMsg = () => useState<string | null>('toast', () => null)
const toastAction = () => useState<ToastAction | null>('toast-action', () => null)
let toastTimer: ReturnType<typeof setTimeout> | undefined
export function toast(msg: string, action?: ToastAction, ms?: number) {
  const t = toastMsg()
  const a = toastAction()
  t.value = msg
  a.value = action ?? null
  clearTimeout(toastTimer)
  // Long messages (usually errors) stay up long enough to read.
  toastTimer = setTimeout(() => { t.value = null; a.value = null }, ms ?? Math.max(2400, msg.length * 70))
}
export const useToast = toastMsg
export const useToastAction = toastAction

// Delete posts with Undo: they leave the list at once and are deleted when the Undo window closes
// (or right away if the page is left). Scheduled posts are kept; they come off the schedule first.
const UNDO_MS = 6000
export function useDeletePosts(after: () => unknown) {
  const hidden = ref(new Set<string>())
  let pending: { ids: string[]; timer: ReturnType<typeof setTimeout> } | null = null
  async function commit() {
    if (!pending) return
    const { ids, timer } = pending
    pending = null
    clearTimeout(timer)
    const failed: string[] = []
    for (const id of ids) await $fetch(`/api/posts/${id}`, { method: 'DELETE' }).catch((e) => { failed.push(id); toast(errorText(e)) })
    hidden.value = new Set([...hidden.value].filter(id => failed.includes(id) ? false : !ids.includes(id)))
    await after()
  }
  function remove(posts: Post[]) {
    commit()
    const kept = posts.filter(p => p.publish?.facebook?.state === 'scheduled' || p.publish?.instagram?.state === 'scheduled')
    const ids = posts.filter(p => !kept.includes(p)).map(p => p.id)
    if (!ids.length) return toast('Scheduled posts stay until you take them off the schedule.')
    hidden.value = new Set([...hidden.value, ...ids])
    pending = { ids, timer: setTimeout(commit, UNDO_MS) }
    const note = kept.length ? ` ${kept.length} scheduled ${kept.length === 1 ? 'post stays' : 'posts stay'}.` : ''
    toast(`Deleted ${ids.length === 1 ? 'the post' : `${ids.length} posts`}.${note}`, {
      label: 'undo',
      run: () => {
        if (!pending) return
        clearTimeout(pending.timer)
        hidden.value = new Set([...hidden.value].filter(id => !pending!.ids.includes(id)))
        pending = null
        toast('Brought back.')
      },
    }, UNDO_MS)
  }
  onBeforeUnmount(commit)
  if (import.meta.client) addEventListener('pagehide', commit)
  onBeforeUnmount(() => removeEventListener('pagehide', commit))
  return { hidden, remove }
}

// Polls a background job until it ends. Calls `onLine` as new progress lines arrive.
export async function followJob(jobId: string, onLine?: (lines: string[]) => void): Promise<Job> {
  let misses = 0
  for (;;) {
    try {
      const job = await $fetch<Job>(`/api/jobs/${jobId}`)
      misses = 0
      onLine?.(job.progress)
      if (job.status === 'done' || job.status === 'failed') return job
    } catch (e) {
      // A dropped connection should not end the wait; the job keeps running on the server.
      if (++misses > 8) throw e
    }
    await new Promise(r => setTimeout(r, 1500))
  }
}

// Stop a running read or write; the caller's followJob then sees it end.
export async function stopRunning(jobId: string) {
  try {
    await $fetch(`/api/jobs/${jobId}/stop`, { method: 'POST' })
  } catch (e) {
    toast(errorText(e))
  }
}

export type TodayData = { day: string; posts: Post[]; dropped: { title: string; reason: string }[]; job: Job | null }
export type ProductData = { product: Product; shots: Shot[]; shipped: Shipped[]; clips: Clip[]; job: Job | null }

export const shotUrl = (_productId: string, shotId?: string) => (shotId ? `/api/shots/${shotId}/image` : '')

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast('Copied. Paste it in, then mark it posted.')
  } catch {
    toast('Copy is blocked here. Select the text instead.')
  }
}
