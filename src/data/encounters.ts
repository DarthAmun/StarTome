/**
 * Encounters: the prepared fight (encounters), what changes with every stroke
 * (encounterMaps), the tokens standing in it (combatants) and its log
 * (combatLog, one row per line). Also the token library (actors), which all
 * campaigns share.
 */
import { newId, nowIso } from '@/domain/ids'
import type { AreaOverlay } from '@/domain/rules/areas'
import type { Adjustment } from '@/domain/rules/combat'
import type { TokenCondition, TokenReminder, TokenTimer } from '@/domain/rules/conditions'
import { addFloor, fillFloors, floorById, floorWrite, MAIN_FLOOR, newStair, orderFloors, removeFloor, storedFloorId, type FloorChange, type FloorWrite } from '@/domain/rules/floors'
import { encounterOwner } from '@/domain/rules/inventory'
import { withHiddenDoorOutline, type Wall } from '@/domain/rules/walls'
import { zActor, zCombatLogEntry, zCombatant, zEncounter, zEncounterMap, type Actor, type ActorRef, type CombatLogEntry, type Combatant, type Encounter, type EncounterMap, type Floor, type ImageRef, type MapAsset, zMapAsset } from '@/domain/schema'
import { getDb } from './db'

const table = () => getDb().rows('encounters')
const maps = () => getDb().rows('encounterMaps')
const tokens = () => getDb().rows('combatants')
const log = () => getDb().rows('combatLog')
const actorTable = () => getDb().rows('actors')

/** A combatant as the encounter works with it: named, pictured, its conditions, timers and reminders typed. */
export interface Token extends Omit<Combatant, 'conditions' | 'timers' | 'reminders'> {
  name: string
  /** The picture to draw: its own, its library token's, or its entry's. */
  shown: ImageRef | null
  conditions: TokenCondition[]
  timers: TokenTimer[]
  reminders: TokenReminder[]
}

export interface StatLink { rulesId: string; adjustment: Adjustment | null }

/** The compendium stat block a token uses: what it stands for, or the one given besides. */
export function statLinkOf(t: Pick<Combatant, 'ref' | 'statBlock'>): StatLink | null {
  if (t.ref.kind === 'rules') return { rulesId: t.ref.rulesId, adjustment: t.ref.adjustment }
  return t.statBlock
}

export function imageOfRules(value: string | null | undefined): ImageRef | null {
  if (!value) return null
  const m = /^img:(.+)$/.exec(value)
  return m?.[1] ? { imageId: m[1] } : { url: value }
}

/** Name and picture of what a reference stands for. */
async function describeRef(ref: ActorRef, stat: StatLink | null): Promise<{ name: string | null; image: ImageRef | null }> {
  const db = getDb()
  if (ref.kind === 'character') {
    const c = await db.rows('characters').get(ref.characterId)
    const entry = c?.entryId ? await db.rows('entries').get(c.entryId) : undefined
    return { name: entry?.name ?? c?.name ?? null, image: entry?.type === 'npc' ? entry.data.portrait : null }
  }
  if (ref.kind === 'entry') {
    const entry = await db.rows('entries').get(ref.entryId)
    return { name: entry?.name ?? null, image: entry?.type === 'npc' ? entry.data.portrait : null }
  }
  const id = ref.kind === 'rules' ? ref.rulesId : stat?.rulesId
  const row = id ? await db.rows('rules').get(id) as { name: string; img?: string | null; tokenImg?: string | null } | undefined : undefined
  return { name: row?.name ?? null, image: imageOfRules(row?.tokenImg ?? row?.img) }
}

async function toToken(c: Combatant, actors: Map<string, Actor>): Promise<Token> {
  const actor = c.actorId ? actors.get(c.actorId) : undefined
  const linked = await describeRef(c.ref, statLinkOf(c))
  const adj = c.ref.kind === 'rules' ? c.ref.adjustment : null
  const base = actor?.name ?? linked.name ?? 'Token'
  return {
    ...c,
    name: c.label || (adj && !actor ? `${adj === 'elite' ? 'Elite' : 'Weak'} ${base}` : base),
    shown: c.image ?? (actor && !actor.syncImage ? actor.image : null) ?? linked.image ?? actor?.image ?? null,
    conditions: c.conditions as unknown as TokenCondition[],
    timers: c.timers as unknown as TokenTimer[],
    // Rows from before reminders have none
    reminders: (c.reminders ?? []) as unknown as TokenReminder[],
  }
}

