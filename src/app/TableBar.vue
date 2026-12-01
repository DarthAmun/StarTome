<script setup lang="ts">
/**
 * The table bar: on top of every screen while a session of the open campaign
 * is running. Log what happened from anywhere (Alt+L puts the cursor here),
 * see the round and whose turn it is when an encounter is open, and the party.
 */
import { computed, onMounted, onUnmounted, ref, watchEffect } from 'vue'
import { useRoute } from 'vue-router'
import { PenLine } from 'lucide-vue-next'
import type { Character } from '@/domain/schema'
import { partyOf } from '@/data/party'
import { addLog, sessions } from '@/data/sessions'
import { live } from '@/features/encounters/vtt/live'
import { order, round } from '@/features/encounters/vtt/turns'
import { boardMemory } from '@/features/sessions/board'
import { notify, reportError } from '@/ui/dialogs'
import { useLive } from '@/ui/useLive'
import { campaignId, sessionRunning } from '@/ui/workbench'
import SessionTimer from './SessionTimer.vue'

const route = useRoute()
const session = useLive(() => (campaignId.value ? sessions.running(campaignId.value) : Promise.resolve(null)), null, [campaignId])
const party = useLive(() => (campaignId.value ? partyOf(campaignId.value) : Promise.resolve([])), [], [campaignId])
/** What a linked player shares (Play Buddy): HP, hero points and conditions ride along in the bar. */
const shared = (c: Character) => c.link?.mirror?.basic ?? null
const sharedTitle = (c: Character) => { const b = shared(c); return b ? `Level ${c.level} · ${b.hp.value}/${b.hp.max} HP${b.hp.temp ? ` +${b.hp.temp}` : ''}${b.heroPoints !== null ? ` · ${b.heroPoints} hero ${b.heroPoints === 1 ? 'point' : 'points'}` : ''}${b.conditions.length ? ` · ${b.conditions.map(k => `${k.name}${k.value ? ` ${k.value}` : ''}`).join(', ')}` : ''}` : '' }
const text = ref('')
watchEffect(() => { sessionRunning.value = !!session.value })
onUnmounted(() => { sessionRunning.value = false })
/** Width of a shared HP bar, 0–100. */
const hpPct = (c: Character) => { const b = shared(c); return b && b.hp.max ? Math.max(0, Math.min(100, Math.round((b.hp.value / b.hp.max) * 100))) : 0 }
const hpTone = (c: Character) => { const p = hpPct(c); return p < 25 ? 'var(--danger)' : p < 50 ? 'var(--warn)' : 'var(--ok)' }
const input = ref<HTMLInputElement | null>(null)
/** On the session's own board the capture bar there does the logging. */
const onBoard = computed(() => route.name === 'session' && route.params.sessionId === session.value?.id)
const fight = computed(() => (live.encounter?.status === 'active' && live.encounter.campaignId === campaignId.value ? { name: live.encounter.name, id: live.encounter.id, round: round.value, acting: order.value.find(t => t.id === live.activeId)?.name ?? null } : null))

async function log() {
  const s = session.value, body = text.value.trim()
  if (!s || !body) return
  try {
    // Onto the panel last selected on the board (the scene in play), else improvised
    const target = (await sessions.panels(s.id)).find(p => p.id === boardMemory(s.id).selectedId && p.kind !== 'log' && p.kind !== 'frame') ?? null
    await addLog(s, body, { attachTo: target })
    text.value = ''
    notify(target ? `Logged on “${target.title || target.kind}”.` : 'Logged.', 'ok', 2500)
  } catch (err) { reportError('Logging', err) }
}
function key(e: KeyboardEvent) { if (e.altKey && e.key.toLowerCase() === 'l' && session.value) { e.preventDefault(); input.value?.focus() } }
onMounted(() => window.addEventListener('keydown', key))
onUnmounted(() => window.removeEventListener('keydown', key))
</script>

<template>
  <Transition name="bar">
    <div v-if="session" class="table-bar" data-test="table-bar">
      <RouterLink class="now" :to="{ name: 'session', params: { campaignId: session.campaignId, sessionId: session.id } }" title="Open the running session's board"><i class="live-dot" /><span class="live">Live</span><span class="name">{{ session.name }}</span></RouterLink>
      <label v-if="!onBoard" class="capture">
        <PenLine :size="14" />
        <input ref="input" v-model="text" placeholder="What happened? Enter logs it (Alt+L)" aria-label="Log to the running session" @keydown.enter="log" />
        <span class="kbd">Enter</span>
      </label>
      <span v-else class="grow" />
      <RouterLink v-if="fight" class="fight" :to="{ name: 'encounter', params: { campaignId: session.campaignId, encounterId: fight.id } }" :title="fight.name"><b class="num">R{{ fight.round }}</b><template v-if="fight.acting"><span class="faint">Turn</span> <b>{{ fight.acting }}</b></template><span v-else class="dim">{{ fight.name }}</span></RouterLink>
      <SessionTimer />
      <span class="party">
        <template v-for="c in party" :key="c.id">
          <span v-if="shared(c)" class="pc" :title="sharedTitle(c)">
            <span class="pc-top"><span class="pc-name">{{ c.name }}</span><span class="num hp" :class="{ low: shared(c)!.hp.value * 2 <= shared(c)!.hp.max }">{{ shared(c)!.hp.value }}/{{ shared(c)!.hp.max }}</span></span>
            <span class="bar-track"><span class="bar-fill" :style="{ width: `${hpPct(c)}%`, background: hpTone(c) }" /></span>
            <span class="pc-sub"><span v-if="shared(c)!.conditions.length" class="cond">{{ shared(c)!.conditions.map(k => `${k.name}${k.value ? ` ${k.value}` : ''}`).join(', ') }}</span><span v-else class="faint">—</span><span v-if="shared(c)!.heroPoints" class="hero" title="Hero points">{{ '●'.repeat(shared(c)!.heroPoints ?? 0) }}</span></span>
          </span>
          <span v-else class="chip" :title="`${c.role === 'pc' ? 'Level' : 'Companion, level'} ${c.level}`">{{ c.name }} <b class="num">{{ c.level }}</b></span>
        </template>
      </span>
    </div>
  </Transition>
