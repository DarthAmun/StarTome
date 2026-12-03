/**
 * How a hazard shows up in an encounter. An object hazard (a turret, a pit, a
 * haunted mirror) stands on the map as a token. An environmental hazard (thin
 * air, a radiation field, quicksand country) is the place itself: it is part
 * of the encounter, counts for XP and takes turns when complex, but has no
 * token on the map.
 *
 * The entry's `presence` decides; without it, the `environmental` trait does.
 *
 * Every hazard starts hidden from the players until they notice it. A complex
 * one acts while hidden; a simple one takes no turns. A hazard's areas on the
 * map (a rectangle or the whole floor) ask for the save its text names.
 */
import { parseSaveEffect, type AreaEffect, type AreaKind, type AreaOverlay } from './areas'
import type { Hazard, RulesEntity } from './types'

export type HazardPresence = 'object' | 'environment'

export function hazardPresence(h: Pick<Hazard, 'traits' | 'presence'>): HazardPresence {
  if (h.presence) return h.presence
  return h.traits.some(t => t.toLowerCase() === 'environmental') ? 'environment' : 'object'
}

/** A hazard that joins an encounter as its environment rather than as a token. */
export function isEnvironmentHazard(e: RulesEntity | null | undefined): e is Hazard {
  return e?.kind === 'hazard' && hazardPresence(e) === 'environment'
}

/** Whether it takes turns: a simple hazard does not. */
export function takesTurns(e: RulesEntity | null | undefined): boolean {
  return e?.kind !== 'hazard' || e.complex
}

/** Where an environment hazard's row is kept: off every map, on no floor. */
export const OFF_MAP = { x: -1000, y: -1000, size: 1, floorId: null } as const

/** What a hazard's combatant starts with (nothing for anything else); an environmental one is also kept off the map. */
export function hazardPlacement(e: RulesEntity): { visible?: boolean; actsWhileHidden?: boolean; takesTurns?: boolean; environment?: boolean } & Partial<typeof OFF_MAP> {
  if (e.kind !== 'hazard') return {}
  const base = { visible: false, actsWhileHidden: e.complex, takesTurns: e.complex }
  return isEnvironmentHazard(e) ? { ...OFF_MAP, ...base, environment: true } : base
}

/** The save a hazard's areas ask for: from its routine, else the first action whose text names a save DC. */
export function hazardEffect(h: Hazard): AreaEffect | null {
  for (const text of [h.routine, ...h.actions.map(a => a.text)]) {
    const effect = text ? parseSaveEffect(text) : null
    if (effect) return effect
  }
  return null
}

/**
 * When a hazard's area asks again by itself. A complex hazard asks on its own
 * turn, for everyone inside (its routine), so the area does not linger. A
 * simple one asks when a creature walks in; on the whole floor everyone is in
 * it already, so the GM asks by hand.
 */
export function hazardLingering(h: Hazard, kind: AreaKind): AreaOverlay['lingering'] {
  return h.complex || kind === 'map' ? null : { trigger: 'enter', untilRound: null }
}
