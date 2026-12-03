/**
 * Areas on the open encounter's map: bursts, cones, lines, emanations,
 * rectangles and whole floors that know which tokens stand in them, ask for
 * saves, and may linger and ask again when a token enters or starts or ends
 * its turn inside. A hazard's areas ask on the hazard's turn too, and rest
 * while it is over.
 */
import { newId } from '@/domain/ids'
import { cellsInArea, tokenInCells, type AreaEffect, type AreaOverlay, type AreaToken, type AreaTrigger } from '@/domain/rules/areas'
import type { Token } from '@/data/encounters'
import { areaFloor, areas, getToken, live, moveHooks, saveMap, storedFloorId, tokenFloor, tokensOn } from './live'
import { turnHooks } from './turns'

let nextPromptId = 1
export const asAreaToken = (t: Pick<Token, 'id' | 'x' | 'y' | 'size'>): AreaToken => ({ id: t.id, gridX: t.x, gridY: t.y, size: t.size })
/** An area's squares; an emanation finds its token among those on the area's floor. */
export const areaCells = (a: AreaOverlay): Set<string> => cellsInArea(a, tokensOn(areaFloor(a)).map(asAreaToken))

function write(list: AreaOverlay[]): void {
  saveMap({ areas: list as unknown as Record<string, unknown>[] }, true)
}

export function addArea(area: AreaOverlay): void { write([...areas(), area]) }
export function updateArea(id: string, changes: Partial<AreaOverlay>): void { write(areas().map(a => (a.id === id ? { ...a, ...changes } : a))) }

export function removeArea(id: string): void {
  write(areas().filter(a => a.id !== id))
  live.areaPrompts = live.areaPrompts.filter(p => p.areaId !== id)
}

/** Opens an area's save prompt: for the given tokens, or everyone inside. One prompt per area and token set is enough. */
export function openAreaPrompt(areaId: string, tokenIds: string[] | null = null, reason: string | null = null): void {
  if (live.areaPrompts.some(p => p.areaId === areaId && JSON.stringify(p.tokenIds) === JSON.stringify(tokenIds))) return
  live.areaPrompts = [...live.areaPrompts, { id: nextPromptId++, areaId, tokenIds, reason }]
}

export function closeAreaPrompt(id: number): void {
  live.areaPrompts = live.areaPrompts.filter(p => p.id !== id)
}

/** A hazard's area rests while the hazard is over (disabled, avoided) and is gone with it. */
export function areaActive(a: AreaOverlay): boolean {
  if (!a.hazardId) return true
  const h = getToken(a.hazardId)
  return !!h && !h.dead
}
/** A hazard's areas. */
export const hazardAreas = (hazardId: string): AreaOverlay[] => areas().filter(a => a.hazardId === hazardId)

/** Adds a hazard's area over the whole floor the GM looks at (thin air, a cold snap): it covers every token there. */
export function addWholeFloorArea(hazardId: string, label: string, effect: AreaEffect | null, lingering: AreaOverlay['lingering']): void {
  addArea({ id: newId(), kind: 'map', originX: 0, originY: 0, sizeFt: 0, floorId: storedFloorId(live.floorId), color: '#5fae4a', label, effect, lingering, hazardId })
}

/** Asks for the saves of every active area of a hazard (its routine): for everyone inside. */
export function askHazard(hazardId: string, reason: string | null = null): number {
  const list = hazardAreas(hazardId).filter(a => a.effect && areaActive(a))
  for (const a of list) openAreaPrompt(a.id, null, reason)
  return list.length
}

/** Lingering areas with this trigger on the token's floor. */
const lingering = (trigger: AreaTrigger, t: Token) => areas().filter(a => a.effect && areaActive(a) && a.lingering?.trigger === trigger && areaFloor(a) === tokenFloor(t))

function ask(token: Token, trigger: AreaTrigger, verb: string): void {
  for (const a of lingering(trigger, token)) if (tokenInCells(areaCells(a), asAreaToken(token))) openAreaPrompt(a.id, [token.id], `${token.name} ${verb} ${a.label}`)
}

// A token walking into a lingering area: inside after the move, not before
moveHooks.push((t, x, y) => {
  for (const a of lingering('enter', t)) {
    const cells = areaCells(a)
    if (!tokenInCells(cells, asAreaToken(t)) && tokenInCells(cells, asAreaToken({ ...t, x, y }))) openAreaPrompt(a.id, [t.id], `${t.name} enters ${a.label}`)
  }
})
turnHooks.turnEnd = t => ask(t, 'turn-end', 'ends its turn in')
// A hazard's turn is its routine: its areas ask everyone inside
turnHooks.turnStart = (t) => { ask(t, 'turn-start', 'starts its turn in'); askHazard(t.id, `${t.name}: routine`) }
// Areas whose last round has passed go away at the start of a round
turnHooks.newRound = (round) => {
  const done = new Set(areas().filter(a => a.lingering?.untilRound != null && round > a.lingering.untilRound).map(a => a.id))
  if (!done.size) return
  write(areas().filter(a => !done.has(a.id)))
  live.areaPrompts = live.areaPrompts.filter(p => !done.has(p.areaId))
}
