// @vitest-environment node
// The four calls on the live API, https://api.datacircle.dev/v1: run by `npm run test:live` (DATACIRCLE_LIVE=1).
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { describe, expect, it } from 'vitest'
import { DatacircleBestPlansTable, DatacircleClient, DatacircleError } from '../src/index.js'

const live = process.env.DATACIRCLE_LIVE === '1'
const client = new DatacircleClient()

describe.skipIf(!live)('the live API', () => {
  it('lists every API', async () => {
    const apis = await client.apis()
    expect(apis.length).toBeGreaterThan(50)
    expect(apis.find(a => a.slug === 'email-finder')?.bestPage).toBe('https://datacircle.dev/best-email-finder-api')
  })

  it('gives an API\'s best plans, ranked', async () => {
    const best = await client.best('email-finder', { limit: 3 })
    expect(best.plans.map(p => p.rank)).toEqual([1, 2, 3])
    const html = await renderToString(createSSRApp({ render: () => h(DatacircleBestPlansTable, { best }) }))
    expect(html).toContain(best.plans[0].plan)
    expect(html).toContain('href="https://datacircle.dev/best-email-finder-api" class="datacircle-credit"')
  })

  it('searches the plans', async () => {
    const found = await client.plans({ api: 'email-finder', query: 'getprospect', sort: 'price', limit: 2 })
    expect(found.plans.length).toBeGreaterThan(0)
    expect(found.plans.every(p => p.provider === 'GetProspect')).toBe(true)
    const prices = found.plans.map(p => p.perThousand ?? Infinity)
    expect([...prices].sort((a, b) => a - b)).toEqual(prices)
  })

  it('gives a provider on every API it sells', async () => {
    const provider = await client.provider('bright-data', { plans: 'none' })
    expect(provider.provider).toBe('Bright Data')
    expect(provider.apis.length).toBeGreaterThan(10)
    expect(provider.apis.every(a => a.plans === undefined && a.planCount > 0)).toBe(true)
  })

  it('gives the API\'s words on a refusal', async () => {
    const missing = await client.best('nope').catch(e => e)
    expect(missing).toBeInstanceOf(DatacircleError)
    expect([missing.status, missing.message]).toEqual([404, 'no API has the slug nope'])
    const bad = await client.plans({ limit: 99 }).catch(e => e)
    expect([bad.status, bad.message]).toEqual([400, 'limit must be 1 or more and 50 or less'])
  })
})
