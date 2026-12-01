<script setup lang="ts">
/** The rail: the campaign's tile (switch campaigns from it), then seven places instead of a tree of links. */
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Check, LayoutGrid, Settings2 } from 'lucide-vue-next'
import type { Campaign } from '@/domain/schema'
import { build } from '@/services/appRelease'
import CampaignIcon from '@/ui/components/CampaignIcon.vue'
import { updateReady } from '@/ui/pwa'
import { campaign, campaignId, campaigns, sessionRunning } from '@/ui/workbench'
import CampaignDialog from './CampaignDialog.vue'
import { PLACES, UTILITIES, type Place } from './places'

const route = useRoute()
const router = useRouter()
const logo = `${import.meta.env.BASE_URL}icons/icon-192.png`
const WORLD = ['entry', 'maps', 'map', 'graphs', 'timeline']
const active = computed(() => {
  const name = String(route.name ?? '')
  if (WORLD.includes(name)) return 'world'
  if (name.startsWith('compendium')) return 'compendium'
  if (name.startsWith('encounter') || name === 'map-maker') return 'encounters'
  if (name === 'session') return 'sessions'
  if (name === 'starship') return 'party'
  return name
})

// The campaign menu: every campaign one click away, this one's settings, the campaign list
const menu = ref(false)
const tile = ref<HTMLElement | null>(null)
const box = ref<HTMLElement | null>(null)
const editing = ref<Campaign | null>(null)
const sorted = computed(() => [...campaigns.value].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)))
function onDown(e: PointerEvent) {
  const t = e.target as Node
  if (menu.value && !box.value?.contains(t) && !tile.value?.contains(t)) menu.value = false
}
function onKey(e: KeyboardEvent) { if (menu.value && e.key === 'Escape') { e.stopPropagation(); menu.value = false; tile.value?.focus() } }
onMounted(() => { document.addEventListener('pointerdown', onDown, true); document.addEventListener('keydown', onKey, true) })
onUnmounted(() => { document.removeEventListener('pointerdown', onDown, true); document.removeEventListener('keydown', onKey, true) })
function open(c: Campaign) { menu.value = false; if (c.id !== campaignId.value) void router.push({ name: 'tonight', params: { campaignId: c.id } }) }
function settings() { menu.value = false; editing.value = campaign.value }
function all() { menu.value = false; void router.push({ name: 'welcome' }) }

function to(p: Place) {
  if (!p.campaign) return { name: p.name }
  return campaignId.value ? { name: p.name, params: { campaignId: campaignId.value } } : { name: 'welcome' }
}
</script>

<template>
  <nav class="rail" aria-label="Places">
    <button v-if="campaigns.length" ref="tile" class="mark" :class="{ open: menu }" :title="campaign ? `${campaign.name} · switch campaign` : 'Campaigns'" aria-haspopup="menu" :aria-expanded="menu" data-test="campaign-tile" @click="menu = !menu">
      <CampaignIcon v-if="campaign" :name="campaign.name" :icon="campaign.icon" /><img v-else :src="logo" alt="StarTome" width="30" height="30" />
    </button>
    <RouterLink v-else :to="{ name: 'welcome' }" class="mark" title="Campaigns"><img :src="logo" alt="StarTome" width="30" height="30" /></RouterLink>
    <Teleport to="body">
      <Transition name="menu">
        <div v-if="menu" ref="box" class="campaign-menu" role="menu" aria-label="Campaigns">
          <div class="eyebrow head">Campaigns</div>
          <button v-for="c in sorted" :key="c.id" class="item" :class="{ on: c.id === campaignId }" role="menuitem" @click="open(c)">
            <CampaignIcon :name="c.name" :icon="c.icon" :size="26" />
            <span class="what"><span class="name">{{ c.name }}</span><span class="faint game">{{ c.game === 'sf2e' ? 'Starfinder 2e' : 'Pathfinder 2e' }}</span></span>
            <Check v-if="c.id === campaignId" :size="14" class="tick" />
          </button>
          <div class="sep" />
          <button v-if="campaign" class="item small" role="menuitem" data-test="campaign-settings" @click="settings"><Settings2 :size="15" /> Campaign settings and icon</button>
          <button class="item small" role="menuitem" @click="all"><LayoutGrid :size="15" /> All campaigns</button>
        </div>
      </Transition>
    </Teleport>
    <CampaignDialog v-if="editing" :key="editing.id" :campaign="editing" @close="editing = null" />
    <RouterLink v-for="p in PLACES" :key="p.name" :to="to(p)" class="place" :class="{ on: active === p.name, later: p.phase, off: p.campaign && !campaignId }" :title="p.label">
      <component :is="p.icon" :size="19" :stroke-width="1.7" /><span>{{ p.label }}</span><i v-if="p.name === 'sessions' && sessionRunning" class="live-dot" title="A session is running" />
    </RouterLink>
    <div class="gap" />
    <RouterLink v-for="p in UTILITIES" :key="p.name" :to="to(p)" class="place small" :class="{ on: active === p.name, later: p.phase }" :title="p.label">
      <component :is="p.icon" :size="17" :stroke-width="1.7" /><span>{{ p.label }}</span>
    </RouterLink>
    <RouterLink :to="{ name: 'settings' }" class="version" :class="{ fresh: updateReady }" data-test="rail-version"
      :title="updateReady ? 'A new version is ready: open Settings to reload' : `StarTome ${build.version}${build.short ? ` (${build.short})` : ''}`">
      v{{ build.version }}<span v-if="updateReady" class="dot" />
    </RouterLink>
  </nav>
