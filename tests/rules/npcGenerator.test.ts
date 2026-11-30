import { describe, expect, it } from 'vitest'
import { heritagesFor, npcToEntry, rollNpc, type GeneratedNpc, type NpcPools } from '@/domain/rules/npcGenerator'

/** A fixed sequence of "random" numbers, repeating. */
const seq = (...xs: number[]) => { let i = 0; return () => xs[i++ % xs.length] as number }

const pools: NpcPools = {
  ancestries: [{ name: 'Elf', rarity: 'common' }, { name: 'Dwarf', rarity: 'common' }, { name: 'Sprite', rarity: 'unique' }],
  heritages: [{ name: 'Ancient Elf', ancestry: 'Elf' }, { name: 'Rock Dwarf', ancestry: 'Dwarf' }, { name: 'Changeling', ancestry: 'Versatile' }],
  backgrounds: [{ name: 'Acolyte' }, { name: 'Sailor' }],
  classes: [{ name: 'Fighter' }, { name: 'Wizard' }],
}

describe('the NPC generator', () => {
  it('fills every field from the compendium pools and its own tables', () => {
    for (let i = 0; i < 50; i++) {
      const npc = rollNpc({ game: 'pf2e', pools })
      expect(npc.name).toMatch(/^\S+ \S+$/)
      expect(['Elf', 'Dwarf']).toContain(npc.ancestry) // a unique ancestry is never rolled
      expect(heritagesFor(npc.ancestry, pools.heritages).map(h => h.name)).toContain(npc.heritage)
      expect(['Acolyte', 'Sailor']).toContain(npc.background)
      if (npc.roleKind === 'adventurer') expect(['Fighter', 'Wizard']).toContain(npc.role)
      for (const f of ['personality', 'mannerism', 'appearance', 'motivation', 'secret'] as const) expect(npc[f]).not.toBe('')
    }
  })

  it('keeps what is locked and rolls the rest', () => {
    const keep: Partial<GeneratedNpc> = { name: 'Mara Voss', ancestry: 'Dwarf', role: 'Innkeeper', roleKind: 'commoner' }
    for (let i = 0; i < 20; i++) {
      const npc = rollNpc({ game: 'pf2e', pools, keep, roleKind: 'adventurer' })
      expect(npc).toMatchObject({ name: 'Mara Voss', ancestry: 'Dwarf', role: 'Innkeeper', roleKind: 'commoner' })
      expect(['Rock Dwarf', 'Changeling']).toContain(npc.heritage)
    }
  })

  it('rolls an adventurer a class and a commoner an occupation; without classes everyone is a commoner', () => {
    expect(rollNpc({ game: 'pf2e', pools, roleKind: 'adventurer' })).toMatchObject({ roleKind: 'adventurer' })
    const c = rollNpc({ game: 'sf2e', pools, roleKind: 'commoner', random: seq(0.1) })
    expect(c.roleKind).toBe('commoner')
    expect(['Fighter', 'Wizard']).not.toContain(c.role)
    expect(rollNpc({ game: 'pf2e', pools: { ...pools, classes: [] }, roleKind: 'adventurer' }).roleKind).toBe('commoner')
  })

  it('works before the compendium is synced', () => {
    const npc = rollNpc({ game: 'pf2e', pools: { ancestries: [], heritages: [], backgrounds: [], classes: [] } })
    expect(npc).toMatchObject({ ancestry: 'Human', heritage: '', background: '', roleKind: 'commoner' })
  })

  it('becomes entry fields and text, with the secret hidden from players', () => {
    const base: GeneratedNpc = { gender: 'female', name: 'Ilwen Moonbrook', ancestry: 'Elf', heritage: 'Ancient Elf', background: 'Acolyte', role: 'Wizard', roleKind: 'adventurer', personality: 'curious, proud', mannerism: 'hums while thinking', appearance: 'ink-stained fingers', motivation: 'earn respect', secret: 'is being blackmailed' }
    const out = npcToEntry(base)
    expect(out).toMatchObject({ name: 'Ilwen Moonbrook', data: { ancestry: 'Ancient Elf', class: 'Wizard', title: '' } })
    expect(out.text).toContain('**Female · Acolyte**')
    expect(out.text).toMatch(/> \[!hidden\]\n> \*\*Secret:\*\* Is being blackmailed\.$/)
    expect(npcToEntry({ ...base, heritage: 'Changeling', role: 'Innkeeper', roleKind: 'commoner' }).data).toEqual({ ancestry: 'Elf (Changeling)', class: '', title: 'Innkeeper' })
  })
})
