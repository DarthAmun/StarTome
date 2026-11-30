/**
 * What the command bar searches: entries of every campaign, encounters, relationship graphs and
 * session panels, as one kind of document. `#tag` words filter by tag (entries and panels carry
 * tags); the rest is matched by word starts and small typos. A scope keeps it to one campaign.
 */
import MiniSearch from 'minisearch'
import type { Encounter, Entry, Graph, SessionPanel } from '@/domain/schema'

export type DocKind = 'entry' | 'encounter' | 'graph' | 'panel'
export interface SearchDoc {
  /** `${kind}:${id}`, unique across kinds. */
  key: string
  id: string
  kind: DocKind
  campaignId: string
  name: string
  tags: string[]
  body: string
  /** Entry type or panel kind. */
  type: string
  /** A panel's session (null: in the drawer) and that session's name. */
  sessionId?: string | null
  sessionName?: string
}

export const KIND_LABEL: Record<DocKind, string> = { entry: 'Entries', encounter: 'Encounters', graph: 'Graphs', panel: 'Session panels' }

const firstLine = (s: string) => s.replace(/[#*_>`[\]{}]/g, '').trim().split('\n')[0]?.slice(0, 70) ?? ''

export function searchDocs(rows: { entries: Entry[]; encounters: Encounter[]; graphs: Graph[]; panels: SessionPanel[] }): SearchDoc[] {
  const sessionNames = new Map(rows.entries.filter(e => e.type === 'session').map(e => [e.id, e.name]))
  return [
    ...rows.entries.map(e => ({ key: `entry:${e.id}`, id: e.id, kind: 'entry' as const, campaignId: e.campaignId, name: e.name, tags: e.tags, body: e.body, type: e.type })),
    ...rows.encounters.map(e => ({ key: `encounter:${e.id}`, id: e.id, kind: 'encounter' as const, campaignId: e.campaignId, name: e.name, tags: [], body: '', type: e.status })),
    ...rows.graphs.map(g => ({ key: `graph:${g.id}`, id: g.id, kind: 'graph' as const, campaignId: g.campaignId, name: g.name, tags: [], body: '', type: 'graph' })),
    ...rows.panels.filter(p => p.title.trim() || p.body.trim()).map(p => ({
      key: `panel:${p.id}`, id: p.id, kind: 'panel' as const, campaignId: p.campaignId, name: p.title.trim() || firstLine(p.body) || p.kind,
      tags: p.tags, body: p.body, type: p.kind, sessionId: p.sessionId, sessionName: p.sessionId ? sessionNames.get(p.sessionId) ?? '' : '',
    })),
  ]
}

/** `#villain docks` → tags ['villain'], text 'docks'. Tags are compared in lower case. */
export function parseQuery(q: string): { text: string; tags: string[] } {
  const tags: string[] = [], words: string[] = []
  for (const w of q.trim().split(/\s+/)) {
    if (/^#.+/.test(w)) tags.push(w.slice(1).toLowerCase())
    else if (w && w !== '#') words.push(w)
  }
  return { text: words.join(' '), tags }
}

export function makeIndex(docs: SearchDoc[]): MiniSearch<SearchDoc> {
  const index = new MiniSearch<SearchDoc>({ idField: 'key', fields: ['name', 'tags', 'body'], extractField: (d, f) => (f === 'tags' ? d.tags.join(' ') : String(d[f as keyof SearchDoc] ?? '')) })
  index.addAll(docs)
  return index
}

/** A tag matches when one of the document's tags starts with it: `#vill` finds `villain`. */
const hasTags = (d: SearchDoc, tags: string[]) => tags.every(t => d.tags.some(x => x.toLowerCase().startsWith(t)))

export function findDocs(index: MiniSearch<SearchDoc>, byKey: Map<string, SearchDoc>, q: string, scope: string | null, limit = 30): SearchDoc[] {
  const { text, tags } = parseQuery(q)
  const keep = (d: SearchDoc) => (!scope || d.campaignId === scope) && hasTags(d, tags)
  if (!text) {
    if (!tags.length) return []
    return [...byKey.values()].filter(keep).sort((a, b) => a.name.localeCompare(b.name)).slice(0, limit)
  }
  return index.search(text, { prefix: true, fuzzy: 0.2, boost: { name: 4, tags: 2 }, filter: r => { const d = byKey.get(String(r.id)); return !!d && keep(d) } })
    .slice(0, limit).map(r => byKey.get(String(r.id)) as SearchDoc)
}
