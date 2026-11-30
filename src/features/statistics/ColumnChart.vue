<script setup lang="ts">
/** Columns for a count per month: one series, a hover tooltip per column, and the numbers as a table. */
import { computed, ref } from 'vue'
import { useWidth } from './useWidth'

const props = defineProps<{ title: string; rows: { label: string; long: string; value: number }[]; unit: string }>()
const box = ref<HTMLElement | null>(null)
const width = useWidth(box)
const H = 150, TOP = 10, BOTTOM = 22, LEFT = 30
const max = computed(() => niceMax(Math.max(1, ...props.rows.map(r => r.value))))
const ticks = computed(() => [0, max.value / 2, max.value].filter((t, i, a) => Number.isInteger(t) && a.indexOf(t) === i))
const plotW = computed(() => Math.max(0, width.value - LEFT))
const step = computed(() => (props.rows.length ? plotW.value / props.rows.length : 0))
const barW = computed(() => Math.max(2, Math.min(28, step.value - 2)))
const y = (v: number) => TOP + (H - TOP - BOTTOM) * (1 - v / max.value)
/** Every nth month is labelled, so labels never collide. */
const every = computed(() => Math.max(1, Math.ceil(44 / Math.max(1, step.value))))
const hover = ref<number | null>(null)
const total = computed(() => props.rows.reduce((n, r) => n + r.value, 0))

function niceMax(v: number): number {
  const p = 10 ** Math.floor(Math.log10(v)), f = v / p
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p
}
/** A bar with rounded data-end, anchored square on the baseline. */
function bar(x: number, top: number, w: number): string {
  const base = y(0), h = base - top, r = Math.min(4, w / 2, h)
  return `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top + r}V${base}Z`
}
</script>

<template>
  <figure class="chart" :aria-label="`${title}: ${total} ${unit} in all`">
    <figcaption><b>{{ title }}</b> <span class="faint num">{{ total }} in all</span></figcaption>
    <div ref="box" class="plot" @mouseleave="hover = null">
      <svg v-if="width" :width="width" :height="H" role="img" :aria-label="title">
        <g class="grid">
          <template v-for="t in ticks" :key="t">
            <line :x1="LEFT" :x2="width" :y1="y(t)" :y2="y(t)" />
            <text :x="LEFT - 6" :y="y(t) + 4" text-anchor="end">{{ t }}</text>
          </template>
        </g>
        <g v-for="(r, i) in rows" :key="r.label" @mouseenter="hover = i">
          <rect :x="LEFT + i * step" :y="TOP" :width="step" :height="H - TOP" fill="transparent" />
          <path v-if="r.value" class="bar" :class="{ dim: hover !== null && hover !== i }" :d="bar(LEFT + i * step + (step - barW) / 2, y(r.value), barW)" />
          <text v-if="i % every === 0" class="tick" :x="LEFT + i * step + step / 2" :y="H - 6" text-anchor="middle">{{ r.label }}</text>
        </g>
      </svg>
      <div v-if="hover !== null && rows[hover]" class="tip" :style="{ left: `${Math.min(width - 120, Math.max(0, LEFT + hover * step + step / 2 - 60))}px` }">
        <span class="faint">{{ rows[hover]!.long }}</span><b class="num">{{ rows[hover]!.value }} {{ unit }}</b>
      </div>
    </div>
    <details><summary class="faint">Table</summary>
      <table><tbody><tr v-for="r in rows" :key="r.label"><td>{{ r.long }}</td><td class="num">{{ r.value }}</td></tr></tbody></table>
    </details>
  </figure>
</template>

<style scoped>
@import './chart.css';
.bar { fill: var(--accent); transition: opacity .12s; } .bar.dim { opacity: .45; }
</style>
