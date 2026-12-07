<script setup lang="ts">
// The product's mark and name, as it signs its own marketing. Falls back to its initial when no logo is known.
defineProps<{ name: string; logo?: string }>()
</script>

<template>
  <span class="logo"><img v-if="logo" :src="logo" alt=""><b v-else>{{ name.charAt(0).toUpperCase() }}</b>{{ name }}</span>
</template>
