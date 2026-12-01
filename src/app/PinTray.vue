<script setup lang="ts">
/** The tray: what you pinned for this campaign, one click away. Saved with the campaign and in every backup. */
import { Command, Dices, PanelRightClose, PanelRightOpen, Pin } from 'lucide-vue-next'
import { dice } from '@/ui/dice'
import { ENTRY_TYPE_INFO, isEntryType } from '@/ui/entryTypes'
import { computed } from 'vue'
import { commandBarOpen, dock, peek, pins, togglePin } from '@/ui/workbench'

/** The latest roll, shown in the tray with a glow when it lands. */
const last = computed(() => dice.history[0] ?? null)
</script>

<template>
  <footer class="tray">
    <Pin :size="13" class="faint lead" aria-hidden="true" />
    <span v-if="!pins.length" class="faint hint">Pin an entry from the dock to keep it here.</span>
    <TransitionGroup name="pin">
      <button v-for="p in pins" :key="`${p.kind}:${p.id}`" class="pin" :style="{ '--c': isEntryType(p.type) ? ENTRY_TYPE_INFO[p.type].color : 'var(--accent-2)' }"
        :title="`${p.label} · right-click to unpin`" @click="peek({ kind: p.kind, id: p.id })" @contextmenu.prevent="togglePin(p)">
        <component :is="ENTRY_TYPE_INFO[p.type].icon" v-if="isEntryType(p.type)" :size="12" /><i v-else class="swatch" /> {{ p.label }}
      </button>
    </TransitionGroup>
    <span class="grow" />
    <button class="dice-btn" :class="{ on: dice.open }" title="Dice" data-test="tray-dice" @click="dice.open = !dice.open">
      <Dices :size="14" />
      <template v-if="last"><span class="num faint expr">{{ last.label }}</span><b :key="last.id" class="num total ack">{{ last.total }}</b></template>
      <span v-else>Dice</span>
    </button>
    <button class="btn btn-ghost search" @click="commandBarOpen = true"><Command :size="13" /> Search <span class="kbd">Ctrl K</span></button>
    <button class="dock-btn" :class="{ on: dock.open }" :disabled="!dock.stack.length" :title="!dock.stack.length ? 'Nothing open in the dock' : dock.open ? 'Hide the dock (Esc)' : 'Show the dock again'" data-test="tray-dock" @click="dock.open = !dock.open">
      <component :is="dock.open ? PanelRightClose : PanelRightOpen" :size="14" /> Dock<b v-if="dock.stack.length" class="num count">{{ dock.stack.length }}</b>
    </button>
  </footer>
</template>

<style scoped>
.tray {
  display: flex; align-items: center; gap: .4rem; padding: 0 .4rem 0 .8rem; overflow-x: auto; white-space: nowrap; position: relative; z-index: var(--z-chrome); font-size: .86rem; scrollbar-width: none;
  background: var(--glass-chrome); backdrop-filter: blur(var(--blur-1)) saturate(1.3); border: 1px solid var(--glass-line); border-radius: var(--radius-lg); box-shadow: var(--glass-hi);
}
.lead { flex: none; margin-right: .2rem; }
.hint { font-size: .85rem; }
.pin { display: inline-flex; align-items: center; gap: .4rem; height: 24px; padding: 0 .7rem; background: var(--bg-hover); border: 0; border-radius: var(--radius-pill); box-shadow: var(--glass-hi); color: var(--text-dim); transition: background-color var(--speed-1) var(--ease-move), color var(--speed-1) var(--ease-move); }
.pin :deep(svg) { color: var(--c); }
.pin .swatch { width: 6px; height: 6px; border-radius: 50%; background: var(--c); }
.pin:hover { color: var(--text); background: color-mix(in oklab, var(--c) 16%, transparent); }
.grow { flex: 1; }
.dice-btn { display: inline-flex; align-items: center; gap: .45rem; height: 26px; padding: 0 .8rem; border: 0; border-radius: var(--radius-pill); background: var(--well); color: var(--text-faint); transition: color var(--speed-1) var(--ease-move); }
.dice-btn:hover, .dice-btn.on { color: var(--text); } .dice-btn.on { box-shadow: inset 0 0 0 1px var(--accent-line); }
.dice-btn .expr { max-width: 12rem; overflow: hidden; text-overflow: ellipsis; }
.dice-btn .total { color: var(--text); font-size: .95rem; padding: 0 .2rem; border-radius: var(--radius); }
.search { font-size: .85rem; }
/* The dock floats, so it can always come back from here */
.dock-btn { display: inline-flex; align-items: center; gap: .4rem; height: 26px; padding: 0 .55rem 0 .7rem; border: 0; border-radius: var(--radius-pill); background: var(--bg-hover); box-shadow: var(--glass-hi); color: var(--text-dim); transition: background-color var(--speed-1) var(--ease-move), color var(--speed-1) var(--ease-move); }
.dock-btn:hover:not(:disabled) { color: var(--text); background: var(--bg-active); }
.dock-btn.on { color: var(--text); background: var(--select-bg); box-shadow: var(--select-hi); }
.dock-btn:disabled { opacity: .4; cursor: default; }
.count { min-width: 1.2rem; padding: 0 .3rem; border-radius: var(--radius-pill); background: var(--well); font-size: .75rem; text-align: center; }
/* A pinned item arrives, an unpinned one slips away */
.pin-enter-active { transition: opacity var(--speed-2) var(--ease-enter), transform var(--speed-3) var(--ease-spring); }
.pin-leave-active { transition: opacity var(--speed-1) var(--ease-move); position: absolute; }
.pin-enter-from { opacity: 0; transform: translateY(8px) scale(.9); }
.pin-leave-to { opacity: 0; }
.pin-move { transition: transform var(--speed-2) var(--ease-move); }
</style>
