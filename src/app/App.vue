<script setup lang="ts">
/** The shell: rail, top bar, the page, the peek dock and the tray. */
import { computed, onMounted, onUnmounted, ref, watch, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronsUpDown, Search } from 'lucide-vue-next'
import { campaigns as campaignRepo, settings as settingsRepo } from '@/data/repo'
import { removeUnusedImagesIfDue } from '@/data/imageCleanup'
import { retireDesk } from '@/data/retiredDesk'
import { onDatabaseChange } from '@/data/repo'
import { backupIfDue } from '@/services/backup/folder'
import { onLinkNotice, ready as linkReady, startLive, stopLive } from '@/services/characterLink/link'
import PartyPrompts from '@/features/party/PartyPrompts.vue'
import SoundBar from '@/features/sounds/SoundBar.vue'
import DialogHost from '@/ui/components/DialogHost.vue'
import { notify, notifySticky } from '@/ui/dialogs'
import { startPwa } from '@/ui/pwa'
import { useLive } from '@/ui/useLive'
import { campaign, campaignId, campaigns, closeDock, commandBarOpen, dock, patchSettings, settings } from '@/ui/workbench'
import AppRail from './AppRail.vue'
import CheatSheet from './CheatSheet.vue'
import CommandBar from './CommandBar.vue'
import DicePanel from './DicePanel.vue'
import PeekDock from './PeekDock.vue'
import PinTray from './PinTray.vue'
import TableBar from './TableBar.vue'

const route = useRoute()
const router = useRouter()

const liveCampaigns = useLive(() => campaignRepo.list(), [])
watch(liveCampaigns, (list) => { campaigns.value = list }, { immediate: true })
const liveSettings = useLive(() => settingsRepo.get(), settings.value)
watch(liveSettings, (s) => { settings.value = s })

// The open campaign follows the address; pages without one keep the last
watch(() => route.params.campaignId, (id) => {
  if (typeof id === 'string' && id !== campaignId.value) {
    campaignId.value = id
    void patchSettings({ lastCampaignId: id })
  }
}, { immediate: true })
watch([liveSettings, liveCampaigns], ([s, list]) => {
  if (!campaignId.value && s.lastCampaignId && list.some(c => c.id === s.lastCampaignId)) campaignId.value = s.lastCampaignId
})

// A campaign linked to Play Buddy follows its game while it is open (not in the players' windows)
onLinkNotice(notify)
watch(() => [campaign.value?.id, campaign.value?.characterLink?.gameId, route.meta.player] as const, ([id, gameId, player]) => {
  if (player) return
  if (id && gameId) void linkReady().then(() => startLive(id))
  else stopLive()
}, { immediate: true })

// The skin is the campaign's game; mode, accent and size are yours
const skin = computed(() => (campaign.value?.game === 'sf2e' ? 'star' : 'tome'))
watchEffect(() => {
  const root = document.documentElement
  root.dataset.skin = skin.value
  root.dataset.mode = settings.value.mode
  root.dataset.size = settings.value.size
  root.dataset.motion = settings.value.reduceMotion ? 'reduced' : 'full'
  if (settings.value.accent) root.style.setProperty('--user-accent', settings.value.accent)
  else root.style.removeProperty('--user-accent')
})

const cheatSheet = ref(false)

function onKey(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); commandBarOpen.value = !commandBarOpen.value; return }
  // Escape closes the dock, but not while it is leaving a field or an editor
  const t = e.target as HTMLElement | null
  const typing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)
  if (e.key === '?' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector('dialog[open]')) { e.preventDefault(); cheatSheet.value = true; return }
  if (e.key === 'Escape' && dock.open && !typing && !commandBarOpen.value && !document.querySelector('dialog[open]')) closeDock()
}
onMounted(() => {
  window.addEventListener('keydown', onKey)
  void navigator.storage?.persist?.()
  // The address, not the route: the first navigation has not finished when the shell mounts
  if (location.hash.startsWith('#/player/')) return
  // What the removed Desk kept goes first (a scratchpad becomes a note), then the backup
  void retireDesk()
    .then((n) => { if (n) notify(n === 1 ? 'The Desk is gone; its scratchpad is now a note, “Scratchpad (from the Desk)”.' : `The Desk is gone; ${n} scratchpads are now notes, “Scratchpad (from the Desk)”.`, 'info', 8000) })
    .catch(err => console.warn('desk clean-up skipped', err))
    .finally(() => void backupIfDue(__APP_VERSION__).catch(err => console.warn('automatic backup skipped', err)))
  startPwa()
  // Images nothing uses any more go once a day, after the page has settled
  setTimeout(() => void removeUnusedImagesIfDue().catch(err => console.warn('image clean-up skipped', err)), 20_000)
  // Another tab opened a newer version of the app and changed the database under this one
  onDatabaseChange(() => notifySticky('StarTome was updated in another tab. Reload this one to keep working.', { label: 'Reload', run: () => location.reload() }))
})
onUnmounted(() => window.removeEventListener('keydown', onKey))

