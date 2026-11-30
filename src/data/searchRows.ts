/** What the command bar searches, read from every campaign: entries, encounters, graphs, session panels. */
import { getDb } from './db'

export async function searchRows() {
  const db = getDb()
  const [entries, encounters, graphs, panels] = await Promise.all([db.rows('entries').toArray(), db.rows('encounters').toArray(), db.rows('graphs').toArray(), db.rows('sessionPanels').toArray()])
  return { entries, encounters, graphs, panels }
}
