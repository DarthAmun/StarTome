<script setup lang="ts">
/** A modal dialog with a title, a body and a row of buttons. Closes on Escape and on a click beside it. */
import { nextTick, onMounted, ref } from 'vue'
import { X } from 'lucide-vue-next'

defineProps<{ title: string; wide?: boolean }>()
const emit = defineEmits<{ close: [] }>()
const el = ref<HTMLDialogElement | null>(null)
onMounted(async () => { await nextTick(); el.value?.showModal() })
</script>

<template>
  <dialog ref="el" class="app-dialog glass-dialog" :class="{ wide }" @close="emit('close')" @click.self="emit('close')">
    <header><h2>{{ title }}</h2><button class="btn btn-ghost btn-icon" aria-label="Close" @click="emit('close')"><X :size="16" /></button></header>
    <div class="body"><slot /></div>
    <footer v-if="$slots.footer"><slot name="footer" /></footer>
  </dialog>
</template>

<style scoped>
.app-dialog { width: min(560px, 94vw); max-height: 90vh; }
.app-dialog.wide { width: min(860px, 94vw); }
.app-dialog[open] { display: flex; flex-direction: column; }
header, footer { display: flex; align-items: center; gap: .5rem; padding: .8rem 1.1rem; }
header { padding-top: 1rem; } header h2 { flex: 1; }
footer { justify-content: flex-end; padding-bottom: 1rem; }
.body { overflow: auto; padding: .4rem 1.1rem .9rem; display: flex; flex-direction: column; gap: .6rem; }
</style>
