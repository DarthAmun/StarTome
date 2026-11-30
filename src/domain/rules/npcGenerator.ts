/**
 * A quick NPC: name, ancestry and heritage, background, class or occupation, and a few lines of
 * character to play them by. Ancestries, heritages, backgrounds and classes come from the synced
 * compendium (passed in as pools); the rest is from the small tables below. Anything the GM fixed
 * (a lock) is kept, everything else is rolled.
 */
import type { GameId } from '@/domain/game'
import type { Rarity } from './types'
import { generateFullName, type NameGender } from './nameGenerator'

export interface NpcPoolEntry { name: string; rarity?: Rarity }
export interface NpcPools {
  ancestries: NpcPoolEntry[]
  /** Heritages with the ancestry they belong to ('' or 'Versatile' fits every ancestry). */
  heritages: (NpcPoolEntry & { ancestry: string })[]
  backgrounds: NpcPoolEntry[]
  classes: NpcPoolEntry[]
}

/** Adventurer: a class from the compendium. Commoner: an everyday occupation. */
export type NpcRole = 'adventurer' | 'commoner'
export const NPC_FIELDS = ['gender', 'name', 'ancestry', 'heritage', 'background', 'role', 'personality', 'mannerism', 'appearance', 'motivation', 'secret'] as const
export type NpcField = (typeof NPC_FIELDS)[number]

export interface GeneratedNpc {
  gender: NameGender
  name: string
  ancestry: string
  heritage: string
  background: string
  /** A class name for an adventurer, an occupation for a commoner. */
  role: string
  roleKind: NpcRole
  personality: string
  mannerism: string
  appearance: string
  motivation: string
  secret: string
}

export interface NpcRollOptions {
  game: GameId
  pools: NpcPools
  /** Kept as they are: the fields the GM locked, or chose by hand. */
  keep?: Partial<GeneratedNpc>
  /** Which role to roll when the role is not kept; default: a commoner two times in three. */
  roleKind?: NpcRole | 'any'
  random?: () => number
}

const PERSONALITY = ['curious', 'stubborn', 'generous', 'suspicious', 'cheerful', 'blunt', 'proud', 'anxious', 'patient', 'greedy', 'loyal', 'reckless', 'pious', 'sarcastic', 'shy', 'boastful', 'kind', 'cold', 'gossipy', 'honourable', 'lazy', 'ambitious', 'superstitious', 'pragmatic', 'romantic', 'grumpy', 'calm', 'nosy', 'polite', 'jaded']
const MANNERISM = ['hums while thinking', 'never makes eye contact', 'speaks in a whisper', 'laughs at their own jokes', 'fidgets with a coin', 'quotes proverbs', 'repeats the last word said', 'taps fingers constantly', 'over-explains everything', 'uses big words wrongly', 'chews on something', 'stands far too close', 'calls everyone "friend"', 'answers questions with questions', 'cracks their knuckles', 'sighs before every sentence', 'keeps checking the door', 'speaks of themselves in the third person', 'gestures wildly', 'interrupts constantly']
const APPEARANCE = ['a scar across the cheek', 'immaculate clothes', 'ink-stained fingers', 'a missing tooth', 'striking eyes', 'a booming voice', 'braided hair with beads', 'a nervous twitch', 'heavy jewellery', 'patched, worn clothing', 'a tattoo on the neck', 'a walking stick', 'a burn on one hand', 'unusually tall', 'unusually short', 'a lingering smell of smoke', 'a well-kept beard', 'a shaved head', 'bright, mismatched colours', 'a prosthetic limb']
const MOTIVATION = ['pay off a debt', 'protect their family', 'get rich', 'earn respect', 'avenge a wrong', 'find a lost relative', 'keep a secret buried', 'escape this place', 'prove a rival wrong', 'serve their faith', 'win someone\'s love', 'gain power over others', 'learn the truth about their past', 'keep the peace', 'make a name for themselves', 'repay a kindness']
const SECRET = ['is deep in debt to a criminal', 'is a spy for a rival faction', 'stole what they own', 'is not who they claim to be', 'witnessed a crime and said nothing', 'is secretly in love with someone nearby', 'worships a forbidden power', 'is on the run from the law', 'knows where something valuable is hidden', 'betrayed a friend long ago', 'is being blackmailed', 'has a hidden talent for magic', 'is related to someone important', 'is planning to leave town tonight']
const OCCUPATIONS: Record<GameId, string[]> = {
  pf2e: ['Merchant', 'Innkeeper', 'Blacksmith', 'Guard', 'Farmer', 'Priest', 'Scholar', 'Sailor', 'Hunter', 'Herbalist', 'Noble', 'Beggar', 'Thief', 'Bard', 'Miner', 'Carpenter', 'Tailor', 'Fisher', 'Courier', 'Alchemist', 'Scribe', 'Brewer', 'Stablehand', 'Physician', 'Mercenary', 'Smuggler'],
  sf2e: ['Merchant', 'Bartender', 'Mechanic', 'Security officer', 'Hydroponics farmer', 'Priest', 'Researcher', 'Spacer', 'Bounty hunter', 'Medic', 'Executive', 'Drifter', 'Hacker', 'Entertainer', 'Asteroid miner', 'Engineer', 'Fixer', 'Dockworker', 'Courier', 'Chemist', 'Data broker', 'Pilot', 'Corporate clerk', 'Journalist', 'Mercenary', 'Smuggler'],
}
const GENDERS: NameGender[] = ['male', 'female', 'neutral']

