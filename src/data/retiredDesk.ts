/**
 * The Desk (the GM screen) was removed in 1.4.0. What it kept in the workspace goes: layouts, saved
 * layouts, NPC generator settings. A scratchpad with text becomes a note in its campaign first, so
 * nothing written is lost. Runs at start; with nothing left to do it is one small query.
 */
import { getDb } from './db'
import { createEntry, saveEntry } from './entries'

export async function retireDesk(): Promise<number> {
  const db = getDb()
  const rows = (await db.rows('workspace').toArray()).filter(r => r.key.startsWith('desk.'))
  if (!rows.length) return 0
  let notes = 0
  for (const r of rows) {
    if (r.key !== 'desk.scratchpad' || typeof r.value !== 'string' || !r.value.trim()) continue
    if (!r.campaignId || !await db.rows('campaigns').get(r.campaignId)) continue
    const note = await createEntry(r.campaignId, 'note', 'Scratchpad (from the Desk)')
    await saveEntry(note.id, { body: r.value })
    notes++
  }
  await db.rows('workspace').bulkDelete(rows.map(r => r.id))
  return notes
}
