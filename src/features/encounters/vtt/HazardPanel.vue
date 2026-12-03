<script setup lang="ts">
/**
 * The encounter's hazards (domain/rules/hazards.ts). Environmental ones are
 * the place itself and have no token; object ones stand on the map. Each
 * shows how to disable it and its routine, can be shown to the players once
 * noticed, marked over, and given areas: a rectangle drawn on the map or the
 * whole floor. Its areas ask for the save its text names, on its turn when
 * it is complex, when a creature walks in when it is simple.
 */
import { computed } from 'vue'
import { Dices, Eye, EyeOff, Grid2x2, Layers, Megaphone, Pencil, Trash2 } from 'lucide-vue-next'
import { AREA_KIND_LABEL } from '@/domain/rules/areas'
import { hazardEffect, hazardLingering } from '@/domain/rules/hazards'
import type { Hazard } from '@/domain/rules/types'
import { statLinkOf, type Token } from '@/data/encounters'
import { rulesGetMany } from '@/data/rules'
import { confirmDialog, notify } from '@/ui/dialogs'
import { useLive } from '@/ui/useLive'
import { peek } from '@/ui/workbench'
import { md } from '../../compendium/statText'
import { addWholeFloorArea, askHazard, hazardAreas } from './areasLive'
import { live, removeTokens, rollInitiativeFor, updateToken } from './live'
import { startHazardArea } from './tools'

const props = defineProps<{ running: boolean }>()
const emit = defineEmits<{ area: [id: string]; context: [id: string, x: number, y: number] }>()

const ids = computed(() => [...new Set(live.tokens.map(t => statLinkOf(t)?.rulesId).filter((id): id is string => !!id))])
const entries = useLive(async () => new Map((await rulesGetMany(ids.value)).filter((e): e is Hazard => e.kind === 'hazard').map(e => [e.id, e])), new Map<string, Hazard>(), [() => ids.value.join('|')])
const hazardOf = (t: Token): Hazard | null => { const l = statLinkOf(t); return (l && entries.value.get(l.rulesId)) || null }
/** Environmental ones first: they have no token to click on the map. */
const hazards = computed(() => live.tokens.filter(t => t.environment || hazardOf(t)).sort((a, b) => Number(b.environment) - Number(a.environment)))

function openStat(t: Token) {
  live.selectedId = t.id
  const l = statLinkOf(t)
  if (l) peek({ kind: 'rules', id: l.rulesId, adjustment: l.adjustment })
}
async function remove(t: Token) {
  if (!await confirmDialog({ title: `Remove ${t.name}?`, body: `${props.running ? 'It keeps its XP for when the encounter is resolved. ' : ''}Its areas go with it.`, confirmLabel: 'Remove', danger: true })) return
  await removeTokens([t.id], props.running)
}
function draw(t: Token, h: Hazard | null) {
  startHazardArea(t.id, t.name, h ? hazardEffect(h) : null, h ? hazardLingering(h, 'rect') : null)
  notify(`Click one corner square of ${t.name}, then the opposite one. Draw it again for an odd shape.`)
}
function wholeFloor(t: Token, h: Hazard | null) {
  addWholeFloorArea(t.id, t.name, h ? hazardEffect(h) : null, h ? hazardLingering(h, 'map') : null)
}
function ask(t: Token) {
  if (!askHazard(t.id)) notify(`${t.name} has no area with a save yet: give it one, or set the save on its area.`)
}
</script>

