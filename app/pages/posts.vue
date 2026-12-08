<script setup lang="ts">
import type { Post } from '#shared/types'
const fill = fillVar
const route = useRoute()
const products = useProducts()
const loaded = useProductsLoaded()
const current = useCurrent()
const product = computed(() => products.value.find(p => p.id === current.value))
const posts = ref<Post[] | null>(null)
const selected = ref<string | null>(null)
type Show = 'best next' | 'all' | 'waiting' | 'approved' | 'scheduled' | 'posted' | 'replaced'
const show = ref<Show>('best next')
const noFlags = ref(false)
// Posts picked for a bulk action.
const picked = ref(new Set<string>())

async function load() {
  if (!current.value) return
  posts.value = await $fetch<Post[]>(`/api/products/${current.value}/posts`)
  // A link to one post (?post=id) opens that post.
  const linked = String(route.query.post ?? '')
  if (posts.value.some(p => p.id === linked)) selected.value = linked
  else if (!posts.value.some(p => p.id === selected.value)) selected.value = posts.value[0]?.id ?? null
}
const loadError = ref('')
function reload() { loadError.value = ''; posts.value = null; picked.value = new Set(); load().catch(e => (loadError.value = errorText(e))) }
watch(current, reload, { immediate: true })
// A background write just finished: show its posts.
watch(() => product.value?.job, (now, was) => { if (was === 'write' && !now) load().catch(() => {}) })

const scheduledOnly = (p: Post) => !!p.scheduledAt && !!p.publish && Object.values({ f: p.publish.facebook, i: p.publish.instagram }).some(t => t?.state === 'scheduled')
const stateOf = (p: Post): Exclude<Show, 'all' | 'best next'> => p.postings.length ? 'posted' : scheduledOnly(p) ? 'scheduled' : p.status === 'approved' ? 'approved' : p.replaced ? 'replaced' : 'waiting'
// Best next: everything not yet posted, scheduled or replaced, across all days, by the editor's score.
const bestNext = (list: Post[]) => list.filter(p => !['posted', 'scheduled', 'replaced'].includes(stateOf(p)))
  .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.day.localeCompare(a.day) || a.rank - b.rank)
const { hidden, remove } = useDeletePosts(load)
const live = computed(() => (posts.value ?? []).filter(p => !hidden.value.has(p.id)))
const filtered = (s: Show) => {
  const list = live.value.filter(p => !noFlags.value || !p.flag)
  return s === 'best next' ? bestNext(list) : list.filter(p => s === 'all' || stateOf(p) === s)
}
const shown = computed(() => filtered(show.value))
const days = computed(() => {
  if (show.value === 'best next') return [{ day: 'best next', posts: shown.value }]
  const out: { day: string; posts: Post[] }[] = []
  for (const p of shown.value) {
    const last = out.at(-1)
    if (last?.day === p.day) last.posts.push(p)
    else out.push({ day: p.day, posts: [p] })
  }
  return out
})
const count = (s: Show) => filtered(s).length
const dayLabel = (d: string) => d === 'best next' ? 'best first, across all days' : new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
const post = computed(() => live.value.find(p => p.id === selected.value))
// When the post panel sits under the list (narrow screens), opening a post brings the panel into view.
const panel = ref<HTMLElement>()
function pick(id: string) {
  selected.value = id
  navigateTo({ query: { post: id } }, { replace: true })
  if (!matchMedia('(min-width: 64rem)').matches) nextTick(() => panel.value?.scrollIntoView({ behavior: 'smooth' }))
}
const when = (t: number) => new Date(t).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const stateText = (p: Post) => p.postings.length ? `posted on ${[...new Set(p.postings.map(g => g.platform))].join(', ')}`
  : scheduledOnly(p) ? `scheduled ${when(p.scheduledAt!)}`
  : p.status === 'approved' ? 'approved, not posted' : p.replaced ? 'replaced by newer ideas' : 'waiting for review'

