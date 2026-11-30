<script setup lang="ts">
/** A running total over time (XP, treasure): a stepped line, a crosshair with the value at the pointer, and a table. */
import { computed, ref } from 'vue'
import { useWidth } from './useWidth'

const props = defineProps<{ title: string; points: { at: string; total: number }[]; format: (v: number) => string }>()
const box = ref<HTMLElement | null>(null)
const width = useWidth(box)
const H = 150, TOP = 10, BOTTOM = 22, LEFT = 52, RIGHT = 8
const t = (iso: string) => Date.parse(iso)
const span = computed(() => {
  const first = props.points[0], last = props.points[props.points.length - 1]
  if (!first || !last) return { from: 0, to: 1 }
  const from = t(first.at), to = Math.max(t(last.at), from + 86_400_000)
  return { from, to }
})
const max = computed(() => Math.max(1, ...props.points.map(p => p.total)))
const x = (ms: number) => LEFT + (width.value - LEFT - RIGHT) * (ms - span.value.from) / (span.value.to - span.value.from)
const y = (v: number) => TOP + (H - TOP - BOTTOM) * (1 - v / max.value)
/** Stepped: the total holds until the next award. */
const path = computed(() => {
  if (!props.points.length) return ''
  let d = `M${x(span.value.from)},${y(0)}`
  for (const p of props.points) d += `H${x(t(p.at))}V${y(p.total)}`
  return `${d}H${x(span.value.to)}`
})
const area = computed(() => (path.value ? `${path.value}V${y(0)}Z` : ''))
const fmtDay = (ms: number) => new Date(ms).toLocaleDateString(undefined, { month: 'short', year: '2-digit' })
const fmtLong = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

const hover = ref<{ px: number; i: number } | null>(null)
function move(e: MouseEvent) {
  const px = e.offsetX
  const ms = span.value.from + (px - LEFT) / (width.value - LEFT - RIGHT) * (span.value.to - span.value.from)
  let i = -1
  props.points.forEach((p, k) => { if (t(p.at) <= ms) i = k })
  hover.value = px >= LEFT && i >= 0 ? { px, i } : null
}
</script>

<template>
  <figure ref="box" class="chart" :aria-label="`${title}: ${points.length ? format(points[points.length - 1]!.total) : 'none yet'}`">
    <figcaption><b>{{ title }}</b> <span class="faint num">{{ points.length ? format(points[points.length - 1]!.total) : '' }}</span></figcaption>
    <p v-if="!points.length" class="faint none">Nothing awarded yet.</p>
    <div v-else class="plot" @mousemove="move" @mouseleave="hover = null">
      <svg v-if="width" :width="width" :height="H" role="img" :aria-label="title">
        <g class="grid">
          <line :x1="LEFT" :x2="width - RIGHT" :y1="y(0)" :y2="y(0)" />
          <line :x1="LEFT" :x2="width - RIGHT" :y1="y(max)" :y2="y(max)" />
          <text :x="LEFT - 6" :y="y(max) + 4" text-anchor="end">{{ format(max) }}</text>
          <text :x="LEFT - 6" :y="y(0) + 4" text-anchor="end">0</text>
          <text class="tick" :x="LEFT" :y="H - 6">{{ fmtDay(span.from) }}</text>
          <text class="tick" :x="width - RIGHT" :y="H - 6" text-anchor="end">{{ fmtDay(span.to) }}</text>
        </g>
        <path class="area" :d="area" />
        <path class="line" :d="path" />
        <template v-if="hover">
          <line class="cross" :x1="hover.px" :x2="hover.px" :y1="TOP" :y2="y(0)" />
          <circle class="dot" :cx="x(t(points[hover.i]!.at))" :cy="y(points[hover.i]!.total)" r="4" />
        </template>
      </svg>
      <div v-if="hover" class="tip" :style="{ left: `${Math.min(width - 120, Math.max(0, hover.px - 60))}px` }">
        <span class="faint">{{ fmtLong(points[hover.i]!.at) }}</span><b class="num">{{ format(points[hover.i]!.total) }}</b>
      </div>
    </div>
    <details v-if="points.length"><summary class="faint">Table</summary>
      <table><tbody><tr v-for="p in points" :key="p.at"><td>{{ fmtLong(p.at) }}</td><td class="num">{{ format(p.total) }}</td></tr></tbody></table>
    </details>
  </figure>
</template>

<style scoped>
@import './chart.css';
.line { fill: none; stroke: var(--accent); stroke-width: 2; stroke-linejoin: round; }
.area { fill: color-mix(in srgb, var(--accent) 14%, transparent); }
.cross { stroke: var(--line-strong); stroke-width: 1; stroke-dasharray: 3 3; }
.dot { fill: var(--accent); stroke: var(--bg-raised); stroke-width: 2; }
.none { margin: 0; font-size: .85rem; }
</style>
