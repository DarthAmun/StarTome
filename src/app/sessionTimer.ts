/**
 * The session timer in the table bar: a stopwatch, or a countdown when minutes are set. Time is kept
 * from timestamps, so it stays right while screens change; the state lives here, not in a component.
 */
import { reactive } from 'vue'

export interface TimerState {
  /** When the running stretch started (ms), or null while paused. */
  startedAt: number | null
  /** Seconds counted before the running stretch. */
  banked: number
  /** Count down from this many minutes; null counts up. */
  minutes: number | null
}

export const timer = reactive<TimerState>({ startedAt: null, banked: 0, minutes: null })

export function elapsed(t: TimerState, now: number): number {
  return t.banked + (t.startedAt === null ? 0 : Math.max(0, Math.floor((now - t.startedAt) / 1000)))
}
export function toggle(t: TimerState, now: number): void {
  if (t.startedAt === null) t.startedAt = now
  else { t.banked = elapsed(t, now); t.startedAt = null }
}
export function reset(t: TimerState): void { t.startedAt = null; t.banked = 0 }

/** What the clock shows: time left on a countdown (never below 0), else time passed; and whether a countdown ran out. */
export function display(t: TimerState, now: number): { text: string; over: boolean } {
  const e = elapsed(t, now)
  const total = t.minutes ? Math.max(0, t.minutes * 60 - e) : e
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60
  return { text: `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s).padStart(2, '0')}`, over: !!t.minutes && e >= t.minutes * 60 }
}
