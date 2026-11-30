<script setup lang="ts">
/** Ranked horizontal bars with the name and count written beside each: entries by type, the most named entries. */
import type { Component } from 'vue'

defineProps<{ title: string; rows: { key: string; label: string; value: number; color?: string; icon?: Component; title?: string }[]; empty: string }>()
const emit = defineEmits<{ pick: [key: string] }>()
</script>

<template>
  <figure class="chart">
    <figcaption><b>{{ title }}</b></figcaption>
    <p v-if="!rows.length" class="faint none">{{ empty }}</p>
    <ol v-else class="bars">
      <li v-for="r in rows" :key="r.key" :title="r.title">
        <button class="name" @click="emit('pick', r.key)"><component :is="r.icon" v-if="r.icon" :size="13" :style="{ color: r.color }" /> {{ r.label }}</button>
        <span class="track"><span class="fill" :style="{ width: `${(r.value / Math.max(...rows.map(x => x.value))) * 100}%` }" /></span>
        <b class="num">{{ r.value }}</b>
      </li>
    </ol>
  </figure>
</template>

<style scoped>
@import './chart.css';
.bars { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: .3rem; }
li { display: grid; grid-template-columns: minmax(7rem, 12rem) 1fr 2.5rem; align-items: center; gap: .6rem; font-size: .88rem; }
.name { background: none; border: 0; padding: 0; text-align: left; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: flex; align-items: center; gap: .35rem; }
.name:hover { color: var(--accent); }
.track { height: 8px; background: color-mix(in srgb, var(--line) 50%, transparent); border-radius: 4px; overflow: hidden; }
.fill { display: block; height: 100%; background: var(--accent); border-radius: 0 4px 4px 0; }
b { text-align: right; }
.none { margin: 0; font-size: .85rem; }
</style>
