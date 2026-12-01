<script setup lang="ts">
/** A campaign's tile: its icon when it has one, else its initial on the lit accent. */
import { computed } from 'vue'
import type { ImageRef } from '@/domain/schema'
import { useImageUrl } from '@/ui/imageUrl'

const props = withDefaults(defineProps<{ name: string; icon?: ImageRef | null; size?: number }>(), { icon: null, size: 40 })
const url = useImageUrl(() => props.icon)
const initial = computed(() => props.name.trim().charAt(0).toUpperCase() || '?')
</script>

<template>
  <span class="campaign-icon" :class="{ pic: url }" :style="{ '--s': `${size}px` }" aria-hidden="true">
    <img v-if="url" :src="url" alt="" /><template v-else>{{ initial }}</template>
  </span>
</template>

<style scoped>
.campaign-icon {
  display: grid; place-items: center; flex: none; width: var(--s); height: var(--s); overflow: hidden; border-radius: var(--radius);
  background: var(--accent-grad); box-shadow: var(--accent-glow); color: var(--accent-ink);
  font-family: var(--font-title); font-weight: 700; font-size: calc(var(--s) * .48); line-height: 1; text-transform: none; letter-spacing: 0;
}
.campaign-icon.pic { background: var(--well); box-shadow: var(--glass-hi), 0 6px 18px -8px rgb(0 0 0 / .5); }
.campaign-icon img { width: 100%; height: 100%; object-fit: cover; display: block; }
</style>