<template>
  <section v-if="hazards.length" class="hz-panel" data-test="hazards">
    <span class="eyebrow">Hazards</span>
    <article v-for="t in hazards" :key="t.id" class="hz" :class="{ sel: live.selectedId === t.id, off: t.dead }" :data-hazard="t.name" @click="live.selectedId = t.id" @contextmenu.prevent="live.selectedId = t.id; emit('context', t.id, $event.clientX, $event.clientY)">
      <div class="row top">
        <button class="name" :class="{ hidden: !t.visible }" :title="`Stat block of ${t.name}`" @click.stop="openStat(t)">{{ t.name }}</button>
        <span class="grow" />
        <span v-if="t.initiative !== null" class="num faint" title="Initiative">{{ t.initiative }}</span>
        <button v-else-if="t.takesTurns" class="btn btn-icon" :title="`Roll initiative for ${t.name}`" :aria-label="`Roll initiative for ${t.name}`" @click.stop="rollInitiativeFor(t.id)"><Dices :size="13" /></button>
        <button class="btn btn-icon" :title="t.visible ? 'The players know about it: hide it' : 'Hidden from the players: show it once they notice it'" :aria-label="t.visible ? `Hide ${t.name}` : `Show ${t.name}`" data-test="hazard-visible" @click.stop="updateToken(t.id, { visible: !t.visible })"><Eye v-if="t.visible" :size="13" /><EyeOff v-else :size="13" /></button>
        <label class="faint off-toggle" title="Disabled, avoided or over: out of the turn order, its areas rest" @click.stop><input type="checkbox" :checked="t.dead" :aria-label="`${t.name} is over`" @change="updateToken(t.id, { dead: ($event.target as HTMLInputElement).checked })" /> over</label>
        <button class="btn btn-icon btn-danger" :title="`Remove ${t.name}`" :aria-label="`Remove ${t.name}`" @click.stop="remove(t)"><Trash2 :size="13" /></button>
      </div>
      <span class="faint kind">{{ t.environment ? 'Environment' : 'On the map' }}<template v-if="hazardOf(t)"> · {{ hazardOf(t)!.complex ? 'complex: takes turns' : 'simple: no turns' }}</template></span>
      <!-- eslint-disable vue/no-v-html -- sanitised by renderMarkdown -->
      <div v-if="hazardOf(t)?.disable" class="prose line" v-html="md(`**Disable** ${hazardOf(t)!.disable}`)" />
      <div v-if="hazardOf(t)?.routine" class="prose line" v-html="md(`**Routine** ${hazardOf(t)!.routine}`)" />
      <!-- eslint-enable vue/no-v-html -->
      <div class="row areas">
        <span class="faint">Areas</span>
        <button v-for="a in hazardAreas(t.id)" :key="a.id" class="chip area" :title="`${a.label}: ${a.effect ? `DC ${a.effect.dc} ${a.effect.save}` : 'no save yet'}; click to edit or remove`" @click.stop="emit('area', a.id)"><Pencil :size="10" /> {{ AREA_KIND_LABEL[a.kind] }}</button>
        <span class="grow" />
        <button class="btn btn-icon" :title="`Draw a rectangle for ${t.name} on the map`" :aria-label="`Draw an area for ${t.name}`" @click.stop="draw(t, hazardOf(t))"><Grid2x2 :size="13" /></button>
        <button v-if="!hazardAreas(t.id).some(a => a.kind === 'map')" class="btn btn-icon" :title="`${t.name} covers the whole floor shown`" :aria-label="`${t.name} covers the whole floor`" @click.stop="wholeFloor(t, hazardOf(t))"><Layers :size="13" /></button>
        <button v-if="hazardAreas(t.id).length" class="btn btn-icon" :title="`Ask everyone in ${t.name} for the save now`" :aria-label="`Ask for saves against ${t.name}`" :disabled="t.dead" @click.stop="ask(t)"><Megaphone :size="13" /></button>
      </div>
    </article>
  </section>
</template>

<style scoped>
.hz-panel { display: flex; flex-direction: column; gap: .35rem; padding: .5rem .6rem; border-bottom: var(--frame); max-height: 45vh; overflow: auto; } .eyebrow { color: var(--accent); }
.hz { display: flex; flex-direction: column; gap: .2rem; padding: .35rem .45rem; border-radius: var(--radius); border: 1px solid var(--line); cursor: default; }
.hz.sel { background: var(--accent-soft); } .hz.off { opacity: .55; }
.row { display: flex; align-items: center; gap: .35rem; flex-wrap: wrap; } .row.top { flex-wrap: nowrap; } .grow { flex: 1; }
.kind { font-size: .72rem; margin-top: -.15rem; }
.name { background: none; border: 0; padding: 0; text-align: left; font-weight: 600; color: #e8924a; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.name:hover { text-decoration: underline; } .name.hidden { font-style: italic; }
.off-toggle { display: flex; align-items: center; gap: .2rem; font-size: .75rem; }
.line { font-size: .8rem; margin: 0; } .line :deep(p) { margin: 0; }
.areas { font-size: .75rem; } .area { display: inline-flex; align-items: center; gap: .2rem; cursor: pointer; border: 0; }
</style>
