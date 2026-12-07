<script setup lang="ts">
import type { Slide } from '#shared/types'

const accent = accentHtml
defineProps<{ s: Slide; name: string; bg: (shot?: string) => Record<string, string>; paper?: boolean; logo?: string }>()
</script>

<template>
  <!-- The 2026-12 look: the product's paper, ink and display face; a screen only on slides about one. -->
  <template v-if="paper">
    <div v-if="s.kind === 'cta'" class="pv pv-slide pv-new pv-cta2">
      <p class="disp" v-html="accent(s.hl)" />
      <span class="url">{{ s.url }}</span>
    </div>
    <div v-else class="pv pv-slide pv-new">
      <span v-if="s.kind !== 'cover'" class="num">{{ s.n }}</span>
      <p v-if="s.kind === 'cover'" class="disp" style="font-size: 16cqw; line-height: .96; margin-top: auto" v-html="accent(s.hl)" />
      <p v-if="s.kind === 'cover' && s.sub" class="small" style="margin-top: 4cqw; font-size: 3.8cqw">{{ s.sub }}</p>
      <p v-if="s.kind !== 'cover'" class="disp slidecap" :class="{ long: s.cap.length > 70 }">{{ s.cap }}</p>
      <PostCrop v-if="s.kind === 'shot'" :url="shotUrl('', s.shot)" :crop="s.crop" :ring="s.ring" :aspect="s.aspect" />
      <div class="foot" :style="s.kind === 'shot' ? 'margin-top: 0' : ''"><PostMark :name="name" :logo="logo" /></div>
    </div>
  </template>
  <div v-else-if="s.kind === 'cover'" class="pv pv-slide pv-cover">
    <PostMark :name="name" :logo="logo" />
    <p class="hl" v-html="accent(s.hl)" />
    <p class="sub">{{ s.sub }}</p>
    <div v-if="s.shot" class="shot" :style="bg(s.shot)" />
  </div>
  <div v-else-if="s.kind === 'cta'" class="pv pv-slide pv-cta">
    <p class="hl" v-html="accent(s.hl)" />
    <span class="url">{{ s.url }}</span>
  </div>
  <div v-else-if="s.kind === 'text'" class="pv pv-slide pv-textslide">
    <span class="num">{{ s.n }}</span>
    <p class="cap">{{ s.cap }}</p>
    <PostMark :name="name" :logo="logo" />
  </div>
  <div v-else class="pv pv-slide pv-shotslide">
    <span class="num">{{ s.n }}</span>
    <p class="cap">{{ s.cap }}</p>
    <div class="shot" :style="bg(s.shot)" />
  </div>
</template>
