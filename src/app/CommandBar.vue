<script setup lang="ts">
/**
 * The command bar (Ctrl+K): go anywhere; find entries, encounters, graphs and session panels of
 * the open campaign (or, without the campaign chip, of all of them) and compendium entries.
 * Enter opens an entry in the dock, so a lookup never leaves the screen you are on; Shift+Enter
 * opens its page, Ctrl+Enter a new window, Alt+Enter pins it to the tray. `#tag` filters by tag.
 */
import type MiniSearch from 'minisearch'
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ExternalLink, Pin as PinIcon, Search, X } from 'lucide-vue-next'
import { parseCommand } from '@/domain/commands'
import { rollDice } from '@/ui/dice'
import type { Entry } from '@/domain/schema'
import { createEntry, deleteEntry, saveEntry } from '@/data/entries'
import { confirmDialog, notify, reportError } from '@/ui/dialogs'
import { searchRows } from '@/data/searchRows'
import { rulesSearch } from '@/data/rules'
import { DC_STEPS } from '@/domain/rules/dcs'
import { RULES_KIND_CONFIG, type RulesEntity } from '@/domain/rules/types'
import { fieldChange } from '@/features/world/fields'
import { ENTRY_TYPE_INFO } from '@/ui/entryTypes'
import { boardMemory } from '@/features/sessions/board'
import { campaign, campaignId, campaigns, closePeek, commandBarOpen, dock, isPinned, patchSettings, peek, togglePin, type Pin } from '@/ui/workbench'
import { PLACES, UTILITIES } from './places'
import { findDocs, KIND_LABEL, makeIndex, searchDocs, type SearchDoc } from './searchIndex'

interface Hit {
  key: string; group: string; label: string; sub: string; color: string; run: (full: boolean) => void
  /** Where its own page is, for "open in a new window". */
  href?: string
  /** What goes on the tray (entries of the open campaign, compendium entries). */
  pin?: Pin
}

const router = useRouter()
const dialog = ref<HTMLDialogElement | null>(null)
const input = ref<HTMLInputElement | null>(null)
const query = ref('')
const cursor = ref(0)
const rules = shallowRef<RulesEntity[]>([])
let index: MiniSearch<SearchDoc> | null = null
/** Bumped when the index is (re)built: `index` itself is not reactive, so the results read this to update once it is there. */
const indexVersion = ref(0)
let byKey = new Map<string, SearchDoc>()
const byId = shallowRef(new Map<string, Entry>())
/** The campaign searched; null searches all of them. Set to the open campaign each time the bar opens. */
const scope = ref<string | null>(null)
const campaignName = (id: string) => campaigns.value.find(c => c.id === id)?.name ?? ''

/** Resolves when the entries of the open campaign are read: Enter waits for it, so a command typed at once still finds the entry it is about. */
let ready: Promise<void> = Promise.resolve()
let loaded = false

watch(commandBarOpen, (open) => {
  if (!open) { dialog.value?.close(); return }
  query.value = ''; cursor.value = 0; rules.value = []; scope.value = campaignId.value
  dialog.value?.showModal()
  void nextTick(() => input.value?.focus())
  // Built when the bar opens: a few hundred entries index in milliseconds, and it is never stale
  loaded = false
  ready = (async () => {
    const rows = await searchRows()
    byId.value = new Map(rows.entries.map(e => [e.id, e]))
    const docs = searchDocs(rows)
    byKey = new Map(docs.map(d => [d.key, d]))
    index = makeIndex(docs)
    indexVersion.value++
  })().catch(err => reportError('Reading the entries', err)).finally(() => { loaded = true })
})

watch(query, async (q) => {
  cursor.value = 0
  const game = campaign.value?.game
  const found = q.trim().length < 2 ? [] : await rulesSearch(q, 8, game ? [game] : undefined)
  if (query.value === q) rules.value = found
})

/** The entry open in the dock: what rename, append, delete and favourite act on. */
const docked = computed(() => { const t = dock.open ? dock.stack[dock.active] : undefined; return t?.kind === 'entry' ? byId.value.get(t.id) ?? null : null })

