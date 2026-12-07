<script setup lang="ts">
import type { Box } from '#shared/types'

// Part of a real screen, cropped and enlarged so it reads at feed size, with an optional ring on the exact thing.
// The box takes the crop's own aspect, so backgrounds sized in % of the box land the crop exactly.
const props = defineProps<{ url: string; crop?: Box; ring?: Box; aspect?: number }>()
const c = computed<Box>(() => props.crop ?? [0, 0, 1, 1])
const pos = (start: number, size: number) => (size >= 1 ? 0 : (start / (1 - size)) * 100)
const style = computed(() => ({
  aspectRatio: String(props.aspect ?? 16 / 10),
  backgroundImage: `url(${props.url})`,
  backgroundSize: `${100 / c.value[2]}% ${100 / c.value[3]}%`,
  backgroundPosition: `${pos(c.value[0], c.value[2])}% ${pos(c.value[1], c.value[3])}%`,
}))
const ringStyle = computed(() => {
  const r = props.ring
  if (!r) return null
  const [x, y, w, h] = c.value
  return { left: `${((r[0] - x) / w) * 100}%`, top: `${((r[1] - y) / h) * 100}%`, width: `${(r[2] / w) * 100}%`, height: `${(r[3] / h) * 100}%` }
})
</script>

<template>
  <div class="pv-crop" :style="style">
    <span v-if="ringStyle" class="pv-ring" :style="ringStyle" aria-hidden="true" />
  </div>
</template>
