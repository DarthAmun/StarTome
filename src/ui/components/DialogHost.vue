<script setup lang="ts">
/** Shows the confirm dialog and the notices; mounted once in the shell. */
import { nextTick, ref, watch } from 'vue'
import { X } from 'lucide-vue-next'
import { answerConfirm, dialogs, dismissNotice, notices } from '@/ui/dialogs'

const el = ref<HTMLDialogElement | null>(null)
watch(() => dialogs.confirm, async (req) => {
  await nextTick()
  if (req) el.value?.showModal()
  else el.value?.close()
})
</script>

<template>
  <dialog ref="el" class="confirm glass-dialog" @cancel.prevent="answerConfirm(false)" @click.self="answerConfirm(false)">
    <form v-if="dialogs.confirm" method="dialog" class="confirm-box" @submit.prevent="answerConfirm(true)">
      <h2>{{ dialogs.confirm.title }}</h2>
      <p class="dim">{{ dialogs.confirm.body }}</p>
      <div class="confirm-actions">
        <button type="button" class="btn" @click="answerConfirm(false)">Cancel</button>
        <button type="submit" class="btn" :class="dialogs.confirm.danger ? 'btn-danger' : 'btn-primary'" autofocus>{{ dialogs.confirm.confirmLabel }}</button>
      </div>
    </form>
  </dialog>
  <TransitionGroup tag="div" name="notice" class="notices" role="status">
    <div v-for="n in notices.list" :key="n.id" class="notice" :class="n.kind">
      <span>{{ n.text }}</span>
      <button v-if="n.action" class="btn btn-primary" @click="n.action.run(); dismissNotice(n.id)">{{ n.action.label }}</button>
      <button class="btn btn-ghost btn-icon" aria-label="Dismiss" @click="dismissNotice(n.id)"><X :size="14" /></button>
    </div>
  </TransitionGroup>
</template>

<style scoped>
.confirm { max-width: 460px; }
.confirm-box { padding: 1.4rem 1.5rem 1.2rem; }
.confirm-box h2 { margin-bottom: .6rem; }
.confirm-actions { display: flex; justify-content: flex-end; gap: .6rem; margin-top: 1.2rem; }
.notices { position: fixed; right: 1rem; bottom: calc(var(--tray-h) + 1rem); z-index: 60; display: flex; flex-direction: column; gap: .5rem; max-width: 420px; }
/* Notices rise from the tray, tinted by what they report, and never cover the table bar */
.notice {
  --tone: var(--accent); display: flex; align-items: center; gap: .6rem; padding: .55rem .55rem .55rem .95rem;
  background: radial-gradient(220px 80px at 0% 0%, color-mix(in oklab, var(--tone) 20%, transparent), transparent 75%), var(--glass-pop); backdrop-filter: blur(var(--blur-3)) saturate(1.3);
  border: 1px solid color-mix(in oklab, var(--tone) 30%, var(--glass-line)); border-radius: var(--radius-lg); box-shadow: var(--shadow-pop), var(--glass-hi);
}
.notice.ok { --tone: var(--ok); }
.notice.error { --tone: var(--danger); }
.notice-enter-active { transition: opacity var(--speed-2) var(--ease-enter), transform var(--speed-3) var(--ease-spring); }
.notice-leave-active { transition: opacity var(--speed-1) var(--ease-move); }
.notice-enter-from { opacity: 0; transform: translateY(10px) scale(var(--enter-scale)); }
.notice-leave-to { opacity: 0; }
.notice-move { transition: transform var(--speed-2) var(--ease-move); }
.notice span { flex: 1; }
</style>
