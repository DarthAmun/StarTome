<script setup lang="ts">
/** The views of World: the same entries as a list, on maps, as graphs, on a timeline. */
import { useRoute } from 'vue-router'
import { campaignId } from '@/ui/workbench'

const route = useRoute()
const TABS = [['world', 'Entries'], ['maps', 'Maps'], ['graphs', 'Graphs'], ['timeline', 'Timeline']] as const
const on = (name: string) => route.name === name || (name === 'maps' && route.name === 'map') || (name === 'world' && route.name === 'entry')
</script>

<template>
  <nav v-if="campaignId" class="place-tabs" aria-label="World views">
    <RouterLink v-for="[name, label] in TABS" :key="name" :to="{ name, params: { campaignId } }" class="tab" :class="{ on: on(name) }">{{ label }}</RouterLink>
  </nav>
</template>