// ── Reads ──────────────────────────────────────────────────────────────────

export const encounters = {
  ofCampaign: async (campaignId: string): Promise<Encounter[]> => (await table().where('campaignId').equals(campaignId).toArray()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  get: (id: string): Promise<Encounter | undefined> => table().get(id),
  byName: async (campaignId: string, name: string): Promise<Encounter | undefined> => (await table().where('campaignId').equals(campaignId).toArray()).find(e => e.name.trim().toLowerCase() === name.trim().toLowerCase()),
  /** The map row; an encounter made before it had one gets it here. */
  async map(id: string): Promise<EncounterMap> {
    return (await maps().get(id)) ?? zEncounterMap.parse({ id })
  },
  combatants: (encounterId: string): Promise<Combatant[]> => tokens().where('encounterId').equals(encounterId).toArray(),
  async tokens(encounterId: string): Promise<Token[]> {
    const rows = await encounters.combatants(encounterId)
    const actors = new Map((await actorTable().bulkGet(rows.map(r => r.actorId ?? ''))).filter((a): a is Actor => !!a).map(a => [a.id, a]))
    return Promise.all(rows.map(r => toToken(r, actors)))
  },
  log: (encounterId: string): Promise<CombatLogEntry[]> => log().where('[encounterId+seq]').between([encounterId, -Infinity], [encounterId, Infinity]).toArray(),
  /** Token counts per encounter, for the list. */
  async counts(ids: string[]): Promise<Map<string, number>> {
    const out = new Map<string, number>()
    for (const id of ids) out.set(id, await tokens().where('encounterId').equals(id).count())
    return out
  },
}

export const areasOf = (m: EncounterMap): AreaOverlay[] => m.areas as unknown as AreaOverlay[]
/** The map's walls; a hidden door from a map made before gets its outline (domain/rules/walls.ts). */
export const wallsOf = (m: EncounterMap): Wall[] => m.walls.map(withHiddenDoorOutline)

// ── Encounters ─────────────────────────────────────────────────────────────

export async function createEncounter(campaignId: string, name = 'New encounter', init: Partial<Encounter> = {}): Promise<Encounter> {
  const ts = nowIso()
  const row = zEncounter.parse({ ...init, id: newId(), campaignId, name: name.trim() || 'New encounter', createdAt: ts, updatedAt: ts })
  await getDb().transaction('rw', table(), maps(), async () => {
    await table().put(row)
    await maps().put(zEncounterMap.parse({ id: row.id }))
  })
  return row
}

export type EncounterPatch = Partial<Omit<Encounter, 'id' | 'campaignId' | 'createdAt'>>

export async function patchEncounter(id: string, patch: EncounterPatch): Promise<void> {
  // Read and write in one transaction: two quick changes must not overwrite each other
  await getDb().transaction('rw', table(), async () => {
    const row = await table().get(id)
    if (row) await table().put(zEncounter.parse({ ...row, ...JSON.parse(JSON.stringify(patch)) as EncounterPatch, updatedAt: nowIso() }))
  })
}

export async function patchMap(id: string, patch: Partial<Omit<EncounterMap, 'id'>>): Promise<void> {
  await getDb().transaction('rw', maps(), async () => {
    const row = await encounters.map(id)
    await maps().put(zEncounterMap.parse({ ...row, ...JSON.parse(JSON.stringify(patch)) as Partial<EncounterMap>, id }))
  })
}

// ── Floors (domain/rules/floors.ts) ────────────────────────────────────────

/** Changes one floor's image, grid, walls, fog, tiles, name or level. */
export async function patchFloor(id: string, floorId: string | null, change: FloorChange): Promise<void> {
  const write = floorWrite(await encounters.map(id), floorId, change)
  await writeFloors(id, write)
}

async function writeFloors(id: string, write: FloorWrite): Promise<void> {
  if (Object.keys(write.encounter).length) await patchEncounter(id, write.encounter)
  if (Object.keys(write.map).length) await patchMap(id, write.map)
}

/** Adds a floor on top (or at the bottom); returns it. */
export async function addFloorTo(id: string, init: Parameters<typeof addFloor>[2] = {}): Promise<Floor | null> {
  const enc = await table().get(id)
  if (!enc) return null
  const { floor, map } = addFloor(enc, await encounters.map(id), init)
  await patchMap(id, map)
  return floor
}

/** Images on floors, bottom to top, `ground` (an index) on the ground floor; missing floors are made (fillFloors). */
export async function setFloorImages(id: string, items: { image: ImageRef; name: string }[], ground: number): Promise<void> {
  const enc = await table().get(id)
  if (enc) await writeFloors(id, fillFloors(enc, await encounters.map(id), items, ground))
}

/** Puts the floors in order, bottom to top, `groundId` at level 0 (floorsOf ids). */
export async function reorderFloors(id: string, bottomToTop: string[], groundId?: string): Promise<void> {
  const enc = await table().get(id)
  if (enc) await patchMap(id, orderFloors(enc, await encounters.map(id), bottomToTop, groundId))
}

/**
 * Removes a floor with the tokens and areas on it. The last floor stays.
 * Returns false when nothing was removed.
 */
export async function removeFloorFrom(id: string, floorId: string | null): Promise<boolean> {
  const db = getDb()
  let done = false
  await db.transaction('rw', table(), maps(), tokens(), async () => {
    const enc = await table().get(id)
    const map = await encounters.map(id)
    const out = enc ? removeFloor(enc, map, floorId) : null
    if (!out) return
    const gone = storedFloorId(floorId)
    // What stood on the promoted floor now stands on the main one
    const retarget = <T extends { floorId?: string | null }>(x: T): T => (out.promoted && x.floorId === out.promoted ? { ...x, floorId: null } : x)
    const areas = areasOf(map).filter(a => (a.floorId ?? null) !== gone).map(retarget)
    await writeFloors(id, { encounter: out.write.encounter, map: { ...out.write.map, areas: areas as unknown as EncounterMap['areas'] } })
    const rows = await encounters.combatants(id)
    await tokens().bulkDelete(rows.filter(t => !t.sensor && !t.environment && (t.floorId ?? null) === gone).map(t => t.id))
    if (out.promoted) await tokens().bulkPut(rows.filter(t => t.floorId === out.promoted).map(retarget))
    done = true
  })
  return done
}

/** A copy with its map, walls, fog and tokens, back in preparation and without a log. */
export async function cloneEncounter(id: string): Promise<Encounter | null> {
  const src = await table().get(id)
  if (!src) return null
  const copy = await createEncounter(src.campaignId, `${src.name} (Copy)`, {
    map: src.map, grid: src.grid, fovEnabled: src.fovEnabled, playlistId: src.playlistId, initiativeFormula: src.initiativeFormula, partyLevel: src.partyLevel, starship: src.starship,
  })
  const map = await encounters.map(id)
  const ids = new Map<string, string>()
  const rows = (await encounters.combatants(id)).map((c) => { const next = newId(); ids.set(c.id, next); return { ...c, id: next, encounterId: copy.id } })
  // An emanation follows its token, a hazard's area belongs to its hazard: point them at the copies
  const areas = areasOf(map).map(a => ({
    ...a,
    ...(typeof a.attachedTokenId === 'string' ? { attachedTokenId: ids.get(a.attachedTokenId) ?? null } : {}),
    ...(a.hazardId ? { hazardId: ids.get(a.hazardId) ?? null } : {}),
  }))
  await maps().put(zEncounterMap.parse({ ...map, id: copy.id, areas: JSON.parse(JSON.stringify(areas)) as unknown[] }))
  await tokens().bulkPut(rows)
  return copy
}

/** Deletes the encounter with its map, tokens, log and planned loot. */
export async function deleteEncounter(id: string): Promise<void> {
  const db = getDb()
  const enc = await table().get(id)
  if (!enc) return
  const owner = encounterOwner(id)
  await db.transaction('rw', [table(), maps(), tokens(), log(), db.rows('inventory'), db.rows('purses')], async () => {
    await tokens().where('encounterId').equals(id).delete()
    await log().where('[encounterId+seq]').between([id, -Infinity], [id, Infinity]).delete()
    await db.rows('inventory').where('[campaignId+ownerKey]').equals([enc.campaignId, owner]).delete()
    await db.rows('purses').where('[campaignId+ownerKey]').equals([enc.campaignId, owner]).delete()
    await maps().delete(id)
    await table().delete(id)
  })
}

// ── Combatants ─────────────────────────────────────────────────────────────

export type CombatantInput = Partial<Omit<Combatant, 'id' | 'encounterId'>> & { x: number; y: number }

export async function addCombatant(encounterId: string, input: CombatantInput): Promise<Combatant> {
  const row = zCombatant.parse({ ...JSON.parse(JSON.stringify(input)) as CombatantInput, id: newId(), encounterId })
  await tokens().put(row)
  return row
}

export type CombatantPatch = Partial<Omit<Token, 'id' | 'encounterId' | 'name' | 'shown'>>

export async function patchCombatant(id: string, patch: CombatantPatch): Promise<void> {
  await getDb().transaction('rw', tokens(), async () => {
    const row = await tokens().get(id)
    if (row) await tokens().put(zCombatant.parse({ ...row, ...JSON.parse(JSON.stringify(patch)) as Partial<Combatant>, id, encounterId: row.encounterId }))
  })
}

export async function removeCombatants(ids: string[]): Promise<void> {
  await tokens().bulkDelete(ids)
}

// ── Combat log ─────────────────────────────────────────────────────────────

export type LogInput = Omit<CombatLogEntry, 'id' | 'encounterId' | 'seq' | 'at'>

export function makeLogEntry(encounterId: string, seq: number, input: LogInput): CombatLogEntry {
  return zCombatLogEntry.parse({ ...input, id: newId(), encounterId, seq, at: nowIso() })
}

export const combatLog = {
  put: (entry: CombatLogEntry) => log().put(JSON.parse(JSON.stringify(entry)) as CombatLogEntry),
  remove: (ids: string[]) => log().bulkDelete(ids),
  clear: (encounterId: string) => log().where('[encounterId+seq]').between([encounterId, -Infinity], [encounterId, Infinity]).delete(),
}

// ── Token library ──────────────────────────────────────────────────────────

export const actors = {
  /** Pinned tokens and party members first, then by name. */
  async list(): Promise<Actor[]> {
    const first = (a: Actor) => (a.pinned || a.ref.kind === 'character' ? 0 : 1)
    return (await actorTable().toArray()).sort((a, b) => first(a) - first(b) || a.name.localeCompare(b.name))
  },
  get: (id: string) => actorTable().get(id),
  async save(input: Partial<Actor> & { name: string }): Promise<Actor> {
    const existing = input.id ? await actorTable().get(input.id) : undefined
    const row = zActor.parse({ ...existing, ...JSON.parse(JSON.stringify(input)) as Partial<Actor>, id: existing?.id ?? newId(), createdAt: existing?.createdAt ?? nowIso() })
    await actorTable().put(row)
    return row
  },
  /** Removes the library token; tokens already placed from it keep their own data. */
  async remove(id: string): Promise<void> {
    await actorTable().delete(id)
  },
  /** With "image follows the entry" on, the picture shown is the linked entry's. */
  async shown(a: Actor): Promise<ImageRef | null> {
    if (!a.syncImage) return a.image
    return (await describeRef(a.ref, a.ref.kind === 'rules' ? a.ref : a.statBlock)).image ?? a.image
  },
  /** The library token of a party member, made from their name and portrait when they have none. */
  async forCharacter(characterId: string): Promise<Actor | null> {
    const db = getDb()
    const c = await db.rows('characters').get(characterId)
    if (!c) return null
    const have = (c.actorId ? await actorTable().get(c.actorId) : undefined)
      ?? (await actorTable().toArray()).find(a => (a.ref.kind === 'character' && a.ref.characterId === c.id) || (a.ref.kind === 'entry' && a.ref.entryId === c.entryId))
    const entry = c.entryId ? await db.rows('entries').get(c.entryId) : undefined
    const actor = have ?? await actors.save({
      name: entry?.name ?? c.name, ref: { kind: 'character', characterId: c.id }, syncImage: !!c.entryId,
      statBlock: c.companionRulesId ? { rulesId: c.companionRulesId, adjustment: null } : null,
    })
    if (c.actorId !== actor.id) await db.rows('characters').update(c.id, { actorId: actor.id })
    return actor
  },
}

export async function playlistNames(): Promise<{ id: string; name: string }[]> {
  return (await getDb().rows('soundPlaylists').toArray()).map(p => ({ id: p.id, name: p.name }))
}

// ── Map maker ──────────────────────────────────────────────────────────────

/** One floor as the map maker saves it. */
export interface MadeFloor {
  /** The floor's id as in floorsOf; null for a floor made in the map maker. */
  id: string | null
  name: string
  /** The tiles, and the rendered image with the walls derived from them; null when the floor was not changed. */
  made: { battlemap: Record<string, unknown>; image: ImageRef; walls: { points: { x: number; y: number }[]; kind: Wall['kind'] }[] | null } | null
}

/**
 * Makes the map maker's floors the encounter's (FLOORS_PLAN.md step 4), bottom
 * to top. Changed floors get the rendered image, a grid that fits it, the
 * tiles for editing again and (when given) the walls derived from the tiles in
 * place of the ones derived before; walls drawn by hand stay. Floors made in
 * the map maker are added, `removed` ones go with what stands on them (never
 * the main floor). Stairs between floors replace those made the last time.
 */
export async function applyMadeFloors(id: string, floors: MadeFloor[], removed: string[], cellPx: number, stairs: { lower: number; up: [number, number]; down: [number, number] }[]): Promise<void> {
  for (const f of removed) if (f !== MAIN_FLOOR) await removeFloorFrom(id, f)
  // New floors first, then the order the map maker shows (keeping the ground floor where it is)
  const ids: string[] = []
  for (const f of floors) ids.push(f.id ?? (await addFloorTo(id, { name: f.name }))!.id)
  await reorderFloors(id, ids)
  const enc = (await table().get(id))!
  let map = await encounters.map(id)
  const encPatch: EncounterPatch = {}
  for (const [i, f] of floors.entries()) {
    const view = floorById(enc, map, ids[i])!
    const change: FloorChange = { name: f.name }
    if (f.made) {
      Object.assign(change, { image: f.made.image, grid: { size: cellPx, offsetX: 0, offsetY: 0 }, battlemap: f.made.battlemap })
      if (f.made.walls) {
        change.walls = [...view.walls.filter(w => !w.generated), ...f.made.walls.map(w => ({ id: newId(), points: w.points, kind: w.kind, open: false, generated: true }))]
        encPatch.fovEnabled = true
      }
    }
    const write = floorWrite(map, ids[i], change)
    Object.assign(encPatch, write.encounter)
    map = { ...map, ...write.map }
  }
  const made = stairs.map(st => newStair({ floorId: ids[st.lower]!, x: st.up[0], y: st.up[1] }, { floorId: ids[st.lower + 1]!, x: st.down[0], y: st.down[1] }, true))
  await patchEncounter(id, encPatch)
  await patchMap(id, { mainFloor: map.mainFloor, floors: map.floors, walls: map.walls, battlemap: map.battlemap, stairs: [...map.stairs.filter(st => !st.generated), ...made], viewport: { x: 0, y: 0, scale: 1 } })
}

export const mapAssets = {
  /** Assets to place and image tiles (`tileRole` set), by name. */
  list: async (): Promise<MapAsset[]> => (await getDb().rows('mapAssets').toArray()).map(a => ({ ...a, tileRole: a.tileRole ?? null })).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
  async add(input: Omit<MapAsset, 'id' | 'createdAt' | 'tileRole'> & { tileRole?: MapAsset['tileRole'] }): Promise<MapAsset> {
    const row = zMapAsset.parse({ ...input, id: newId(), createdAt: nowIso() })
    await getDb().rows('mapAssets').put(row)
    return row
  },
  /** Removes assets from the library; copies already placed on maps keep their image. */
  remove: (ids: string[]) => getDb().rows('mapAssets').bulkDelete(ids),
}
