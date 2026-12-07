<script setup lang="ts">
/**
 * What the automation asks at a turn change: recovery checks and persistent
 * damage; and the reminders for whoever acts. A roll shows its die and what
 * it means first; nothing changes until the GM applies it or picks another.
 */
import { reactive } from 'vue'
import type { Degree } from '@/domain/rules/dcs'
import { DEGREE_LABEL, rollExpression } from '@/domain/rules/rolls'
import { flatCheckDegree, PERSISTENT_ASSISTED_DC, PERSISTENT_DC } from '@/domain/rules/turnEffects'
import { live } from './live'
import { dismissPrompt, resolvePersistent, resolveRecovery } from './turns'

const DEGREES: Degree[] = ['critical-success', 'success', 'failure', 'critical-failure']
const draft = reactive<Record<number, { damage: string; assisted: boolean }>>({})
const of = (id: number) => (draft[id] ??= { damage: '', assisted: false })
/** A d20 rolled for a prompt and not applied yet. */
const rolled = reactive<Record<number, { roll: number; dc: number }>>({})
const d20 = () => Math.floor(Math.random() * 20) + 1
const flatDc = (id: number) => (of(id).assisted ? PERSISTENT_ASSISTED_DC : PERSISTENT_DC)

function rollRecovery(id: number, dc: number) { rolled[id] = { roll: d20(), dc } }
function recovery(id: number, degree: Degree) { const r = rolled[id]; delete rolled[id]; resolveRecovery(id, degree, r?.roll) }
function rollDamage(id: number, formula: string) { const r = rollExpression(formula); if (r) of(id).damage = String(r.total) }
function persistent(id: number, recovered: boolean) { delete rolled[id]; delete draft[id]; resolvePersistent(id, Math.max(0, Number(of(id).damage) || 0), recovered) }
function rollFlat(id: number) { rolled[id] = { roll: d20(), dc: flatDc(id) } }
const ends = (id: number) => { const r = rolled[id]; return !!r && r.roll >= r.dc }
function skip(id: number) { delete rolled[id]; dismissPrompt(id) }
</script>

<template>
  <div v-if="live.turnPrompts.length || live.turnNotes.length" class="prompts" data-test="turn-prompts">
    <p v-for="(n, i) in live.turnNotes" :key="i" class="note">{{ n.text }}</p>
    <div v-for="p in live.turnPrompts" :key="p.id" class="prompt">
      <template v-if="p.kind === 'recovery'">
        <b>{{ p.tokenName }}</b> is dying {{ p.dying }}: recovery check, flat DC {{ p.dc }}
        <span v-if="rolled[p.id]" class="result" data-test="recovery-result">
          rolled <b class="num die">{{ rolled[p.id]!.roll }}</b>: <b>{{ DEGREE_LABEL[flatCheckDegree(rolled[p.id]!.roll, rolled[p.id]!.dc)] }}</b>
        </span>
        <span class="btns">
          <template v-if="rolled[p.id]">
            <button class="btn btn-primary" data-test="apply-recovery" @click="recovery(p.id, flatCheckDegree(rolled[p.id]!.roll, rolled[p.id]!.dc))">Apply</button>
            <button class="btn" @click="rollRecovery(p.id, p.dc)">Roll again</button>
          </template>
          <button v-else class="btn btn-primary" data-test="roll-recovery" @click="rollRecovery(p.id, p.dc)">Roll</button>
          <button v-for="d in DEGREES" :key="d" class="btn" :title="DEGREE_LABEL[d]" @click="recovery(p.id, d)">{{ DEGREE_LABEL[d] }}</button>
        </span>
      </template>
      <template v-else>
        <b>{{ p.tokenName }}</b> takes {{ p.condition.toLowerCase() }}{{ p.formula ? ` (${p.formula})` : '' }}
        <span class="btns">
          <button v-if="p.formula" class="btn" @click="rollDamage(p.id, p.formula)">Roll damage</button>
          <input v-model="of(p.id).damage" class="input num" placeholder="dmg" :aria-label="`Persistent damage to ${p.tokenName}`" />
          <label class="faint"><input v-model="of(p.id).assisted" type="checkbox" /> assisted (DC {{ PERSISTENT_ASSISTED_DC }})</label>
          <template v-if="rolled[p.id]">
            <span class="result" data-test="flat-result">flat check <b class="num die">{{ rolled[p.id]!.roll }}</b> (DC {{ rolled[p.id]!.dc }}): <b>{{ ends(p.id) ? 'it ends' : 'it stays' }}</b></span>
            <button class="btn btn-primary" data-test="apply-flat" @click="persistent(p.id, ends(p.id))">Apply</button>
            <button class="btn" @click="rollFlat(p.id)">Roll again</button>
          </template>
          <button v-else class="btn btn-primary" :title="`Flat check DC ${flatDc(p.id)}`" @click="rollFlat(p.id)">Roll flat check</button>
          <button class="btn" @click="persistent(p.id, true)">It ends</button>
          <button class="btn" @click="persistent(p.id, false)">It stays</button>
        </span>
      </template>
      <button class="btn btn-ghost" title="Leave it to me" @click="skip(p.id)">Skip</button>
    </div>
  </div>
</template>

<style scoped>
.prompts { position: absolute; left: 50%; bottom: .8rem; transform: translateX(-50%); z-index: 5; display: flex; flex-direction: column; gap: .35rem; max-width: min(46rem, 92%); }
.prompt, .note { margin: 0; padding: .45rem .7rem; background: var(--glass-pop); backdrop-filter: blur(var(--blur-3)) saturate(1.3); border: 1px solid var(--accent-line); border-radius: var(--radius-lg); box-shadow: var(--shadow-pop), var(--glass-hi); animation: st-rise var(--speed-2) var(--ease-enter); display: flex; gap: .5rem; align-items: center; flex-wrap: wrap; }
.note { border-color: var(--line-strong); color: var(--text-dim); font-size: .9rem; }
.result { white-space: nowrap; } .die { display: inline-block; min-width: 1.6rem; padding: 0 .3rem; border-radius: 6px; background: var(--accent-soft); color: var(--accent); text-align: center; }
.btns { display: flex; gap: .3rem; align-items: center; flex-wrap: wrap; } .num { width: 4.2rem; }
</style>
