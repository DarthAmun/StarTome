import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { StarTomeDb, getDb, useDbForTests } from '@/data/db'
import { createEntry, saveEntry } from '@/data/entries'
import { addCharacter, awardTreasure, awardXp, ledgerOf, levelUp, undoXpAward } from '@/data/party'
import { createCampaign } from '@/data/repo'
import { statisticsOf } from '@/data/statistics'
import { computeStats, monthRange, sessionDay } from '@/domain/statistics'
import type { LedgerEntry } from '@/domain/schema'

const entry = (id: string, type: string, createdAt: string, data: Record<string, unknown> = {}) => ({ id, type, name: id, createdAt, data }) as never

describe('statistics, from rows', () => {
  it('fills every month between the first and the last, across a new year', () => {
    expect(monthRange('2025-11', '2026-02')).toEqual(['2025-11', '2025-12', '2026-01', '2026-02'])
    expect(monthRange('2026-03', '2026-03')).toEqual(['2026-03'])
  })

  it('counts a session on the day it was played, else the day it was made', () => {
    expect(sessionDay({ createdAt: '2026-01-05T10:00:00Z', data: { date: '2026-01-09' } } as never)).toBe('2026-01-09')
    expect(sessionDay({ createdAt: '2026-01-05T10:00:00Z', data: { date: '' } } as never)).toBe('2026-01-05')
  })

  it('counts per month, keeps running totals, skips what was undone, and ranks the most named entries', () => {
    const ledger = [
      { id: 'x1', kind: 'xpAward', at: '2026-01-10T00:00:00Z', amount: 80, undoneAt: null },
      { id: 'x2', kind: 'xpAward', at: '2026-03-10T00:00:00Z', amount: 40, undoneAt: null },
      { id: 'x3', kind: 'xpAward', at: '2026-03-11T00:00:00Z', amount: 999, undoneAt: '2026-03-11T01:00:00Z' },
      { id: 't1', kind: 'treasureAward', at: '2026-02-01T00:00:00Z', value: 5000, consumables: 0, undoneAt: null },
      { id: 'l1', kind: 'levelUp', at: '2026-03-12T00:00:00Z', changes: [{ characterId: 'a', from: 1, to: 2 }, { characterId: 'b', from: 1, to: 2 }], undoneAt: null },
    ] as unknown as LedgerEntry[]
    const s = computeStats({
      entries: [
        entry('Mara', 'npc', '2026-01-02T00:00:00Z'), entry('Gate', 'location', '2026-01-03T00:00:00Z'), entry('Note', 'note', '2026-03-01T00:00:00Z'),
        entry('S1', 'session', '2026-01-01T00:00:00Z', { mode: 'finished', date: '2026-01-08' }),
        entry('S2', 'session', '2026-01-01T00:00:00Z', { mode: 'finished', date: '2026-01-22' }),
        entry('S3', 'session', '2026-03-01T00:00:00Z', { mode: 'planning', date: '' }),
      ],
      encounters: [{ id: 'e1', status: 'resolved', resolvedAt: '2026-03-05T00:00:00Z', updatedAt: '' }, { id: 'e2', status: 'prepared', resolvedAt: null, updatedAt: '' }],
      ledger,
      links: [{ sourceId: 'Gate', targetEntryId: 'Mara' }, { sourceId: 'Note', targetEntryId: 'Mara' }, { sourceId: 'Note', targetEntryId: 'Mara' }, { sourceId: 'Note', targetEntryId: 'Gate' }, { sourceId: 'Mara', targetEntryId: 'Mara' }, { sourceId: 'Note', targetEntryId: null }],
    })
    expect(s.totals).toEqual({ entries: 6, sessions: 2, encounters: 1, xp: 120, treasureCp: 5000, levels: 2 })
    expect(s.months).toEqual([
      { month: '2026-01', entries: 4, sessions: 2, encounters: 0 },
      { month: '2026-02', entries: 0, sessions: 0, encounters: 0 },
      { month: '2026-03', entries: 2, sessions: 0, encounters: 1 },
    ])
    expect(s.xp.map(p => p.total)).toEqual([80, 120])
    expect(s.byType[0]).toEqual({ type: 'session', count: 3 })
    expect(s.mostLinked.map(m => [m.name, m.count])).toEqual([['Mara', 2], ['Gate', 1]])
    expect(s.sessionGapDays).toBe(14)
  })

  it('is empty for an empty campaign', () => {
    const s = computeStats({ entries: [], encounters: [], ledger: [], links: [] })
    expect(s.months).toEqual([])
    expect(s.sessionGapDays).toBeNull()
  })
})

describe('statistics, from the database', () => {
  let n = 0
  beforeEach(async () => {
    useDbForTests(new StarTomeDb(`stats-${++n}`))
    await createCampaign({ id: 'a', name: 'A', description: '', game: 'pf2e' })
    await createCampaign({ id: 'b', name: 'B', description: '', game: 'pf2e' })
  })

  it('reads one campaign or several, with links made by the editor', async () => {
    const mara = await createEntry('a', 'npc', 'Mara')
    await saveEntry((await createEntry('a', 'note', 'Plan')).id, { body: 'Ask {{npc: Mara}}.' })
    await createEntry('b', 'quest', 'Elsewhere')
    const hero = await addCharacter({ campaignId: 'a', name: 'Hero', role: 'pc' })
    const award = await awardXp({ campaignId: 'a', amount: 60, characterIds: [hero.id], source: 'accomplishment' })
    await awardXp({ campaignId: 'a', amount: 40, characterIds: [hero.id], source: 'accomplishment' })
    await undoXpAward(award!.entry.id)
    await awardTreasure('a', { value: 1200, consumables: 0 }, 'Hoard')
    await levelUp('a', [hero.id])
    expect((await ledgerOf('a')).length).toBeGreaterThan(0)

    const a = await statisticsOf(['a'])
    expect(a.totals).toMatchObject({ entries: 2, xp: 40, treasureCp: 1200, levels: 1 })
    expect(a.mostLinked).toEqual([{ id: mara.id, name: 'Mara', type: 'npc', count: 1 }])
    expect((await statisticsOf(['a', 'b'])).totals.entries).toBe(3)
    expect(await getDb().rows('links').count()).toBe(1)
  })
})
