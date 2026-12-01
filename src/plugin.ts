// The plugin: app.use(datacircle) gives every component the same client and cache, and registers the components by name.
import type { App } from 'vue'
import { DatacircleCache } from './cache.js'
import { DatacircleClient } from './client.js'
import { DatacircleBestPlans, DatacircleBestPlansTable, DatacircleCredit } from './components.js'
import { DATACIRCLE_KEY } from './composables.js'

/** The plugin's options. */
export interface DatacircleOptions {
  /** The API's address, to call it through a proxy of yours: https://api.datacircle.dev/v1 when left out. */
  baseUrl?: string
  /** A client of your own, like `new DatacircleClient({ baseUrl, fetch })`. */
  client?: DatacircleClient
  /** Registers DatacircleBestPlans, DatacircleBestPlansTable and DatacircleCredit for every template: true when left out. */
  components?: boolean
}

/** The Vue plugin: `app.use(datacircle)`, or `app.use(datacircle, { baseUrl })`. The composables work without it, on one cache for the page. */
export const datacircle = {
  install(app: App, options: DatacircleOptions = {}): void {
    app.provide(DATACIRCLE_KEY, new DatacircleCache(options.client ?? new DatacircleClient({ baseUrl: options.baseUrl })))
    if (options.components === false) return
    app.component('DatacircleBestPlans', DatacircleBestPlans)
    app.component('DatacircleBestPlansTable', DatacircleBestPlansTable)
    app.component('DatacircleCredit', DatacircleCredit)
  },
}