/** A typed command, as the first thing offered. */
function commandHit(): Hit | null {
  const cmd = parseCommand(query.value, campaign.value?.game)
  if (!cmd) return null
  const hit = (label: string, sub: string, run: () => void | Promise<unknown>): Hit => ({ key: `cmd:${cmd.kind}`, group: 'Do', label, sub, color: 'var(--accent-2)', run: () => { void Promise.resolve(run()).catch(err => reportError(label, err)) } })
  const e = docked.value
  switch (cmd.kind) {
    case 'new': return campaignId.value ? hit(`New ${ENTRY_TYPE_INFO[cmd.type].label}${cmd.name ? `: ${cmd.name}` : ''}`, 'creates it and opens it beside', async () => { peek({ kind: 'entry', id: (await createEntry(campaignId.value ?? '', cmd.type, cmd.name || undefined)).id }) }) : null
    case 'roll': return hit(`Roll ${cmd.expr}`, 'dice', () => { if (!rollDice(cmd.expr)) notify(`“${cmd.expr}” is not a dice expression.`, 'error') })
    case 'dc': {
      const step = cmd.dc.step ? ` ${DC_STEPS.find(x => x.key === cmd.dc.step)?.label.toLowerCase() ?? cmd.dc.step}` : ''
      const what = cmd.dc.kind === 'level' ? `level ${cmd.dc.level}${step}` : `${cmd.dc.rank}${step}`
      return hit(`DC ${cmd.dc.dc}`, what, () => notify(`DC ${cmd.dc.dc} (${what})`, 'ok', 15000))
    }
    case 'mode': return hit(`${cmd.mode === 'light' ? 'Light' : 'Dark'} mode`, 'settings', () => patchSettings({ mode: cmd.mode }))
    case 'rename': return e ? hit(`Rename “${e.name}” to “${cmd.name}”`, 'texts that name it are rewritten', () => saveEntry(e.id, { name: cmd.name })) : null
    case 'set': {
      const change = e ? fieldChange(e.type, cmd.text) : null
      return e && change ? hit(`Set ${change.label} of “${e.name}” to ${change.shown}`, 'changes the entry open beside', () => saveEntry(e.id, { data: { [change.key]: change.value } })) : null
    }
    case 'append': return e ? hit(`Add to “${e.name}”`, cmd.text, () => saveEntry(e.id, { body: `${e.body.trimEnd()}${e.body.trim() ? '\n\n' : ''}${cmd.text}` })) : null
    case 'favorite': return e ? hit(`${e.favorite ? 'Remove' : 'Add'} “${e.name}” ${e.favorite ? 'from' : 'to'} favourites`, '', () => saveEntry(e.id, { favorite: !e.favorite })) : null
    case 'delete': return e ? hit(`Delete “${e.name}”…`, 'asks first', async () => {
      if (!await confirmDialog({ title: `Delete “${e.name}”?`, body: 'The entry, its history and its pins are removed.', confirmLabel: 'Delete', danger: true })) return
      await deleteEntry(e.id)
      const at = dock.stack.findIndex(t => t.kind === 'entry' && t.id === e.id)
      if (at >= 0) closePeek(at)
    }) : null
  }
}

/** A found entry, encounter, graph or session panel as a hit, opened where it lives. */
function docHit(d: SearchDoc): Hit {
  const here = d.campaignId === campaignId.value
  const where = scope.value ? '' : ` · ${campaignName(d.campaignId)}`
  if (d.kind === 'entry') {
    const info = ENTRY_TYPE_INFO[d.type as keyof typeof ENTRY_TYPE_INFO]
    const route = { name: 'entry', params: { campaignId: d.campaignId, entryId: d.id } }
    return {
      key: d.key, group: KIND_LABEL.entry, label: d.name, sub: `${info?.label ?? d.type}${where}`, color: info?.color ?? 'var(--text-dim)', href: router.resolve(route).href,
      pin: here ? { kind: 'entry', id: d.id, label: d.name, type: d.type } : undefined,
      // An entry of another campaign opens as its page there: the dock belongs to the open campaign
      run: full => (full || !here ? void router.push(route) : peek({ kind: 'entry', id: d.id })),
    }
  }
  if (d.kind === 'encounter') {
    const route = { name: 'encounter', params: { campaignId: d.campaignId, encounterId: d.id } }
    return { key: d.key, group: KIND_LABEL.encounter, label: d.name, sub: `${d.type}${where}`, color: 'var(--danger)', href: router.resolve(route).href, run: () => void router.push(route) }
  }
  if (d.kind === 'graph') {
    const route = { name: 'graphs', params: { campaignId: d.campaignId, graphId: d.id } }
    return { key: d.key, group: KIND_LABEL.graph, label: d.name, sub: `relationship graph${where}`, color: 'var(--accent-2)', href: router.resolve(route).href, run: () => void router.push(route) }
  }
  const route = d.sessionId ? { name: 'session', params: { campaignId: d.campaignId, sessionId: d.sessionId } } : { name: 'sessions', params: { campaignId: d.campaignId } }
  return {
    key: d.key, group: KIND_LABEL.panel, label: d.name, sub: `${d.type} · ${d.sessionId ? d.sessionName || 'session' : 'drawer'}${where}`, color: 'var(--t-session)', href: router.resolve(route).href,
    // On its board, the panel is selected
    run: () => { if (d.sessionId) boardMemory(d.sessionId).selectedId = d.id; void router.push(route) },
  }
}

