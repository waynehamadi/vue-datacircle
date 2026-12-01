// @datacircle/vue: a Vue 3 plugin, composables and components on Datacircle's open API, https://api.datacircle.dev/v1.
// No key and no account. The client runs in server code too; the composables call from the browser.
import type { DatacircleBestPlans, DatacircleBestPlansTable, DatacircleCredit } from './components.js'

export { datacircle } from './plugin.js'
export type { DatacircleOptions } from './plugin.js'
export { DatacircleClient, DatacircleError } from './client.js'
export type { DatacircleClientOptions, DatacircleRequestOptions } from './client.js'
export {
  DATACIRCLE_KEY,
  useDatacircleApis,
  useDatacircleBest,
  useDatacircleClient,
  useDatacirclePlans,
  useDatacircleProvider,
} from './composables.js'
export type { DatacircleComposableOptions, DatacircleParamsInput, DatacircleResult, DatacircleSlugInput } from './composables.js'
export { DatacircleBestPlans, DatacircleBestPlansTable, DatacircleCredit, formatPerThousand } from './components.js'
export { DatacircleCache } from './cache.js'
export type { DatacircleEntry } from './cache.js'
export { BASE_URL, VERSION } from './constants.js'
export type * from './types.js'

// The components the plugin registers, typed in every template.
declare module 'vue' {
  export interface GlobalComponents {
    DatacircleBestPlans: typeof DatacircleBestPlans
    DatacircleBestPlansTable: typeof DatacircleBestPlansTable
    DatacircleCredit: typeof DatacircleCredit
  }
}
