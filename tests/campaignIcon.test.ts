import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { StarTomeDb, getDb, useDbForTests } from '@/data/db'
import { updateCampaign } from '@/data/campaigns'
import { collectImageIds } from '@/domain/images'
import { createCampaign } from '@/data/repo'

const C = 'camp-icon'

beforeEach(async () => {
  useDbForTests(new StarTomeDb(`icon-${Math.random()}`))
  await createCampaign({ id: C, name: 'Embers', description: '', game: 'pf2e' })
})

describe('campaign icon', () => {
  it('starts empty, is set and removed, and counts as a used image', async () => {
    expect((await getDb().rows('campaigns').get(C))?.icon).toBeNull()
    await updateCampaign(C, { icon: { imageId: 'img-1' } })
    const row = await getDb().rows('campaigns').get(C)
    expect(row?.icon).toEqual({ imageId: 'img-1' })
    const used = new Set<string>()
    collectImageIds(row, used)
    expect(used.has('img-1')).toBe(true)
    await updateCampaign(C, { name: 'Embers' })
    expect((await getDb().rows('campaigns').get(C))?.icon).toEqual({ imageId: 'img-1' })
    await updateCampaign(C, { icon: null })
    expect((await getDb().rows('campaigns').get(C))?.icon).toBeNull()
  })
})
