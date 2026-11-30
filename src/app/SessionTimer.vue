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
.clock { display: inline-flex; align-items: center; gap: .3rem; background: none; border: var(--frame); border-radius: var(--radius) 0 0 var(--radius); padding: .1rem .5rem; color: var(--text-dim); font-size: .85rem; }
.clock.running { color: var(--accent); border-color: color-mix(in srgb, var(--accent) 50%, var(--line)); } .clock.over { color: var(--danger); border-color: var(--danger); }
.more { background: none; border: var(--frame); border-left: 0; border-radius: 0 var(--radius) var(--radius) 0; padding: .1rem .35rem; color: var(--text-dim); font-size: .75rem; }
.pop { position: absolute; top: calc(100% + .3rem); right: 0; z-index: 40; display: flex; flex-direction: column; gap: .4rem; padding: .5rem .6rem; box-shadow: var(--shadow); font-size: .85rem; }
.pop .num { width: 4rem; display: inline-block; padding: .15em .4em; }
</style>
