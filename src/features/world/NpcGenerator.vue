<script setup lang="ts">
/**
 * Rolls an NPC on the NPC entry itself: name, ancestry and heritage, background, class or occupation,
 * and a few lines of character. Lock what you like, roll again, then "Use this" fills the entry.
 */
import { computed, reactive, ref, watch } from 'vue'
import { Dices, Lock, LockOpen } from 'lucide-vue-next'
import type { GameId } from '@/domain/game'
import { NPC_FIELDS, npcToEntry, rollNpc, type GeneratedNpc, type NpcField, type NpcPools, type NpcRole } from '@/domain/rules/npcGenerator'
import { rulesNpcPools } from '@/data/rules'
import { campaigns } from '@/ui/workbench'

const props = defineProps<{ campaignId: string }>()
const emit = defineEmits<{ use: [result: ReturnType<typeof npcToEntry>]; close: [] }>()

const game = computed<GameId>(() => campaigns.value.find(c => c.id === props.campaignId)?.game ?? 'pf2e')
const pools = ref<NpcPools>({ ancestries: [], heritages: [], backgrounds: [], classes: [] })
const roleKind = ref<NpcRole | 'any'>('any')
const locked = reactive(new Set<NpcField>())
const npc = ref<GeneratedNpc | null>(null)

const LABEL: Record<NpcField, string> = {
  gender: 'Gender', name: 'Name', ancestry: 'Ancestry', heritage: 'Heritage', background: 'Background', role: 'Class / occupation',
  personality: 'Personality', mannerism: 'Mannerism', appearance: 'Appearance', motivation: 'Wants to', secret: 'Secret',
}

function roll() {
  const keep: Partial<GeneratedNpc> = {}
  if (npc.value) for (const f of locked) Object.assign(keep, { [f]: npc.value[f] }, f === 'role' ? { roleKind: npc.value.roleKind } : {})
  npc.value = rollNpc({ game: game.value, pools: pools.value, keep, roleKind: roleKind.value })
}
function toggle(f: NpcField) { if (locked.has(f)) locked.delete(f); else locked.add(f) }

watch(game, async (g) => { pools.value = await rulesNpcPools(g); roll() }, { immediate: true })
watch(roleKind, () => { locked.delete('role'); roll() })
const empty = computed(() => !pools.value.ancestries.length)
</script>

<template>
  <section class="gen" data-test="npc-generator">
    <header>
      <b>Generate an NPC</b>
      <select v-model="roleKind" class="input" aria-label="Kind of NPC"><option value="any">Anyone</option><option value="commoner">Commoner</option><option value="adventurer">Adventurer (class)</option></select>
      <button class="btn btn-primary" data-test="npc-roll" @click="roll"><Dices :size="15" /> Roll</button>
      <button class="btn" data-test="npc-use" :disabled="!npc" @click="npc && emit('use', npcToEntry(npc))">Use this</button>
      <button class="btn btn-ghost" @click="emit('close')">Close</button>
    </header>
    <p v-if="empty" class="faint">Sync the compendium to roll ancestries, heritages, backgrounds and classes from it.</p>
    <dl v-if="npc">
      <template v-for="f in NPC_FIELDS" :key="f">
        <dt :id="`npc-gen-${f}`">{{ LABEL[f] }}</dt>
        <dd :class="{ locked: locked.has(f) }" :data-test="`npc-${f}`">
          <span>{{ npc[f] || '—' }}<i v-if="f === 'role'" class="faint"> ({{ npc.roleKind === 'adventurer' ? 'class' : 'occupation' }})</i></span>
          <button class="btn btn-ghost btn-icon" :title="locked.has(f) ? 'Unlock: roll it again' : 'Lock: keep it when rolling'" :aria-label="locked.has(f) ? 'Unlock' : 'Lock'" :aria-describedby="`npc-gen-${f}`" @click="toggle(f)">
            <Lock v-if="locked.has(f)" :size="13" /><LockOpen v-else :size="13" />
          </button>
        </dd>
      </template>
    </dl>
    <p class="faint hint">“Use this” sets the name, ancestry and class or title, and adds the rest to the text (the secret in a hidden block).</p>
  </section>
</template>

<style scoped>
.gen { border: var(--frame); border-radius: var(--radius); padding: .7rem .9rem; margin-bottom: 1rem; background: var(--bg-raised, transparent); }
header { display: flex; gap: .4rem; align-items: center; flex-wrap: wrap; margin-bottom: .5rem; } header b { margin-right: auto; font-family: var(--font-title); }
header .input { width: auto; }
dl { display: grid; grid-template-columns: max-content 1fr; gap: .1rem .9rem; margin: 0; font-size: .9rem; }
dt { color: var(--text-dim); padding-top: .2rem; }
dd { margin: 0; display: flex; align-items: center; justify-content: space-between; gap: .4rem; }
dd.locked span { color: var(--accent); }
dd .btn-icon { opacity: .45; } dd .btn-icon:hover, dd.locked .btn-icon { opacity: 1; color: var(--accent); }
.hint { font-size: .8rem; margin: .5rem 0 0; }
</style>
