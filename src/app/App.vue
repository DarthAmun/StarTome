<script setup lang="ts">
/** The shell: rail, top bar, the page, the peek dock and the tray. */
import { computed, onMounted, onUnmounted, ref, watch, watchEffect } from 'vue'
import { useRoute } from 'vue-router'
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
import { campaign, campaignId, campaigns, closeDock, commandBarOpen, dock, patchSettings, sessionRunning, settings } from '@/ui/workbench'
import AppRail from './AppRail.vue'
import CheatSheet from './CheatSheet.vue'
import CommandBar from './CommandBar.vue'
import DicePanel from './DicePanel.vue'
import PeekDock from './PeekDock.vue'
import PinTray from './PinTray.vue'
import TableBar from './TableBar.vue'

const route = useRoute()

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
  if (sessionRunning.value) root.dataset.running = 'true'
  else delete root.dataset.running
  if (settings.value.accent) root.style.setProperty('--user-accent', settings.value.accent)
  else root.style.removeProperty('--user-accent')
})

const cheatSheet = ref(false)
/** The page content settles in when the place changes; a change of id inside the same place stays still. */
const pageKey = computed(() => String(route.name ?? ''))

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
</script>

<template>
  <RouterView v-if="route.meta.player" />
  <div v-else class="shell" :class="{ docked: dock.open }">
    <AppRail />
    <TableBar />
    <main class="main"><div :key="pageKey" class="page-content"><RouterView :key="String(route.params.campaignId ?? '')" /></div></main>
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
/* Floating glass layers on the lit canvas, a gutter between them; the dock floats over the page */
.shell { height: 100%; display: grid; grid-template-columns: var(--rail-w) minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr) var(--tray-h); column-gap: var(--gutter); padding: var(--gutter); }
/* Rows keep their own margins: the table bar's row is empty when no session runs */
.main { grid-column: 2; grid-row: 2; min-height: 0; min-width: 0; position: relative; }
/* While the dock is out the page makes room for it, so no page control sits under it; the dock still floats in its own glass */
.shell.docked .main { padding-right: calc(var(--dock-w) + var(--gutter)); }
.page-content { height: 100%; animation: st-settle var(--speed-2) var(--ease-enter); }
.shell :deep(.table-bar) { grid-column: 2; grid-row: 1; }
.shell :deep(.tray) { grid-column: 2; grid-row: 3; margin-top: var(--gutter); }
.shell :deep(.dock) { grid-column: 2; grid-row: 2; justify-self: end; }
</style>