function switchCampaign(e: Event) {
  const id = (e.target as HTMLSelectElement).value
  void router.push(id ? { name: 'tonight', params: { campaignId: id } } : { name: 'welcome' })
}
</script>

<template>
  <RouterView v-if="route.meta.player" />
  <div v-else class="shell" :class="{ docked: dock.open }">
    <AppRail />
    <header class="top">
      <label class="switch" title="Switch campaign">
        <span class="game">{{ campaign ? (campaign.game === 'sf2e' ? 'SF2e' : 'PF2e') : '—' }}</span>
        <select :value="campaignId ?? ''" aria-label="Campaign" @change="switchCampaign">
          <option value="">All campaigns…</option>
          <option v-for="c in campaigns" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
        <ChevronsUpDown :size="13" />
      </label>
      <button class="find" @click="commandBarOpen = true"><Search :size="14" /> <span>Go to, find, look up…</span> <span class="kbd">Ctrl K</span></button>
    </header>
    <TableBar />
    <main class="main"><RouterView :key="String(route.params.campaignId ?? '')" /></main>
    <PeekDock />
    <PinTray />
    <DicePanel />
    <SoundBar />
    <PartyPrompts />
    <CommandBar />
    <CheatSheet v-if="cheatSheet" @close="cheatSheet = false" />
    <DialogHost />
  </div>
</template>

<style scoped>
.shell { height: 100%; display: grid; grid-template-columns: var(--rail-w) minmax(0, 1fr) auto; grid-template-rows: var(--bar-h) auto minmax(0, 1fr) var(--tray-h); }
.top { grid-column: 2 / -1; display: flex; align-items: center; gap: 1rem; padding: 0 1rem; border-bottom: var(--frame); background: var(--bg-sunken); }
.switch { display: flex; align-items: center; gap: .5rem; color: var(--text-faint); }
.switch select { appearance: none; background: none; border: 0; padding: .15rem .3rem; line-height: 1.2; font-family: var(--font-title); font-size: 1.02rem; letter-spacing: var(--title-tracking); text-transform: var(--title-transform); font-weight: var(--title-weight); color: var(--text); max-width: 320px; cursor: pointer; }
.switch select option { background: var(--bg-raised); color: var(--text); font-family: var(--font-ui); text-transform: none; letter-spacing: normal; font-weight: 400; font-size: .9rem; }
/* The app's own list (see base.css): the closed select stays bare text beside the game chip, the arrow is the chevron icon */
@supports (appearance: base-select) {
  .switch select { appearance: base-select; display: inline-flex; align-items: center; }
  .switch select::picker-icon { display: none; }
  .switch select::picker(select) { min-width: 240px; }
}
.game { font-family: var(--font-mono); font-size: .7rem; padding: .1em .45em; border: 1px solid var(--accent); color: var(--accent); border-radius: var(--radius); }
.find { flex: 1; max-width: 460px; margin: 0 auto; display: flex; align-items: center; gap: .6rem; padding: .32rem .7rem; background: var(--bg); border: var(--frame); border-radius: var(--radius); color: var(--text-faint); }
.find span:first-of-type { flex: 1; text-align: left; }
.find:hover { border-color: var(--line-strong); color: var(--text-dim); }
.top { grid-row: 1; }
.main { grid-column: 2; grid-row: 3; min-height: 0; min-width: 0; }
.shell :deep(.tray) { grid-row: 4; }
.shell :deep(.dock) { grid-column: 3; grid-row: 3; }
</style>
