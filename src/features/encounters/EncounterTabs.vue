<script setup lang="ts">
/** The views of Encounters: the list, the builder and the token library. */
defineProps<{ campaignId: string }>()
const TABS = [['encounters', 'Encounters'], ['encounter-builder', 'Builder'], ['encounter-tokens', 'Token library']] as const
</script>

<template>
  <nav class="place-tabs">
    <RouterLink v-for="[name, label] in TABS" :key="name" :to="{ name, params: { campaignId } }" class="tab" exact-active-class="on">{{ label }}</RouterLink>
  </nav>
</template>
