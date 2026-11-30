/** Reads what the Statistics page counts, for one campaign or several. */
import { computeStats, type Stats } from '@/domain/statistics'
import { getDb } from './db'

export async function statisticsOf(campaignIds: string[]): Promise<Stats> {
  const db = getDb()
  const [entries, encounters, ledger] = await Promise.all([
    db.rows('entries').where('campaignId').anyOf(campaignIds).toArray(),
    db.rows('encounters').where('campaignId').anyOf(campaignIds).toArray(),
    db.rows('partyLedger').where('campaignId').anyOf(campaignIds).toArray(),
  ])
  const links = entries.length ? await db.rows('links').where('targetEntryId').anyOf(entries.map(e => e.id)).toArray() : []
  return computeStats({ entries, encounters, ledger, links })
}
