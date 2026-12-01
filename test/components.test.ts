// @vitest-environment happy-dom
// The components, by name in a template through the plugin, on the stand-in.
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { DatacircleBestPlansTable, DatacircleCredit, datacircle, formatPerThousand } from '../src/index.js'
import type { DatacircleBest } from '../src/index.js'
import { standIn } from './standin.js'
import type { StandIn } from './standin.js'
import bestEmail from './fixtures/best-email-finder.json'

let api: StandIn

enableAutoUnmount(afterEach)

beforeAll(async () => {
  api = await standIn()
})
afterAll(() => api.close())
beforeEach(() => {
  api.seen.length = 0
  api.delay = 0
})

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

function page(template: string, options: object = {}) {
  return mount({ template }, { global: { plugins: [[datacircle, { baseUrl: api.base, ...options }]] } })
}

async function until(check: () => boolean) {
  for (let i = 0; i < 300 && !check(); i++) await wait(10)
  expect(check()).toBe(true)
  await flushPromises()
}

describe('DatacircleBestPlans', () => {
  it('shows an API\'s best plans as a table, each linking its page, with the credit', async () => {
    const wrapper = page('<DatacircleBestPlans api="email-finder" :limit="3" id="best" class="mine" />')
    expect(wrapper.find('p.datacircle-loading').text()).toBe('Loading…')
    await until(() => wrapper.find('table').exists())
    expect(api.seen.map(s => s.path)).toEqual(['/apis/email-finder/best?limit=3'])
    const figure = wrapper.find('figure')
    expect([figure.attributes('id'), figure.classes()]).toEqual(['best', ['datacircle-best', 'mine']])
    expect(wrapper.find('caption').text()).toBe('Best Employee email plans')
    expect(wrapper.findAll('th').map(th => th.text())).toEqual(['Rank', 'Provider', 'Plan', 'Score /100', '$ per 1,000'])
    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(bestEmail.plans.length)
    const first = bestEmail.plans[0]
    expect(rows[0].findAll('td').map(td => td.text())).toEqual(
      [String(first.rank), first.provider, first.plan, String(first.score), formatPerThousand(first.perThousand)])
    expect(rows[0].find('a').attributes('href')).toBe(first.page)
    expect(wrapper.find('a.datacircle-credit').attributes('href')).toBe('https://datacircle.dev/best-email-finder-api')
  })

  it('hides the caption on null, and shows the API\'s words on a refusal', async () => {
    const wrapper = page(`<div>
      <DatacircleBestPlans api="email-finder" :caption="null" />
      <DatacircleBestPlans api="nope" />
    </div>`)
    await until(() => wrapper.find('table').exists() && wrapper.find('.datacircle-error').exists())
    expect(wrapper.find('caption').exists()).toBe(false)
    expect(wrapper.find('p.datacircle-error').text()).toBe('no API has the slug nope')
    expect(wrapper.find('p.datacircle-error').attributes('role')).toBe('alert')
  })

  it('takes a loading and an error slot, the attributes on their one element', async () => {
    api.delay = 100
    const wrapper = page(`<DatacircleBestPlans api="nope" id="slot">
      <template #loading><span>wait</span></template>
      <template #error="{ error }"><strong>{{ error.status }} {{ error.message }}</strong></template>
    </DatacircleBestPlans>`)
    expect(wrapper.find('span#slot').text()).toBe('wait')
    await until(() => wrapper.find('strong').exists())
    expect(wrapper.find('strong#slot').text()).toBe('404 no API has the slug nope')
  })

  it('shows initialData with no call, and calls again when its API changes', async () => {
    const wrapper = mount({
      template: '<DatacircleBestPlans :api="api" :initial-data="initial" />',
      data: () => ({ api: 'email-finder', initial: bestEmail }),
    }, { global: { plugins: [[datacircle, { baseUrl: api.base }]] } })
    expect(wrapper.findAll('tbody tr')).toHaveLength(bestEmail.plans.length)
    await wait(50)
    expect(api.seen).toHaveLength(0)
    await wrapper.setData({ api: 'phone-finder' })
    await until(() => wrapper.find('caption').exists() && wrapper.find('caption').text() === 'Best Employee phone plans')
    expect(api.seen.map(s => s.path)).toEqual(['/apis/phone-finder/best?limit=5'])
  })
})

describe('DatacircleBestPlansTable and DatacircleCredit', () => {
  it('render an answer you have, with no call', async () => {
    const wrapper = mount(DatacircleBestPlansTable, { props: { best: bestEmail as unknown as DatacircleBest, caption: 'Email finders' } })
    expect(wrapper.find('caption').text()).toBe('Email finders')
    await wait(50)
    expect(api.seen).toHaveLength(0)
  })

  it('link datacircle.dev, a page given, in words given', () => {
    expect(mount(DatacircleCredit).html()).toBe('<a href="https://datacircle.dev" class="datacircle-credit">Data from Datacircle</a>')
    const own = mount(DatacircleCredit, { props: { href: 'https://datacircle.dev/best-email-finder-api' }, slots: { default: 'Ranks by Datacircle' }, attrs: { id: 'credit' } })
    expect(own.html()).toBe('<a href="https://datacircle.dev/best-email-finder-api" class="datacircle-credit" id="credit">Ranks by Datacircle</a>')
  })

  it('format dollars for 1,000', () => {
    expect([0, 0.017, 1.5, 12, null].map(formatPerThousand)).toEqual(['$0.00', '$0.017', '$1.50', '$12.00', '–'])
  })
})

describe('the plugin', () => {
  it('registers no component when told not to', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const wrapper = page('<DatacircleCredit />', { components: false })
    expect(wrapper.find('a').exists()).toBe(false)
    expect(warn.mock.calls.some(call => String(call[0]).includes('Failed to resolve component: DatacircleCredit'))).toBe(true)
    warn.mockRestore()
  })
})