/** Rarer entries are rolled less often: common 12, uncommon 3, rare 1, unique never (unless it is all there is). */
const WEIGHT: Record<string, number> = { common: 12, uncommon: 3, rare: 1, unique: 0 }
function weighted(list: NpcPoolEntry[], rand: () => number): string {
  if (!list.length) return ''
  const weights = list.map(e => WEIGHT[e.rarity ?? 'common'] ?? 1)
  const total = weights.reduce((a, b) => a + b, 0)
  if (total <= 0) return pickWith(list, rand).name
  let r = rand() * total
  for (let i = 0; i < list.length; i++) { r -= weights[i] as number; if (r < 0) return (list[i] as NpcPoolEntry).name }
  return (list[list.length - 1] as NpcPoolEntry).name
}
function pickWith<T>(arr: readonly T[], rand: () => number): T { return arr[Math.floor(rand() * arr.length)] as T }
function twoOf(arr: readonly string[], rand: () => number): string {
  const a = pickWith(arr, rand)
  let b = pickWith(arr, rand)
  for (let i = 0; i < 5 && b === a; i++) b = pickWith(arr, rand)
  return b === a ? a : `${a}, ${b}`
}

/** Heritages that fit an ancestry: its own and the versatile ones. */
export function heritagesFor(ancestry: string, heritages: NpcPools['heritages']): NpcPoolEntry[] {
  const a = ancestry.trim().toLowerCase()
  return heritages.filter(h => { const of = h.ancestry.trim().toLowerCase(); return !of || of === 'versatile' || of === a })
}

export function rollNpc(o: NpcRollOptions): GeneratedNpc {
  const rand = o.random ?? Math.random
  const k = o.keep ?? {}
  const gender = k.gender ?? pickWith(GENDERS, rand)
  const ancestry = k.ancestry ?? (weighted(o.pools.ancestries, rand) || 'Human')
  const own = heritagesFor(ancestry, o.pools.heritages)
  // Two in three NPCs get a heritage of their own ancestry when there is one, not a versatile one
  const ownOnly = own.filter(h => (o.pools.heritages.find(x => x.name === h.name)?.ancestry ?? '').trim().toLowerCase() === ancestry.trim().toLowerCase())
  const heritage = k.heritage ?? weighted(ownOnly.length && rand() < 2 / 3 ? ownOnly : own, rand)
  const background = k.background ?? weighted(o.pools.backgrounds, rand)
  const wanted: NpcRole = o.roleKind && o.roleKind !== 'any' ? o.roleKind : rand() < 1 / 3 ? 'adventurer' : 'commoner'
  const roleKind: NpcRole = k.role !== undefined ? (k.roleKind ?? 'commoner') : wanted === 'adventurer' && o.pools.classes.length ? 'adventurer' : 'commoner'
  const role = k.role ?? (roleKind === 'adventurer' ? weighted(o.pools.classes, rand) : pickWith(OCCUPATIONS[o.game], rand))
  const n = generateFullName(gender, ancestry)
  return {
    gender,
    name: k.name ?? `${n.first} ${n.last}`,
    ancestry, heritage, background, role, roleKind,
    personality: k.personality ?? twoOf(PERSONALITY, rand),
    mannerism: k.mannerism ?? pickWith(MANNERISM, rand),
    appearance: k.appearance ?? pickWith(APPEARANCE, rand),
    motivation: k.motivation ?? pickWith(MOTIVATION, rand),
    secret: k.secret ?? pickWith(SECRET, rand),
  }
}

/** What a generated NPC becomes on the entry: the typed fields, and lines of text to add to its body. */
export function npcToEntry(npc: GeneratedNpc): { name: string; data: { ancestry: string; class: string; title: string }; text: string } {
  // "Ancient Elf" already names its ancestry; a versatile heritage reads "Human (Changeling)"
  const ancestry = !npc.heritage ? npc.ancestry : npc.heritage.toLowerCase().includes(npc.ancestry.toLowerCase()) ? npc.heritage : `${npc.ancestry} (${npc.heritage})`
  const lines = [
    `**${[cap(npc.gender), npc.background].filter(Boolean).join(' · ')}**`,
    `**Personality:** ${npc.personality}. **Mannerism:** ${npc.mannerism}.`,
    `**Appearance:** ${npc.appearance}.`,
    `**Wants to** ${npc.motivation}.`,
  ]
  return {
    name: npc.name,
    data: { ancestry, class: npc.roleKind === 'adventurer' ? npc.role : '', title: npc.roleKind === 'commoner' ? npc.role : '' },
    // The secret is for the GM only: a hidden block, as the editor's lock makes it
    text: `${lines.join('\n\n')}\n\n> [!hidden]\n> **Secret:** ${cap(npc.secret)}.`,
  }
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