// Pick several: approve them, or schedule them one per day at a set time.
const toggle = (id: string) => { const s = new Set(picked.value); s.has(id) ? s.delete(id) : s.add(id); picked.value = s }
const allPicked = computed(() => shown.value.length > 0 && shown.value.every(p => picked.value.has(p.id)))
const pickAll = () => { picked.value = picked.value.size ? new Set() : new Set(shown.value.map(p => p.id)) }
// Gmail-style: once every shown post is picked, offer the rest of the product's posts too.
const pickEvery = () => { picked.value = new Set(live.value.map(p => p.id)) }
const bulk = ref<string | null>(null)
const pickedPosts = computed(() => live.value.filter(p => picked.value.has(p.id)))
function del(list: Post[]) {
  const ids = new Set(list.map(p => p.id))
  // Keep a post open: the next one down the list that is not being deleted.
  if (selected.value && ids.has(selected.value)) {
    const rest = shown.value.filter(p => !ids.has(p.id))
    const at = shown.value.findIndex(p => p.id === selected.value)
    selected.value = (rest.find(p => shown.value.indexOf(p) > at) ?? rest.at(-1))?.id ?? null
  }
  picked.value = new Set()
  remove(list)
}
// Delete or Backspace deletes the picked posts, or the open one, unless typing.
function onKey(e: KeyboardEvent) {
  if (e.key !== 'Delete' && e.key !== 'Backspace') return
  const t = e.target as HTMLElement
  if (t.closest('input, textarea, select, [contenteditable]')) return
  const list = picked.value.size ? pickedPosts.value : post.value ? [post.value] : []
  if (!list.length) return
  e.preventDefault()
  del(list)
}
onMounted(() => addEventListener('keydown', onKey))
onBeforeUnmount(() => removeEventListener('keydown', onKey))
async function approveAll() {
  bulk.value = 'approve'
  try {
    for (const p of pickedPosts.value.filter(p => p.status !== 'approved')) await $fetch(`/api/posts/${p.id}/approve`, { method: 'POST' })
    toast(`Approved ${pickedPosts.value.length}.`)
    picked.value = new Set()
    await load()
  } catch (e) { toast(errorText(e)) } finally { bulk.value = null }
}
const tomorrowSix = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(18, 0, 0, 0); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16) }
const startAt = ref(tomorrowSix())
const everyDays = ref(1)
const renderPost = ref<Post | null>(null)
const renderer = ref<{ jpegs: () => Promise<Blob[]> }>()
async function scheduleAll() {
  const list = pickedPosts.value.filter(p => p.format !== 'clip' && !p.postings.length && !scheduledOnly(p))
  if (!list.length) return toast('Pick approved image or carousel posts. Clips are posted by hand for now.')
  bulk.value = 'schedule'
  const platforms = ['facebook', ...(product.value?.igId ? ['instagram'] : [])]
  let done = 0
  try {
    for (const [i, p] of list.entries()) {
      renderPost.value = p
      await nextTick()
      const form = new FormData()
      for (const b of await renderer.value!.jpegs()) form.append('file', b, 'image.jpg')
      const { urls } = await $fetch<{ urls: string[] }>(`/api/posts/${p.id}/media`, { method: 'POST', body: form })
      const at = new Date(startAt.value).getTime() + i * everyDays.value * 86_400_000
      await $fetch(`/api/posts/${p.id}/schedule`, { method: 'POST', body: { at, platforms, media: urls } })
      done++
    }
    toast(`Scheduled ${done}.`)
    picked.value = new Set()
  } catch (e) {
    toast(`Scheduled ${done}, then: ${errorText(e)}`)
  } finally {
    renderPost.value = null
    bulk.value = null
    await load()
  }
}
</script>

