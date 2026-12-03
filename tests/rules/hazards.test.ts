import { describe, expect, it } from 'vitest'
import { newRulesEntity } from '@/domain/rules/factory'
import { checkHomebrewEntry } from '@/domain/rules/homebrew'
import { hazardEffect, hazardLingering, hazardPlacement, hazardPresence, isEnvironmentHazard, takesTurns } from '@/domain/rules/hazards'
import type { Hazard, RulesEntity } from '@/domain/rules/types'

const hazard = (traits: string[], extra: Partial<Hazard> = {}) => ({ ...newRulesEntity('hazard', { name: 'H', game: 'pf2e' }), traits, ...extra }) as Hazard

describe('how a hazard shows up in an encounter', () => {
  it('reads the environmental trait, any case, unless the entry says otherwise', () => {
    expect(hazardPresence(hazard(['trap', 'mechanical']))).toBe('object')
    expect(hazardPresence(hazard(['environmental']))).toBe('environment')
    expect(hazardPresence(hazard(['Environmental', 'magical']))).toBe('environment')
    expect(hazardPresence(hazard(['environmental'], { presence: 'object' }))).toBe('object')
    expect(hazardPresence(hazard(['trap'], { presence: 'environment' }))).toBe('environment')
  })

  it('only hazards are environment hazards, and only complex ones take turns', () => {
    const creature = { ...newRulesEntity('creature', { name: 'C', game: 'pf2e' }), traits: ['environmental'] } as RulesEntity
    expect(isEnvironmentHazard(creature)).toBe(false)
    expect(isEnvironmentHazard(undefined)).toBe(false)
    expect(isEnvironmentHazard(hazard(['environmental']))).toBe(true)
    expect(takesTurns(hazard([], { complex: false }))).toBe(false)
    expect(takesTurns(hazard([], { complex: true }))).toBe(true)
    expect(takesTurns(creature)).toBe(true)
  })

  it('takes presence from a homebrew import and refuses an unknown one', () => {
    const raw = { kind: 'hazard', name: 'Toxic Fog', level: 3, traits: ['magical'], complex: true, presence: 'environment', stealth: { bonus: 10 }, disable: 'DC 20 Nature', actions: [] }
    const ok = checkHomebrewEntry(raw, 0, { now: '2026-12-03T00:00:00.000Z', game: 'sf2e', newId: () => 'x' })
    expect(ok.issues.filter(i => i.level === 'error')).toEqual([])
    expect(isEnvironmentHazard(ok.entry as RulesEntity)).toBe(true)
    const bad = checkHomebrewEntry({ ...raw, presence: 'cloud' }, 0, { now: '2026-12-03T00:00:00.000Z', game: 'sf2e', newId: () => 'y' })
    expect(bad.issues.some(i => i.path.includes('presence'))).toBe(true)
  })
})

describe('a hazard in an encounter', () => {
  it('starts hidden; complex ones act while hidden, simple ones take no turns; environmental ones are off the map', () => {
    expect(hazardPlacement(hazard(['trap'], { complex: false }))).toEqual({ visible: false, actsWhileHidden: false, takesTurns: false })
    expect(hazardPlacement(hazard(['environmental'], { complex: true }))).toEqual({ x: -1000, y: -1000, size: 1, floorId: null, visible: false, actsWhileHidden: true, takesTurns: true, environment: true })
    expect(hazardPlacement({ ...newRulesEntity('creature', { name: 'C', game: 'pf2e' }) } as RulesEntity)).toEqual({})
  })

  it('reads the save of its areas from the routine, else the first action that names one', () => {
    const fog = hazard(['environmental'], { complex: true, routine: '(1 action) Each creature in the fog takes 2d6 poison damage (DC 18 basic Fortitude save).' })
    expect(hazardEffect(fog)).toEqual({ save: 'fort', dc: 18, basic: true, damage: { formula: '2d6', type: 'poison' } })
    const pit = hazard(['trap'], { actions: [{ name: 'Look', cost: null, section: 'interaction', traits: [], text: 'It creaks.' }, { name: 'Fall', cost: 'reaction', section: 'offensive', traits: [], text: 'The target falls. DC 20 Reflex save to grab the edge.' }] } as unknown as Partial<Hazard>)
    expect(hazardEffect(pit)).toMatchObject({ save: 'ref', dc: 20, basic: false, damage: null })
    expect(hazardEffect(hazard([]))).toBeNull()
  })

  it('asks again on its own turn when complex, when a creature walks in when simple, by hand over the whole floor', () => {
    expect(hazardLingering(hazard([], { complex: true }), 'rect')).toBeNull()
    expect(hazardLingering(hazard([], { complex: false }), 'rect')).toEqual({ trigger: 'enter', untilRound: null })
    expect(hazardLingering(hazard([], { complex: false }), 'map')).toBeNull()
  })
})
