<script setup lang="ts">
/** The views of the compendium: browse it, sync it from Foundry, bring in homebrew. */
import { useRoute } from 'vue-router'

const route = useRoute()
const TABS = [['compendium', 'Browse'], ['compendium-sync', 'Foundry sync'], ['compendium-homebrew', 'Homebrew'], ['compendium-art', 'Art']] as const
</script>

<template>
  <nav class="place-tabs" aria-label="Compendium views">
    <RouterLink v-for="[name, label] in TABS" :key="name" :to="{ name }" class="tab" :class="{ on: route.name === name }">{{ label }}</RouterLink>
  </nav>
</template>
