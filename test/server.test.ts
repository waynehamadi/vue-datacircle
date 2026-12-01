// @vitest-environment node
// On a server (server rendering, a static site's build): the composables make no call, and give initialData when they have it.
import { createSSRApp, defineComponent, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DatacircleBestPlans, DatacircleBestPlansTable, DatacircleClient, DatacircleCredit, datacircle, useDatacircleApis } from '../src/index.js'
import { standIn } from './standin.js'
import type { StandIn } from './standin.js'

let api: StandIn

beforeAll(async () => {
  api = await standIn()
})
afterAll(() => api.close())

describe('on a server', () => {
  it('renders the components from an answer the server got, and makes no call of the composables', async () => {
    const client = new DatacircleClient({ baseUrl: api.base })
    const best = await client.best('email-finder', { limit: 3 })
    api.seen.length = 0
    const Apis = defineComponent({
      setup() {
        const { data, isLoading } = useDatacircleApis()
        return () => h('p', { id: 'apis' }, isLoading.value ? 'loading' : String(data.value?.length))
      },
    })
    const app = createSSRApp({
      render: () => h('main', [
        h(DatacircleBestPlans, { api: 'email-finder', limit: 3, initialData: best }),
        h(DatacircleBestPlansTable, { best, caption: null }),
        h(Apis),
        h(DatacircleCredit),
      ]),
    })
    app.use(datacircle, { baseUrl: api.base })
    const html = await renderToString(app)
    expect(html).toContain('<caption>Best Employee email plans</caption>')
    expect(html.match(/<table>/g)).toHaveLength(2)
    expect(html).toContain(`<a href="${best.plans[0].page}">${best.plans[0].plan}</a>`)
    expect(html).toContain('<p id="apis">loading</p>')
    expect(html).toContain('<a href="https://datacircle.dev" class="datacircle-credit">Data from Datacircle</a>')
    await new Promise(resolve => setTimeout(resolve, 50))
    expect(api.seen).toHaveLength(0)
  })
})
