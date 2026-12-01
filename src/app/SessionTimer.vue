<script setup lang="ts">
/** The table bar's timer: click the time to start or pause; the menu sets a countdown or resets it. */
import { computed, onUnmounted, ref } from 'vue'
import { Pause, Play, RotateCcw } from 'lucide-vue-next'
import { display, reset, timer, toggle } from './sessionTimer'

const now = ref(Date.now())
const tick = setInterval(() => { now.value = Date.now() }, 500)
onUnmounted(() => clearInterval(tick))
const shown = computed(() => display(timer, now.value))
const running = computed(() => timer.startedAt !== null)
const open = ref(false)
function setMinutes(e: Event) { const v = Number((e.target as HTMLInputElement).value); timer.minutes = v > 0 ? v : null }
</script>

<template>
  <span class="timer" data-test="session-timer">
    <button class="clock num" :class="{ running, over: shown.over }" :title="running ? 'Pause the timer' : 'Start the timer'" data-test="timer-toggle" @click="toggle(timer, Date.now()); now = Date.now()">
      <Pause v-if="running" :size="12" /><Play v-else :size="12" /> {{ shown.text }}
    </button>
    <button class="more" title="Countdown and reset" aria-label="Timer options" @click="open = !open">▾</button>
    <span v-if="open" class="pop panel" @keydown.esc="open = false">
      <label>Count down <input class="input num" type="number" min="0" :value="timer.minutes ?? ''" placeholder="min" aria-label="Minutes to count down" data-test="timer-minutes" @change="setMinutes" /> min</label>
      <button class="btn" @click="reset(timer); now = Date.now(); open = false"><RotateCcw :size="13" /> Reset</button>
    </span>
  </span>
</template>

<style scoped>
.timer { position: relative; display: inline-flex; align-items: center; white-space: nowrap; }
.clock { display: inline-flex; align-items: center; justify-content: center; gap: .3rem; min-width: 5rem; font-variant-numeric: tabular-nums; height: 26px; background: var(--bg-hover); border: 0; border-radius: var(--radius-pill) 0 0 var(--radius-pill); padding: 0 .4rem 0 .65rem; color: var(--text-dim); font-size: .85rem; }
.clock.running { color: var(--text); } .clock.over { color: var(--danger); background: var(--danger-soft); }
.more { height: 26px; background: var(--bg-hover); border: 0; border-left: 1px solid var(--glass-line); border-radius: 0 var(--radius-pill) var(--radius-pill) 0; padding: 0 .5rem 0 .4rem; color: var(--text-dim); font-size: .75rem; }
.pop { position: absolute; top: calc(100% + .5rem); right: 0; z-index: var(--z-pop); display: flex; flex-direction: column; gap: .4rem; padding: .6rem .7rem; background: var(--glass-pop); backdrop-filter: blur(var(--blur-3)); border-color: var(--glass-line-strong); box-shadow: var(--shadow-pop), var(--glass-hi); font-size: .85rem; animation: st-rise var(--speed-2) var(--ease-enter); }
.pop .num { width: 4rem; display: inline-block; padding: .15em .4em; }
</style>
