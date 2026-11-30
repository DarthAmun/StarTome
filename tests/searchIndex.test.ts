import { describe, expect, it } from 'vitest'
import { findDocs, makeIndex, parseQuery, searchDocs } from '@/app/searchIndex'

const at = '2026-01-01T00:00:00.000Z'
const entry = (id: string, campaignId: string, name: string, extra: Record<string, unknown> = {}) => ({ id, campaignId, type: 'npc', name, tags: [], body: '', data: {}, favorite: false, createdAt: at, updatedAt: at, ...extra }) as never
const rows = {
  entries: [
    entry('mara', 'a', 'Mara Voss', { tags: ['villain', 'docks'] }),
    entry('olen', 'b', 'Olen the Smith', { tags: ['villain'], body: 'Forges blades by the docks.' }),
    entry('s1', 'a', 'Session 1', { type: 'session' }),
  ],
  encounters: [{ id: 'amb', campaignId: 'a', name: 'Ambush at the Docks', status: 'prepared' }] as never[],
  graphs: [{ id: 'g', campaignId: 'b', name: 'Court intrigue' }] as never[],
  panels: [
    { id: 'p1', campaignId: 'a', sessionId: 's1', kind: 'scene', title: 'The gate', body: 'Guards ask for papers', tags: ['docks'] },
    { id: 'p2', campaignId: 'a', sessionId: null, kind: 'log', title: '', body: 'The bard insulted the **duke**.\nMore.', tags: [] },
    { id: 'p3', campaignId: 'a', sessionId: 's1', kind: 'frame', title: '', body: '', tags: [] },
  ] as never[],
}
const docs = searchDocs(rows)
const index = makeIndex(docs)
const byKey = new Map(docs.map(d => [d.key, d]))
const find = (q: string, scope: string | null = null) => findDocs(index, byKey, q, scope).map(d => d.key)

describe('the command bar\'s search', () => {
  it('reads tags out of the query', () => {
    expect(parseQuery('#Villain  docks #')).toEqual({ text: 'docks', tags: ['villain'] })
  })

  it('finds entries, encounters, graphs and session panels; an empty panel is not a result', () => {
    expect(docs.map(d => d.key)).not.toContain('panel:p3')
    expect(find('docks').sort()).toEqual(['encounter:amb', 'entry:mara', 'entry:olen', 'panel:p1'])
    expect(find('intrigue')).toEqual(['graph:g'])
    expect(find('duke')).toEqual(['panel:p2'])
    expect(byKey.get('panel:p2')).toMatchObject({ name: 'The bard insulted the duke.', sessionId: null })
    expect(byKey.get('panel:p1')).toMatchObject({ sessionName: 'Session 1' })
  })

  it('keeps to one campaign when scoped', () => {
    expect(find('docks', 'a').sort()).toEqual(['encounter:amb', 'entry:mara', 'panel:p1'])
    expect(find('smith', 'a')).toEqual([])
    expect(find('smith')).toEqual(['entry:olen'])
  })

  it('filters by tag, alone or with words, by the start of the tag', () => {
    expect(find('#vill').sort()).toEqual(['entry:mara', 'entry:olen'])
    expect(find('#vill', 'b')).toEqual(['entry:olen'])
    expect(find('#villain #docks')).toEqual(['entry:mara'])
    expect(find('#docks gate')).toEqual(['panel:p1'])
    expect(find('#nothing')).toEqual([])
  })
})
