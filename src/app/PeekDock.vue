<script setup lang="ts">
/** The peek dock: entries and stat blocks open here, beside what you are doing. */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Maximize2, Pin, PinOff, X } from 'lucide-vue-next'
import { entries, getRow } from '@/data/repo'
import EntryView from '@/features/world/EntryView.vue'
import RulesView from '@/features/compendium/RulesView.vue'
import { ENTRY_TYPE_INFO } from '@/ui/entryTypes'
import { morph } from '@/ui/morph'
import { useLive } from '@/ui/useLive'
import { closeDock, closePeek, dock, isPinned, togglePin, type PeekTarget } from '@/ui/workbench'

const router = useRouter()
const box = ref<HTMLElement | null>(null)
const current = computed<PeekTarget | undefined>(() => dock.stack[dock.active])

/** Names for the tabs. */
const titles = useLive(async () => {
  const out: { label: string; type: string; color: string }[] = []
  for (const t of dock.stack) {
    if (t.kind === 'entry') {
      const e = await entries.get(t.id)
      out.push({ label: e?.name ?? 'Gone', type: e?.type ?? '', color: e ? ENTRY_TYPE_INFO[e.type].color : 'var(--text-faint)' })
    } else {
      const r = await getRow('rules', t.id)
      out.push({ label: r?.name ?? 'Gone', type: r?.kind ?? '', color: 'var(--accent-2)' })
    }
  }
  return out
}, [], [() => dock.stack.map(t => t.id).join('|')])

function pinCurrent() {
  const t = current.value, title = titles.value[dock.active]
  if (t && title) void togglePin({ ...t, label: title.label, type: title.type })
}

/** Opens what the dock shows as a page: the dock grows into it and steps aside (the tray's Dock button brings it back). */
async function openFull() {
  const t = current.value
  if (!t) return
  const to = t.kind === 'rules'
    ? await getRow('rules', t.id).then(r => (r ? { name: 'compendium', query: { kind: r.kind, id: r.id } } : null))
    : await entries.get(t.id).then(e => (e ? { name: 'entry', params: { campaignId: e.campaignId, entryId: e.id } } : null))
  if (!to) return
  await morph(box.value, async () => { closeDock(); await router.push(to) })
}
</script>

<template>
  <Transition name="dock">
    <aside v-if="dock.open && current" ref="box" class="dock" aria-label="Peek" :style="{ '--c': titles[dock.active]?.color ?? 'var(--accent)' }">
      <div class="tabs">
        <TransitionGroup name="tab" tag="div" class="tab-well">
          <button v-for="(t, i) in dock.stack" :key="`${t.kind}:${t.id}`" class="tab" :class="{ on: i === dock.active }" :style="{ '--c': titles[i]?.color }" @click="dock.active = i" @auxclick.middle="closePeek(i)">
            <i class="swatch" /><span class="tab-label">{{ titles[i]?.label ?? '…' }}</span>
            <X :size="12" class="tab-x" @click.stop="closePeek(i)" />
          </button>
        </TransitionGroup>
        <span class="grow" />
        <button class="btn btn-ghost btn-icon" :title="isPinned(current) ? 'Unpin from the tray' : 'Pin to the tray'" @click="pinCurrent"><component :is="isPinned(current) ? PinOff : Pin" :size="15" /></button>
        <button class="btn btn-ghost btn-icon" title="Open as a page" @click="void openFull()"><Maximize2 :size="15" /></button>
        <button class="btn btn-ghost btn-icon close" title="Close the dock (Esc)" @click="closeDock"><X :size="15" /></button>
      </div>
      <div :key="`${current.kind}:${current.id}`" class="body">
        <EntryView v-if="current.kind === 'entry'" :entry-id="current.id" />
        <RulesView v-else :rules-id="current.id" :adjustment="current.adjustment" :rank="current.rank" @gone="closePeek(dock.active)" />
      </div>
    </aside>
  </Transition>
</template>

<style scoped>
/* Floats over the page: the deepest glass, tinted at the top by what it shows */
.dock {
  width: var(--dock-w); max-height: 100%; display: flex; flex-direction: column; min-height: 0; position: relative; z-index: var(--z-dock); transform-origin: right center;
  background: radial-gradient(420px 180px at 18% 0%, color-mix(in oklab, var(--c) 16%, transparent), transparent 72%), var(--glass-dock);
  backdrop-filter: blur(var(--blur-2)) saturate(1.4); border: 1px solid var(--glass-line-strong); border-radius: var(--radius-xl); box-shadow: var(--shadow-dock), var(--glass-hi);
}
.tabs { display: flex; align-items: center; gap: 2px; padding: .5rem .5rem 0; flex: none; min-width: 0; }
.tab-well { display: flex; gap: 2px; padding: 3px; min-width: 0; overflow-x: auto; scrollbar-width: none; background: var(--well); border-radius: var(--radius-pill); }
.tab { display: flex; align-items: center; gap: .45rem; max-width: 150px; flex: none; padding: .25rem .5rem .25rem .7rem; background: transparent; border: 0; border-radius: var(--radius-pill); color: var(--text-faint); font-size: .86rem; transition: background-color var(--speed-1) var(--ease-move), color var(--speed-1) var(--ease-move); }
.tab:hover { color: var(--text-dim); }
.tab.on { color: var(--text); background: var(--tab-active); box-shadow: var(--glass-hi); }
.swatch { width: 6px; height: 6px; flex: none; border-radius: 50%; background: var(--c, var(--accent)); }
.tab-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tab-x { opacity: 0; flex: none; transition: opacity var(--speed-1) var(--ease-move); } .tab:hover .tab-x, .tab.on .tab-x { opacity: .55; } .tab-x:hover { opacity: 1 !important; }
.grow { flex: 1; }
.close { background: var(--bg-hover); }
.body { flex: 1; overflow: auto; min-height: 0; }

/* Enter: drift in from the right edge (Tome) or snap into focus (Star); leave fast */
.dock-enter-active { transition: opacity var(--speed-2) var(--ease-enter), transform var(--speed-3) var(--ease-spring), filter var(--speed-2) var(--ease-enter); }
.dock-leave-active { transition: opacity var(--speed-1) var(--ease-move), transform var(--speed-1) var(--ease-move), filter var(--speed-1) var(--ease-move); }
.dock-enter-from { opacity: var(--enter-opacity); transform: translateX(var(--enter-dx)) scale(var(--enter-scale)); filter: blur(var(--enter-blur)); }
.dock-leave-to { opacity: 0; transform: translateX(calc(var(--enter-dx) * .6)) scale(var(--enter-scale)); filter: blur(calc(var(--enter-blur) * .5)); }
/* Switching tabs: the old content goes at once (nothing to click by mistake), the new fades in */
.body { animation: st-fade var(--speed-1) var(--ease-move); }
/* A new tab opens out of the well */
.tab-enter-active { transition: max-width var(--speed-2) var(--ease-enter), opacity var(--speed-2) var(--ease-enter); }
.tab-enter-from { max-width: 0; opacity: 0; }
.tab-leave-active { display: none; }
.tab-move { transition: transform var(--speed-2) var(--ease-move); }
</style>
