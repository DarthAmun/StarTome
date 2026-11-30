<script setup lang="ts">
/**
 * Statistics: what a campaign (or all of them) amounts to. Entries written, sessions played and
 * encounters resolved per month; XP and treasure as running totals; entries by type; the entries the
 * others name most. Numbers from domain/statistics.ts.
 */
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { GameId } from '@/domain/game'
import { formatMoney } from '@/domain/rules/format'
import type { EntryType } from '@/domain/schema'
import { computeStats, type MonthRow } from '@/domain/statistics'
import { statisticsOf } from '@/data/statistics'
import { ENTRY_TYPE_INFO } from '@/ui/entryTypes'
import { useLive } from '@/ui/useLive'
import { campaign, campaignId, campaigns, peek } from '@/ui/workbench'
import BarList from './BarList.vue'
import ColumnChart from './ColumnChart.vue'
import RunningChart from './RunningChart.vue'

const router = useRouter()
const scope = ref<'campaign' | 'all'>('campaign')
const ids = computed(() => (scope.value === 'all' ? campaigns.value.map(c => c.id) : campaignId.value ? [campaignId.value] : []))
const empty = computeStats({ entries: [], encounters: [], ledger: [], links: [] })
const stats = useLive(() => (ids.value.length ? statisticsOf(ids.value) : Promise.resolve(empty)), empty, [() => ids.value.join('|')])

/** Treasure is shown in the game's money; across campaigns of both games it is left out. */
const games = computed(() => new Set(campaigns.value.filter(c => ids.value.includes(c.id)).map(c => c.game)))
const game = computed<GameId | null>(() => (games.value.size === 1 ? [...games.value][0] as GameId : null))
const money = (cp: number) => formatMoney({ cp }, game.value ?? 'pf2e')
const milestone = computed(() => scope.value === 'campaign' && campaign.value?.rules.advancement === 'milestone')

const short = (m: string) => { const d = new Date(`${m}-01T00:00:00Z`); return d.toLocaleDateString(undefined, { month: 'short', timeZone: 'UTC' }) + (m.endsWith('-01') ? ` ’${m.slice(2, 4)}` : '') }
const long = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })
const series = (key: keyof Omit<MonthRow, 'month'>) => stats.value.months.map((r, i) => ({ label: i === 0 && !r.month.endsWith('-01') ? `${short(r.month)} ’${r.month.slice(2, 4)}` : short(r.month), long: long(r.month), value: r[key] }))

const tiles = computed(() => {
  const t = stats.value.totals
  return [
    { label: 'Sessions played', value: String(t.sessions), sub: stats.value.sessionGapDays !== null ? `one every ${stats.value.sessionGapDays} days` : '' },
    { label: 'Entries', value: String(t.entries), sub: '' },
    { label: 'Encounters resolved', value: String(t.encounters), sub: '' },
    milestone.value ? { label: 'Levels gained', value: String(t.levels), sub: 'milestones' } : { label: 'XP per character', value: String(t.xp), sub: t.levels ? `${t.levels} levels gained` : '' },
    ...(game.value ? [{ label: 'Treasure awarded', value: money(t.treasureCp), sub: '' }] : []),
  ]
})
const types = computed(() => stats.value.byType.map(r => ({ key: r.type, label: ENTRY_TYPE_INFO[r.type].plural, value: r.count, color: ENTRY_TYPE_INFO[r.type].color, icon: ENTRY_TYPE_INFO[r.type].icon })))
const linked = computed(() => stats.value.mostLinked.map(r => ({ key: r.id, label: r.name, value: r.count, color: ENTRY_TYPE_INFO[r.type as EntryType].color, icon: ENTRY_TYPE_INFO[r.type as EntryType].icon, title: `Named by ${r.count} ${r.count === 1 ? 'entry' : 'entries'}` })))
</script>

<template>
  <div class="page stats" data-test="statistics">
    <header class="head">
      <div>
        <div class="eyebrow">{{ scope === 'all' ? `${ids.length} campaigns` : campaign?.name }}</div>
        <h1>Statistics</h1>
      </div>
      <div class="seg" role="group" aria-label="Which campaigns">
        <button :class="{ on: scope === 'campaign' }" @click="scope = 'campaign'">This campaign</button>
        <button :class="{ on: scope === 'all' }" data-test="stats-all" @click="scope = 'all'">All campaigns</button>
      </div>
    </header>

    <div class="tiles">
      <div v-for="t in tiles" :key="t.label" class="tile panel" :data-test="`tile-${t.label}`">
        <div class="eyebrow">{{ t.label }}</div>
        <b class="num big">{{ t.value }}</b>
        <span class="faint">{{ t.sub }}</span>
      </div>
    </div>

    <p v-if="!stats.months.length" class="faint">Nothing to count yet: write entries, play sessions, resolve encounters.</p>
    <template v-else>
      <section class="panel block">
        <div class="eyebrow">Per month</div>
        <div class="trio">
          <ColumnChart title="Entries written" unit="entries" :rows="series('entries')" />
          <ColumnChart title="Sessions played" unit="sessions" :rows="series('sessions')" />
          <ColumnChart title="Encounters resolved" unit="encounters" :rows="series('encounters')" />
        </div>
      </section>
      <section class="pair">
        <div class="panel block"><RunningChart :title="milestone ? 'XP per character (milestone campaign)' : 'XP per character'" :points="stats.xp" :format="v => `${v} XP`" /></div>
        <div v-if="game" class="panel block"><RunningChart title="Treasure awarded" :points="stats.treasure" :format="money" /></div>
      </section>
      <section class="pair">
        <div class="panel block"><BarList title="Entries by type" :rows="types" empty="No entries yet." @pick="() => router.push({ name: 'world', params: { campaignId } })" /></div>
        <div class="panel block"><BarList title="Most named" :rows="linked" empty="No entry names another yet. Write {{ to link." @pick="id => peek({ kind: 'entry', id })" /></div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.head { display: flex; justify-content: space-between; align-items: end; gap: 1rem; margin-bottom: 1.2rem; flex-wrap: wrap; }
.seg { display: flex; border: var(--frame); border-radius: var(--radius); overflow: hidden; } .seg button { background: none; border: 0; padding: .3rem .8rem; color: var(--text-dim); } .seg button.on { background: var(--accent); color: var(--accent-ink); font-weight: 600; }
.tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: .8rem; margin-bottom: 1rem; }
.tile { padding: .8rem 1rem; display: flex; flex-direction: column; gap: .15rem; }
.big { font-size: 1.7rem; line-height: 1.1; font-family: var(--font-title); }
.block { padding: .9rem 1.1rem; margin-bottom: 1rem; min-width: 0; }
.trio { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1.4rem; margin-top: .4rem; }
.pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(22rem, 1fr)); gap: 1rem; } .pair .block { margin-bottom: 0; } .pair + .pair, .pair { margin-bottom: 1rem; }
</style>
