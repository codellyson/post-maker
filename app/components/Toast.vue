<script setup lang="ts">
const msg = useToast()
const action = useToastAction()
function run() {
  action.value?.run()
}
</script>

<template>
  <div v-if="msg" role="status" class="fixed bottom-[calc(84px+env(safe-area-inset-bottom,0px))] left-1/2 z-30 flex max-w-[calc(100%-32px)] -translate-x-1/2 items-center gap-5 bg-cyan px-[18px] py-3 text-[16px] font-normal text-black md:bottom-[calc(24px+env(safe-area-inset-bottom,0px))]">
    <span>{{ msg }}</span>
    <button v-if="action" type="button" class="-my-1 border-b border-black font-normal" @click="run">{{ action.label }}</button>
  </div>
</template>
