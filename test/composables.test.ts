// @vitest-environment happy-dom
// The composables in a mounted app, on the stand-in: one call each, called again on each change, shared, kept and cancelled.
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createApp, defineComponent, effectScope, h, reactive, ref } from 'vue'
import type { Component } from 'vue'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  BASE_URL,
  DatacircleClient,
  DatacircleError,
  datacircle,
  useDatacircleApis,
  useDatacircleBest,
  useDatacircleClient,
  useDatacirclePlans,
  useDatacircleProvider,
} from '../src/index.js'
import type { DatacircleBest, DatacircleResult } from '../src/index.js'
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
const paths = () => api.seen.map(s => s.path)

async function until(check: () => boolean) {
  for (let i = 0; i < 300 && !check(); i++) await wait(10)
  expect(check()).toBe(true)
  await flushPromises()
}

// A component that runs `setup` and renders nothing, mounted with a plugin of its own (a fresh cache) on the stand-in.
function run<T>(setup: () => T, plugin: object | null = {}) {
  let result!: T
  const component: Component = defineComponent({
    setup() {
      result = setup()
      return () => h('div')
    },
  })
  const wrapper = mount(component, { global: { plugins: plugin === null ? [] : [[datacircle, { baseUrl: api.base, ...plugin }]] } })
  return { result, wrapper }
}

const done = (...results: DatacircleResult<unknown>[]) => () => results.every(r => !r.isLoading.value)