<template>
  <p v-if="!loaded" class="waiting pt-6 text-[19px]">loading…</p>
  <div v-else-if="!products.length" class="grid gap-6 pt-6">
    <Pivot class="pivot-sm" :items="[{ id: 'all', label: 'all posts' }]" current="all" />
    <p class="max-w-[48ch] text-[21px] text-ink-2">No products yet. Add one and its posts collect here, day by day.</p>
    <NuxtLink to="/add" class="btn justify-self-start">add a product <Icon name="play" /></NuxtLink>
  </div>
  <div v-else-if="product">
    <Pivot class="pivot-sm" :items="products.map(p => ({ id: p.id, label: p.name }))" :current="current" @pick="current = $event" />
    <div class="mt-3.5 mb-[26px] flex flex-wrap items-baseline gap-x-[22px] gap-y-2 text-[19px]" role="group" aria-label="Show">
      <button v-for="s in (['best next', 'all', 'waiting', 'approved', 'scheduled', 'posted', 'replaced'] as const)" :key="s" class="text-ink-2 hover:text-ink aria-pressed:text-ink" :aria-pressed="show === s" @click="show = s">
        {{ s === 'waiting' ? 'waiting for review' : s }} <span class="text-[15px] text-ink-3 tabular-nums">{{ count(s) }}</span>
      </button>
      <label class="flex items-center gap-2 text-[16px] text-ink-2"><input v-model="noFlags" type="checkbox" class="size-[16px] accent-cyan"> no flags</label>
    </div>

    <div v-if="shown.length" class="sticky top-0 z-[5] mb-5 flex min-h-[60px] flex-wrap items-center gap-x-2.5 gap-y-2 border-b border-rule bg-ground py-2.5">
      <label class="flex w-[28px] justify-center"><input type="checkbox" class="size-[18px] accent-cyan" :checked="allPicked" :indeterminate="picked.size > 0 && !allPicked" :aria-label="picked.size ? 'Clear picks' : `Pick all ${shown.length}`" @click.prevent="pickAll"></label>
      <span v-if="!picked.size" class="text-[16px] text-ink-3">pick posts to approve, schedule or delete them together</span>
      <template v-else>
        <span class="mr-1 text-[17px]">{{ picked.size }} picked</span>
        <button v-if="allPicked && picked.size < live.length" class="text-[16px] text-cyan hover:underline" @click="pickEvery">pick all {{ live.length }} in {{ product.name }}</button>
        <button class="btn btn-sm" :disabled="!!bulk" :aria-busy="bulk === 'approve'" @click="approveAll">approve</button>
        <template v-if="product.fbPageId">
          <label class="field !gap-1 text-[14px]" for="bulk-start">first one at<input id="bulk-start" v-model="startAt" class="input !w-auto !py-2 !text-[16px]" type="datetime-local"></label>
          <label class="field !gap-1 text-[14px]" for="bulk-every">then every<span class="flex items-center gap-2"><input id="bulk-every" v-model.number="everyDays" class="input !w-[70px] !py-2 !text-[16px]" type="number" min="1" max="7"> days</span></label>
          <button class="btn btn-sm" :disabled="!!bulk" :aria-busy="bulk === 'schedule'" @click="scheduleAll">schedule {{ picked.size }}</button>
        </template>
        <button class="btn btn-ghost btn-sm" :disabled="!!bulk" @click="del(pickedPosts)">delete</button>
      </template>
    </div>

    <p v-if="product.job === 'write'" class="waiting mb-6 text-[17px] text-cyan">writing this week’s posts… they appear here when done.</p>
    <p v-if="posts && !shown.length" class="text-[19px] text-ink-2">{{ posts.length ? 'Nothing here with this filter.' : 'No posts yet. The weekly batch writes the first ones.' }}</p>
    <div v-else-if="posts" class="grid grid-cols-1 items-start gap-9 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,600px)_minmax(0,1fr)]">
      <div class="grid min-w-0 gap-8">
        <section v-for="d in days" :key="d.day" class="grid gap-1">
          <h2 class="m-0 border-b-[1.5px] border-rule pb-2 text-[17px] font-light text-cyan">{{ dayLabel(d.day) }}</h2>
          <div v-for="p in d.posts" :key="p.id" class="grid grid-cols-[28px_minmax(0,1fr)] items-center border-b border-[#1a1a1a] hover:bg-raise" :class="p.id === selected && 'bg-raise'">
            <input type="checkbox" class="size-[18px] justify-self-center accent-cyan" :checked="picked.has(p.id)" :aria-label="`Pick ${p.title}`" @change="toggle(p.id)">
            <button class="grid grid-cols-[12px_minmax(0,1fr)] items-baseline gap-x-3 py-3 pr-2 text-left md:grid-cols-[12px_minmax(0,1fr)_auto]" :aria-pressed="p.id === selected" @click="pick(p.id)">
              <i class="size-3 self-center" :style="{ background: fill(product.colour) }" />
              <span class="min-w-0">
                <span class="block truncate text-[19px]">{{ p.title }}</span>
                <span class="block truncate text-[15px] text-ink-3">{{ p.hook }}</span>
              </span>
              <span class="col-start-2 text-[14px] md:col-start-auto md:text-right md:whitespace-nowrap" :class="p.postings.length ? 'text-lime' : scheduledOnly(p) ? 'text-cyan' : p.status === 'approved' ? 'text-cyan' : 'text-ink-3'">{{ p.format }} · {{ stateText(p) }}<template v-if="p.flag"> · flagged</template></span>
            </button>
          </div>
        </section>
      </div>
      <div ref="panel" class="scroll-mt-20 md:scroll-mt-4 lg:sticky lg:top-[18px]"><OpenPost v-if="post" :post="post" :product="product" @changed="load" @delete="del([post])" /></div>
    </div>
    <div v-else-if="loadError" class="grid max-w-[720px] gap-4"><p class="m-0 text-[19px]">Posts did not load: {{ loadError }}</p><button class="btn btn-ghost justify-self-start" @click="reload">try again <Icon name="play" /></button></div>
    <p v-else class="waiting text-[19px]">loading posts…</p>
    <!-- Off-screen renderer for scheduling several posts at once. -->
    <div v-if="renderPost" class="pointer-events-none fixed top-0 -left-[9999px]" aria-hidden="true"><Downloads ref="renderer" :post="renderPost" :product="product" platform="Facebook" :brand="brandOf(product.memory, product.id)" /></div>
  </div>
</template>