function newWindow(hit: Hit | undefined) {
  if (!hit?.href) return
  commandBarOpen.value = false
  window.open(hit.href, '_blank', 'noopener')
}
async function pinHit(hit: Hit | undefined) {
  if (!hit?.pin) return
  const was = isPinned(hit.pin)
  await togglePin(hit.pin)
  notify(was ? `“${hit.label}” is off the tray.` : `“${hit.label}” is on the tray.`, 'ok', 2500)
}

const hits = computed<Hit[]>(() => {
  const q = query.value.trim().toLowerCase()
  const out: Hit[] = []
  const cmd = commandHit()
  if (cmd) out.push(cmd)
  const go = (name: string, needsCampaign: boolean) => () => {
    if (needsCampaign && !campaignId.value) return
    void router.push(needsCampaign ? { name, params: { campaignId: campaignId.value } } : { name })
  }
  for (const p of [...PLACES, ...UTILITIES]) {
    if (p.campaign && !campaignId.value) continue
    if (!q || p.label.toLowerCase().includes(q) || p.aliases.some(a => a.startsWith(q))) {
      out.push({ key: `place:${p.name}`, group: 'Go to', label: p.label, sub: p.phase ? `phase ${p.phase}` : p.holds, color: 'var(--accent)', run: go(p.name, p.campaign) })
    }
  }
  if (q && indexVersion.value && index) {
    // Grouped by kind, best match first within each
    const order: SearchDoc['kind'][] = ['entry', 'encounter', 'graph', 'panel']
    const found = findDocs(index, byKey, q, scope.value)
    for (const k of order) for (const d of found) if (d.kind === k) out.push(docHit(d))
    if (!q.startsWith('#')) for (const r of rules.value) {
      const route = { name: 'compendium', query: { kind: r.kind, id: r.id } }
      out.push({ key: `rules:${r.id}`, group: 'Compendium', label: r.name, sub: `${RULES_KIND_CONFIG[r.kind].label}${RULES_KIND_CONFIG[r.kind].hasLevel ? ` ${r.level}` : ''}`, color: RULES_KIND_CONFIG[r.kind].color, href: router.resolve(route).href, pin: campaignId.value ? { kind: 'rules', id: r.id, label: r.name, type: r.kind } : undefined, run: full => (full ? void router.push(route) : peek({ kind: 'rules', id: r.id })) })
    }
  }
  for (const c of campaigns.value) {
    if (c.id !== campaignId.value && (!q || c.name.toLowerCase().includes(q))) {
      out.push({ key: `camp:${c.id}`, group: 'Switch campaign', label: c.name, sub: c.game === 'sf2e' ? 'Starfinder 2e' : 'Pathfinder 2e', color: 'var(--text-dim)', run: () => void router.push({ name: 'tonight', params: { campaignId: c.id } }) })
    }
  }
  return q ? out : out.slice(0, 14)
})

/** The close event comes a moment after close(): one that arrives after Ctrl+K already reopened the bar is stale. */
function onClosed() { if (!dialog.value?.open) commandBarOpen.value = false }

function choose(hit: Hit | undefined, full: boolean) {
  if (!hit) return
  commandBarOpen.value = false
  hit.run(full)
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') { e.preventDefault(); cursor.value = Math.min(hits.value.length - 1, cursor.value + 1) }
  else if (e.key === 'ArrowUp') { e.preventDefault(); cursor.value = Math.max(0, cursor.value - 1) }
  else if (e.key === 'Enter') {
    e.preventDefault()
    const full = e.shiftKey
    const act = () => (e.ctrlKey || e.metaKey ? newWindow(hits.value[cursor.value]) : e.altKey ? void pinHit(hits.value[cursor.value]) : choose(hits.value[cursor.value], full))
    if (loaded) act()
    else void ready.then(act)
  }
  else if (e.key === 'Backspace' && !query.value && scope.value) { scope.value = null }
  else return
  document.querySelector(`[data-hit="${cursor.value}"]`)?.scrollIntoView({ block: 'nearest' })
}
</script>

