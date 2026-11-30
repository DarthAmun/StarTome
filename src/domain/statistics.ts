/**
 * The Statistics page's numbers, from plain rows: what was written when, sessions played, encounters
 * resolved, XP and treasure awarded, levels gained, and the entries the others name most. Undone
 * ledger entries do not count. Months are calendar months in UTC ("2026-11").
 */
import type { Encounter, Entry, EntryType, LedgerEntry, Link } from '@/domain/schema'

export interface StatsInput {
  entries: Pick<Entry, 'id' | 'type' | 'name' | 'createdAt' | 'data'>[]
  encounters: Pick<Encounter, 'id' | 'status' | 'resolvedAt' | 'updatedAt'>[]
  ledger: LedgerEntry[]
  links: Pick<Link, 'sourceId' | 'targetEntryId'>[]
}

export interface MonthRow { month: string; entries: number; sessions: number; encounters: number }
export interface RunningTotal { at: string; total: number }

export interface Stats {
  totals: { entries: number; sessions: number; encounters: number; xp: number; treasureCp: number; levels: number }
  /** Every month from the first to the last thing that happened, gaps included. */
  months: MonthRow[]
  /** Running totals, one point per award (XP per character; treasure in cp). */
  xp: RunningTotal[]
  treasure: RunningTotal[]
  byType: { type: EntryType; count: number }[]
  /** Entries named by the most other entries (each naming entry counts once). */
  mostLinked: { id: string; name: string; type: EntryType; count: number }[]
  /** Days between finished sessions, on average; null with fewer than two. */
  sessionGapDays: number | null
}

export const monthOf = (iso: string) => iso.slice(0, 7)
const validDay = (s: string) => /^\d{4}-\d{2}-\d{2}/.test(s)

/** When a session was played: its date if it has one, else when it was made. */
export function sessionDay(e: Pick<Entry, 'createdAt' | 'data'>): string {
  const d = String((e.data as { date?: string }).date ?? '')
  return validDay(d) ? d.slice(0, 10) : e.createdAt.slice(0, 10)
}

/** Months from `first` to `last` inclusive, as "YYYY-MM". */
export function monthRange(first: string, last: string): string[] {
  const out: string[] = []
  let [y, m] = first.split('-').map(Number) as [number, number]
  const [ly, lm] = last.split('-').map(Number) as [number, number]
  while (y < ly || (y === ly && m <= lm)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`)
    if (++m > 12) { m = 1; y++ }
  }
  return out
}

function running(points: { at: string; amount: number }[]): RunningTotal[] {
  let total = 0
  return points.sort((a, b) => a.at.localeCompare(b.at)).map(p => ({ at: p.at, total: (total += p.amount) }))
}

export function computeStats(input: StatsInput, mostLinkedCount = 10): Stats {
  const live = input.ledger.filter(l => !l.undoneAt)
  const played = input.entries.filter(e => e.type === 'session' && (e.data as { mode?: string }).mode === 'finished')
  const resolved = input.encounters.filter(e => e.status === 'resolved')

  const perMonth = new Map<string, MonthRow>()
  const row = (month: string) => { let r = perMonth.get(month); if (!r) perMonth.set(month, (r = { month, entries: 0, sessions: 0, encounters: 0 })); return r }
  for (const e of input.entries) row(monthOf(e.createdAt)).entries++
  for (const s of played) row(monthOf(sessionDay(s))).sessions++
  for (const e of resolved) row(monthOf(e.resolvedAt ?? e.updatedAt)).encounters++
  const known = [...perMonth.keys()].sort()
  const months = known.length ? monthRange(known[0] as string, known[known.length - 1] as string).map(m => perMonth.get(m) ?? { month: m, entries: 0, sessions: 0, encounters: 0 }) : []

  const xp = running(live.flatMap(l => (l.kind === 'xpAward' ? [{ at: l.at, amount: l.amount }] : [])))
  const treasure = running(live.flatMap(l => (l.kind === 'treasureAward' ? [{ at: l.at, amount: l.value }] : [])))
  const levels = live.reduce((n, l) => n + (l.kind === 'levelUp' ? l.changes.reduce((k, c) => k + Math.max(0, c.to - c.from), 0) : 0), 0)

  const counts = new Map<EntryType, number>()
  for (const e of input.entries) counts.set(e.type, (counts.get(e.type) ?? 0) + 1)
  const byType = [...counts].map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count)

  const byId = new Map(input.entries.map(e => [e.id, e]))
  const namers = new Map<string, Set<string>>()
  for (const l of input.links) {
    if (!l.targetEntryId || l.targetEntryId === l.sourceId || !byId.has(l.targetEntryId)) continue
    let s = namers.get(l.targetEntryId)
    if (!s) namers.set(l.targetEntryId, (s = new Set()))
    s.add(l.sourceId)
  }
  const mostLinked = [...namers].map(([id, s]) => { const e = byId.get(id)!; return { id, name: e.name, type: e.type, count: s.size } })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, mostLinkedCount)

  const days = played.map(sessionDay).sort()
  const sessionGapDays = days.length < 2 ? null
    : Math.round((Date.parse(days[days.length - 1] as string) - Date.parse(days[0] as string)) / 86_400_000 / (days.length - 1))

  return {
    totals: { entries: input.entries.length, sessions: played.length, encounters: resolved.length, xp: xp.at(-1)?.total ?? 0, treasureCp: treasure.at(-1)?.total ?? 0, levels },
    months, xp, treasure, byType, mostLinked, sessionGapDays,
  }
}