</template>

<style scoped>
.rail {
  grid-row: 1 / -1; display: flex; flex-direction: column; align-items: stretch; gap: 2px; padding: .6rem .3rem; position: relative; z-index: var(--z-chrome); min-height: 0; overflow-y: auto; scrollbar-width: none;
  background: var(--glass-chrome); backdrop-filter: blur(var(--blur-1)) saturate(1.3); border: 1px solid var(--glass-line); border-radius: var(--radius-lg); box-shadow: var(--glass-hi);
}
.mark { display: grid; place-items: center; flex: none; width: 40px; height: 40px; margin: .1rem auto .8rem; padding: 0; border: 0; background: none; border-radius: var(--radius); transition: filter var(--speed-1) var(--ease-move); }
.mark:hover { text-decoration: none; filter: brightness(1.08); } .mark.open { filter: brightness(.94); }
/* The campaign menu floats beside the rail (teleported: the rail's glass would otherwise clip it) */
.campaign-menu {
  position: fixed; left: calc(var(--rail-w) + var(--gutter) * 2); top: var(--gutter); z-index: var(--z-pop); width: 290px; max-height: calc(100vh - var(--gutter) * 2); overflow: auto; padding: .35rem;
  background: var(--glass-pop); backdrop-filter: blur(var(--blur-3)) saturate(1.3); border: 1px solid var(--glass-line-strong); border-radius: var(--radius-xl); box-shadow: var(--shadow-pop), var(--glass-hi);
  transform-origin: top left;
}
.campaign-menu .head { padding: .45rem .6rem .35rem; }
.campaign-menu .item { display: flex; align-items: center; gap: .6rem; width: 100%; padding: .4rem .55rem; background: none; border: 0; border-radius: var(--radius); color: var(--text); text-align: left; transition: background-color var(--speed-1) var(--ease-move); }
.campaign-menu .item:hover { background: var(--bg-hover); }
.campaign-menu .item.on { background: var(--select-bg); box-shadow: var(--select-hi); }
.campaign-menu .item.small { color: var(--text-dim); font-size: .9rem; padding: .45rem .7rem; } .campaign-menu .item.small:hover { color: var(--text); }
.campaign-menu .what { display: flex; flex-direction: column; min-width: 0; flex: 1; line-height: 1.25; }
.campaign-menu .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .campaign-menu .game { font-size: .76rem; }
.campaign-menu .tick { color: var(--accent-text); flex: none; }
.campaign-menu .sep { height: 1px; margin: .35rem .4rem; background: var(--glass-line); }
.menu-enter-active { transition: opacity var(--speed-2) var(--ease-enter), transform var(--speed-2) var(--ease-enter); }
.menu-leave-active { transition: opacity var(--speed-1) var(--ease-move); }
.menu-enter-from { opacity: 0; transform: translateX(calc(var(--enter-dx) * -.4)) scale(var(--enter-scale)); }
.menu-leave-to { opacity: 0; }
.place {
  position: relative; display: flex; flex-direction: column; align-items: center; gap: 3px; padding: .55rem .1rem .45rem; min-width: 0; border-radius: var(--radius);
  color: var(--text-faint); font-size: .65rem; letter-spacing: -.01em; transition: background-color var(--speed-1) var(--ease-move), color var(--speed-1) var(--ease-move);
}
/* The longest label (Compendium) fits at every interface size; a longer one is cut, never spills */
.place span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.place:hover { color: var(--text); text-decoration: none; background: var(--bg-hover); }
/* Where you are: a lit edge, a selected tile, the icon in the accent */
.place::before { content: ''; position: absolute; left: -.3rem; top: 50%; width: 3px; height: 18px; margin-top: -9px; border-radius: var(--radius-pill); background: var(--accent); box-shadow: 0 0 12px 1px var(--accent); opacity: 0; transform: scaleY(.4); transition: opacity var(--speed-2) var(--ease-enter), transform var(--speed-2) var(--ease-enter); }
.place.on { color: var(--text); background: var(--select-bg); box-shadow: var(--select-hi); }
.place.on::before { opacity: 1; transform: none; }
.place.on svg { color: var(--accent-text); }
.place .live-dot { position: absolute; top: 6px; right: 12px; width: 7px; height: 7px; }
.place.later { opacity: .5; }
.place.off { pointer-events: none; opacity: .3; }
.place.small { padding: .45rem .1rem .4rem; font-size: .7rem; line-height: 1.15; }
.place.small span { white-space: normal; text-align: center; }
.gap { flex: 1; }
.version { position: relative; display: block; text-align: center; padding: .3rem 0 .1rem; font-family: var(--font-mono); font-size: .58rem; color: var(--text-faint); opacity: .7; white-space: nowrap; overflow: hidden; }
.version:hover { opacity: 1; text-decoration: none; color: var(--text-dim); }
.version.fresh { color: var(--accent-text); opacity: 1; }
.dot { display: inline-block; width: 5px; height: 5px; margin-left: 3px; border-radius: 50%; background: var(--accent); vertical-align: middle; }
</style>