<template>
  <dialog ref="dialog" class="bar glass-dialog" @close="onClosed" @click.self="commandBarOpen = false">
    <label class="field">
      <Search :size="17" />
      <button v-if="scope" type="button" class="chip scope" title="Search every campaign (Backspace)" data-test="search-scope" @click="scope = null; input?.focus()">in {{ campaignName(scope) }} <X :size="12" /></button>
      <button v-else-if="campaignId" type="button" class="chip scope off" title="Search only the open campaign" data-test="search-scope-all" @click="scope = campaignId; input?.focus()">all campaigns</button>
      <input ref="input" v-model="query" placeholder="Go to a place, find an entry, look up a rule…" title="Also: new npc Name · roll 2d6+3 · dc 5 hard · dc expert · rename … · set status … · append … · favourite · delete · light · dark" autocomplete="off" spellcheck="false" @keydown="onKey" />
      <span class="kbd">Esc</span>
    </label>
    <div class="hits">
      <template v-for="(h, i) in hits" :key="h.key">
        <div v-if="i === 0 || hits[i - 1]?.group !== h.group" class="eyebrow group">{{ h.group }}</div>
        <button class="hit" :class="{ on: i === cursor }" :data-hit="i" @mousemove="cursor = i" @click="choose(h, $event.shiftKey)">
          <span class="dot" :style="{ background: h.color }" /><span class="label">{{ h.label }}</span><span class="sub faint">{{ h.sub }}</span>
          <span class="acts">
            <span v-if="h.pin" role="button" class="act" :class="{ on: isPinned(h.pin) }" :title="isPinned(h.pin) ? 'Take off the tray (Alt+Enter)' : 'Pin to the tray (Alt+Enter)'" data-test="hit-pin" @click.stop="pinHit(h)"><PinIcon :size="13" /></span>
            <span v-if="h.href" role="button" class="act" title="Open in a new window (Ctrl+Enter)" data-test="hit-window" @click.stop="newWindow(h)"><ExternalLink :size="13" /></span>
          </span>
        </button>
      </template>
      <p v-if="!hits.length" class="empty">Nothing found for “{{ query }}”.</p>
    </div>
    <footer class="faint"><span class="kbd">Enter</span> opens beside your work · <span class="kbd">Shift</span>+<span class="kbd">Enter</span> its page · <span class="kbd">Ctrl</span>+<span class="kbd">Enter</span> a new window · <span class="kbd">Alt</span>+<span class="kbd">Enter</span> pins · <code>#tag</code> filters · commands: <code>new npc Name</code>, <code>roll 2d6</code>, <code>dc 5 hard</code>, <code>rename …</code>, <code>append …</code>, <code>favourite</code>, <code>delete</code></footer>
  </dialog>
</template>

<style scoped>
.bar { width: min(660px, 92vw); margin-top: 12vh; padding: 6px; }
.field { display: flex; align-items: center; gap: .7rem; height: 48px; padding: 0 .8rem; border-radius: var(--radius-lg); background: var(--well); color: var(--text-faint); }
.field input { flex: 1; background: none; border: 0; outline: none; box-shadow: none; font-size: 1.15rem; color: var(--text); caret-color: var(--focus); }
.hits { max-height: 52vh; overflow: auto; padding: .3rem 0 .2rem; }
.group { padding: .6rem .8rem .25rem; }
.hit { font-family: var(--font-ui); text-transform: none; letter-spacing: 0; display: grid; grid-template-columns: 10px 1fr auto auto; align-items: center; gap: .7rem; width: 100%; min-height: 34px; padding: .35rem .8rem; background: none; border: 0; border-radius: var(--radius); text-align: left; transition: background-color var(--speed-1) var(--ease-move); }
.hit.on { background: var(--select-bg); box-shadow: var(--select-hi); }
.dot { width: 7px; height: 7px; border-radius: 50%; }
/* Not the shared form .label: entry names stay as written */
.label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: block; margin: 0; font-size: inherit; letter-spacing: 0; text-transform: none; color: var(--text); }
.sub { font-size: .82rem; max-width: 300px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.acts { display: flex; gap: .15rem; visibility: hidden; } .hit.on .acts { visibility: visible; }
.act { display: inline-flex; padding: .2rem; border-radius: var(--radius); color: var(--text-dim); } .act:hover { background: var(--bg-hover); color: var(--text); } .act.on { color: var(--accent); visibility: visible; }
.scope { display: inline-flex; align-items: center; gap: .25rem; background: var(--select-bg); color: var(--text); font-size: .78rem; white-space: nowrap; cursor: pointer; } .scope.off { background: none; color: var(--text-faint); }
footer { padding: .5rem .8rem .3rem; font-size: .8rem; }
footer code { font-family: var(--font-mono); color: var(--text-dim); }
</style>