</template>

<style scoped>
.table-bar {
  margin-bottom: var(--gutter); display: flex; align-items: center; gap: .9rem; height: var(--bar-h); padding: 0 .6rem 0 .9rem; min-width: 0; position: relative; z-index: var(--z-chrome);
  background: var(--live-glow), var(--glass-chrome); backdrop-filter: blur(var(--blur-1)) saturate(1.3); border: 1px solid var(--live-line); border-radius: var(--radius-lg); box-shadow: var(--glass-hi);
}
/* "Live" and the session's name in one pill, everything on one centre line */
.now {
  display: flex; align-items: center; gap: .5rem; flex: none; height: 28px; padding: 0 .8rem 0 .7rem; line-height: 1; color: var(--text); white-space: nowrap;
  border-radius: var(--radius-pill); background: var(--live-soft); box-shadow: var(--glass-hi), inset 0 0 0 1px color-mix(in oklab, var(--live) 22%, transparent);
  transition: background-color var(--speed-1) var(--ease-move);
}
.now:hover { text-decoration: none; background: color-mix(in oklab, var(--live) 24%, transparent); } .now:hover .name { color: var(--text); }
.live { font-size: .78rem; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; }
.name { display: block; padding-left: .5rem; border-left: 1px solid color-mix(in oklab, var(--live) 30%, transparent); font-family: var(--font-title); font-size: .86rem; line-height: 1.1; color: var(--text-dim); max-width: 14rem; overflow: hidden; text-overflow: ellipsis; transition: color var(--speed-1) var(--ease-move); }
.capture {
  flex: 1; max-width: 32rem; height: 30px; display: flex; align-items: center; gap: .5rem; padding: 0 .4rem 0 .8rem; color: var(--text-faint);
  background: var(--well); border: 1px solid var(--glass-line); border-radius: var(--radius-pill); box-shadow: inset 0 1px 2px rgb(0 0 0 / .18);
  transition: border-color var(--speed-1) var(--ease-move), box-shadow var(--speed-1) var(--ease-move);
}
.capture:focus-within { border-color: var(--glass-line-strong); box-shadow: var(--focus-ring); }
.capture input { flex: 1; min-width: 0; background: none; border: 0; outline: none; box-shadow: none; color: var(--text); }
.grow { flex: 1; }
.fight { display: flex; align-items: center; gap: .45rem; flex: none; height: 28px; padding: 0 .8rem; border-radius: var(--radius-pill); background: var(--bg-hover); box-shadow: var(--glass-hi); color: var(--text); white-space: nowrap; font-size: .9rem; max-width: 16rem; overflow: hidden; }
.fight:hover { text-decoration: none; background: var(--bg-active); }
.party { display: flex; align-items: center; gap: .9rem; overflow: hidden; margin-left: auto; min-width: 0; }
.party .chip { white-space: nowrap; }
.pc { display: flex; flex-direction: column; gap: 2px; width: 6.8rem; flex: none; }
.pc-top { display: flex; align-items: baseline; gap: .4rem; } .pc-name { font-size: .88rem; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hp { margin-left: auto; font-size: .78rem; color: var(--text-dim); } .hp.low { color: var(--warn); }
.bar-track { position: relative; height: 4px; background: var(--well); border-radius: var(--radius-pill); overflow: hidden; }
.bar-fill { position: absolute; inset: 0 auto 0 0; border-radius: var(--radius-pill); transition: width var(--speed-3) var(--ease-move), background-color var(--speed-3) var(--ease-move); }
.pc-sub { display: flex; gap: .3rem; font-size: .74rem; white-space: nowrap; overflow: hidden; }
.cond { color: var(--warn); overflow: hidden; text-overflow: ellipsis; } .hero { margin-left: auto; color: var(--accent-text); letter-spacing: -.1em; }
/* Arrives from above as the session goes live, leaves quickly */
.bar-enter-active { transition: opacity var(--speed-3) var(--ease-enter), transform var(--speed-3) var(--ease-spring); }
.bar-leave-active { transition: opacity var(--speed-1) var(--ease-move); }
.bar-enter-from { opacity: 0; transform: translateY(-10px) scale(var(--enter-scale)); }
.bar-leave-to { opacity: 0; }
</style>
