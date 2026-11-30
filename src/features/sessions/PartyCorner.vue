<script setup lang="ts">
/**
 * The party on the session board: a small panel in a corner of the board (move it to another corner
 * or fold it; the campaign remembers). Per character: level, and what a linked player shares (HP, AC,
 * Perception, saves, hero points, conditions). A linked character can be given a hero point here.
 */
import { computed, ref, watch } from 'vue'
import { ChevronDown, ChevronUp, Move, Star, Users } from 'lucide-vue-next'
import type { Character } from '@/domain/schema'
import { partyOf } from '@/data/party'
import { workspace } from '@/data/repo'
import { offerHeroPoints } from '@/services/characterLink/link'
import { notify, reportError } from '@/ui/dialogs'
import { useLive } from '@/ui/useLive'
import { peek } from '@/ui/workbench'

const props = defineProps<{ campaignId: string }>()
type Corner = 'top-right' | 'bottom-right' | 'bottom-left' | 'top-left'
const CORNERS: Corner[] = ['top-right', 'bottom-right', 'bottom-left', 'top-left']
const place = ref<{ corner: Corner; folded: boolean }>({ corner: 'top-right', folded: false })
watch(() => props.campaignId, async (id) => {
  const saved = await workspace.get<{ corner?: Corner; folded?: boolean }>(id, 'board.party', {})
  place.value = { corner: CORNERS.includes(saved.corner as Corner) ? saved.corner as Corner : 'top-right', folded: !!saved.folded }
}, { immediate: true })
function setPlace(patch: Partial<typeof place.value>) {
  place.value = { ...place.value, ...patch }
  void workspace.set(props.campaignId, 'board.party', { ...place.value })
}
const nextCorner = () => setPlace({ corner: CORNERS[(CORNERS.indexOf(place.value.corner) + 1) % CORNERS.length] as Corner })

const party = useLive(() => partyOf(props.campaignId), [] as Character[], [() => props.campaignId])
const sign = (n: number) => (n >= 0 ? `+${n}` : String(n))
const rows = computed(() => party.value.map((c) => {
  const m = c.link?.mirror
  return {
    c, linked: !!c.link,
    hp: m?.basic?.hp ?? null, hero: m?.basic?.heroPoints ?? null, conditions: m?.basic?.conditions ?? [],
    def: m?.defenses ?? null,
  }
}))

async function hero(c: Character) {
  try { await offerHeroPoints(c); notify(`A hero point is on its way to ${c.name}.`, 'ok', 3000) } catch (err) { reportError('Giving a hero point', err) }
}
</script>

<template>
  <aside v-if="party.length" class="party-corner panel" :class="place.corner" data-test="board-party">
    <header>
      <Users :size="14" /><b>Party</b>
      <span class="grow" />
      <button class="btn btn-ghost btn-icon" title="Move to the next corner" aria-label="Move the party panel" data-test="party-move" @click="nextCorner"><Move :size="13" /></button>
      <button class="btn btn-ghost btn-icon" :title="place.folded ? 'Unfold' : 'Fold'" :aria-label="place.folded ? 'Unfold the party panel' : 'Fold the party panel'" data-test="party-fold" @click="setPlace({ folded: !place.folded })"><component :is="place.folded ? ChevronDown : ChevronUp" :size="14" /></button>
    </header>
    <table v-if="!place.folded">
      <thead><tr><th /><th title="Hit points">HP</th><th>AC</th><th title="Perception">Per</th><th title="Fortitude">Fort</th><th title="Reflex">Ref</th><th>Will</th><th title="Hero points">Hero</th><th /></tr></thead>
      <tbody>
        <tr v-for="r in rows" :key="r.c.id" :data-test="`party-row-${r.c.name}`">
          <td class="who">
            <button class="name" :disabled="!r.c.entryId" :title="r.c.entryId ? 'Open beside' : ''" @click="r.c.entryId && peek({ kind: 'entry', id: r.c.entryId })">{{ r.c.name }}</button>
            <span class="faint num">{{ r.c.level }}</span>
            <span v-if="r.conditions.length" class="cond" :title="r.conditions.map(k => `${k.name}${k.value ? ` ${k.value}` : ''}`).join(', ')">{{ r.conditions.map(k => `${k.name}${k.value ? ` ${k.value}` : ''}`).join(', ') }}</span>
          </td>
          <td class="num" :class="{ low: r.hp && r.hp.value * 2 <= r.hp.max }">{{ r.hp ? `${r.hp.value}/${r.hp.max}${r.hp.temp ? ` +${r.hp.temp}` : ''}` : '—' }}</td>
          <td class="num">{{ r.def?.ac ?? '—' }}</td>
          <td class="num">{{ r.def ? sign(r.def.perception) : '—' }}</td>
          <td class="num">{{ r.def ? sign(r.def.fort) : '—' }}</td>
          <td class="num">{{ r.def ? sign(r.def.ref) : '—' }}</td>
          <td class="num">{{ r.def ? sign(r.def.will) : '—' }}</td>
          <td class="num hero">{{ r.hero === null ? '—' : r.hero ? '●'.repeat(r.hero) : '0' }}</td>
          <td><button v-if="r.linked" class="btn btn-ghost btn-icon" title="Give a hero point" data-test="party-hero" @click="hero(r.c)"><Star :size="13" /></button></td>
        </tr>
      </tbody>
    </table>
    <p v-if="!place.folded && !rows.some(r => r.linked)" class="faint hint">Linked players (Play Buddy) share HP, defences and hero points here.</p>
  </aside>
</template>

<style scoped>
.party-corner { position: absolute; z-index: 5; max-width: min(560px, 60%); padding: .35rem .5rem; box-shadow: var(--shadow); font-size: .82rem; }
.top-right { top: .6rem; right: .6rem; } .bottom-right { bottom: .6rem; right: .6rem; } .bottom-left { bottom: .6rem; left: .6rem; } .top-left { top: .6rem; left: .6rem; }
header { display: flex; align-items: center; gap: .35rem; } header b { font-family: var(--font-title); font-size: .88rem; } .grow { flex: 1; }
table { border-collapse: collapse; margin-top: .25rem; width: 100%; }
th { font-weight: 500; color: var(--text-faint); font-size: .72rem; text-align: right; padding: 0 .35rem; }
td { padding: .12rem .35rem; border-top: 1px solid var(--line); text-align: right; white-space: nowrap; }
td.who { text-align: left; white-space: normal; } td.who > .num { margin-left: .35rem; }
.name { background: none; border: 0; padding: 0; color: var(--text); font-weight: 600; } .name:not(:disabled):hover { color: var(--accent); }
.cond { display: block; color: var(--warn); font-size: .74rem; }
.low { color: var(--warn); } .hero { color: var(--accent); letter-spacing: -.1em; }
.hint { margin: .3rem 0 0; font-size: .75rem; }
</style>