describe('the composables', () => {
  it('make their call once each and give its answer', async () => {
    const { result } = run(() => ({
      apis: useDatacircleApis(),
      best: useDatacircleBest('email-finder', { limit: 3 }),
      plans: useDatacirclePlans({ api: 'email-finder', sort: 'price', limit: 5 }),
      provider: useDatacircleProvider('bright-data', { plans: 'none' }),
    }))
    expect([result.apis.isLoading.value, result.apis.data.value]).toEqual([true, undefined])
    await until(done(result.apis, result.best, result.plans, result.provider))
    expect(result.apis.data.value?.[0].slug).toBe('linkedin-profile')
    expect(result.best.data.value?.plans[0].rank).toBe(1)
    expect(result.plans.data.value?.plans).toHaveLength(5)
    expect(result.provider.data.value?.provider).toBe('Bright Data')
    expect(result.best.error.value).toBeUndefined()
    expect([...paths()].sort()).toEqual([
      '/apis',
      '/apis/email-finder/best?limit=3',
      '/plans?api=email-finder&sort=price&limit=5',
      '/providers/bright-data?plans=none',
    ])
  })

  it('call again when a ref, a getter or a reactive object changes, once each, and keep each answer', async () => {
    const slug = ref('email-finder')
    const limit = ref(3)
    const search = reactive({ api: 'email-finder', sort: 'price' as const })
    const state = reactive({ provider: 'bright-data', plans: 'none' as 'none' | 'best' })
    const { result } = run(() => ({
      best: useDatacircleBest(slug, { limit }),
      plans: useDatacirclePlans(search),
      provider: useDatacircleProvider(() => state.provider, () => ({ plans: state.plans })),
    }))
    await until(done(result.best, result.plans, result.provider))
    expect(paths()).toHaveLength(3)

    const step = async (change: () => void, expected: string[]) => {
      const before = api.seen.length
      change()
      await wait(30)
      await until(done(result.best, result.plans, result.provider))
      expect(paths().slice(before)).toEqual(expected)
    }
    await step(() => { slug.value = 'phone-finder' }, ['/apis/phone-finder/best?limit=3'])
    expect(result.best.data.value?.slug).toBe('phone-finder')
    await step(() => { limit.value = 5 }, ['/apis/phone-finder/best?limit=5'])
    await step(() => { search.api = 'phone-finder' }, ['/plans?api=phone-finder&sort=price'])
    await step(() => { state.plans = 'best' }, ['/providers/bright-data?plans=best'])
    // Back to answers already had: shown at once, no call.
    await step(() => {
      slug.value = 'email-finder'
      limit.value = 3
      search.api = 'email-finder'
      state.plans = 'none'
    }, [])
    expect(result.best.data.value?.slug).toBe('email-finder')
    expect(result.best.isLoading.value).toBe(false)
  })

  it('share one call among the components that ask for it', async () => {
    const plugin = [datacircle, { baseUrl: api.base }] as const
    const Best = defineComponent({
      setup() {
        const { data } = useDatacircleBest('email-finder', { limit: 3 })
        return () => h('p', data.value ? data.value.plans[0].provider : 'loading')
      },
    })
    const wrapper = mount(defineComponent({ setup: () => () => h('div', [h(Best), h(Best), h(Best)]) }), { global: { plugins: [plugin] } })
    await until(() => !wrapper.text().includes('loading'))
    expect(wrapper.findAll('p').map(p => p.text())).toEqual(Array(3).fill(bestEmail.plans[0].provider))
    expect(paths()).toEqual(['/apis/email-finder/best?limit=3'])
  })

  it('make no call while a slug is empty, and one once it is filled', async () => {
    const slug = ref<string | null>('  ')
    const { result } = run(() => useDatacircleBest(slug))
    await wait(50)
    expect([paths(), result.isLoading.value, result.data.value]).toEqual([[], false, undefined])
    slug.value = 'email-finder'
    await until(() => result.data.value !== undefined)
    expect(paths()).toEqual(['/apis/email-finder/best'])
  })

  it('cancel a call nobody waits for any more, and let it run while one does', async () => {
    api.delay = 400
    const first = run(() => useDatacircleApis())
    await wait(50)
    first.wrapper.unmount()
    await wait(100)
    expect(api.seen.map(s => [s.path, s.closed])).toEqual([['/apis', true]])

    api.seen.length = 0
    const plugin = [datacircle, { baseUrl: api.base }] as const
    const show = ref(true)
    const Apis = defineComponent({
      setup() {
        const { data } = useDatacircleApis()
        return () => h('p', data.value ? `${data.value.length} APIs` : 'loading')
      },
    })
    const wrapper = mount(defineComponent({ setup: () => () => h('div', [show.value ? h(Apis) : null, h(Apis)]) }), { global: { plugins: [plugin] } })
    await wait(50)
    show.value = false
    await until(() => !wrapper.text().includes('loading'))
    expect(api.seen.map(s => [s.path, s.closed])).toEqual([['/apis', false]])
    expect(wrapper.text()).toMatch(/^\d+ APIs$/)
  })

  it('show initialData at once with no call, and call for other parameters', async () => {
    const slug = ref('email-finder')
    const { result } = run(() => useDatacircleBest(slug, {}, { initialData: bestEmail as unknown as DatacircleBest }))
    expect([result.data.value?.plans[0].provider, result.isLoading.value]).toEqual([bestEmail.plans[0].provider, false])
    await wait(50)
    expect(paths()).toEqual([])
    slug.value = 'phone-finder'
    expect(result.isLoading.value).toBe(true)
    await until(() => result.data.value?.slug === 'phone-finder')
    expect(paths()).toEqual(['/apis/phone-finder/best'])
  })

  it('call again on refetch, the answer kept meanwhile', async () => {
    const { result } = run(() => useDatacircleApis())
    await until(done(result))
    api.delay = 100
    const again = result.refetch()
    expect([result.isLoading.value, result.data.value?.[0].slug]).toEqual([true, 'linkedin-profile'])
    await again
    expect([result.isLoading.value, paths()]).toEqual([false, ['/apis', '/apis']])
  })

  it('give a refusal as a DatacircleError in the API\'s words, and try again for the next component', async () => {
    const first = run(() => useDatacircleBest('nope'))
    await until(done(first.result))
    const error = first.result.error.value as DatacircleError
    expect(error).toBeInstanceOf(DatacircleError)
    expect([error.status, error.message, first.result.data.value]).toEqual([404, 'no API has the slug nope', undefined])
    const missing = run(() => useDatacircleProvider('nope'))
    await until(done(missing.result))
    expect((missing.result.error.value as DatacircleError).message).toMatch(/^no provider has the slug nope/)
  })

  it('take the plugin\'s client, and the live API without the plugin', () => {
    const own = new DatacircleClient({ baseUrl: api.base })
    expect(run(() => useDatacircleClient(), { client: own }).result).toBe(own)
    expect(run(() => useDatacircleClient()).result.baseUrl).toBe(api.base)
    expect(run(() => useDatacircleClient(), null).result.baseUrl).toBe(BASE_URL)
    expect(useDatacircleClient().baseUrl).toBe(BASE_URL)
  })

  it('run in an effect scope out of any component, stopped with it', async () => {
    const app = createApp({})
    app.use(datacircle, { baseUrl: api.base })
    const scope = effectScope()
    const result = app.runWithContext(() => scope.run(() => useDatacirclePlans({ query: 'bright data' })))!
    await until(done(result))
    expect([paths(), result.data.value?.plans.length]).toEqual([['/plans?query=bright+data'], 5])
    api.delay = 400
    void result.refetch()
    await wait(50)
    scope.stop()
    await wait(100)
    expect(api.seen.map(s => s.closed)).toEqual([false, true])
  })
})
