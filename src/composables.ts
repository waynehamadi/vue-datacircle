// Vue composables on Datacircle's open API, https://api.datacircle.dev/v1: no key and no account. Components that ask for the
// same call share it, and its answer is kept: the plugin's cache holds them, else one cache for the whole page.
import { computed, hasInjectionContext, inject, toValue, watch } from 'vue'
import type { ComputedRef, InjectionKey, MaybeRefOrGetter } from 'vue'
import { DatacircleCache } from './cache.js'
import { DatacircleClient } from './client.js'
import type {
  DatacircleApi,
  DatacircleBest,
  DatacircleBestParams,
  DatacirclePlans,
  DatacirclePlansParams,
  DatacircleProvider,
  DatacircleProviderParams,
} from './types.js'

/** The key the plugin provides its cache by. Symbol.for: one key, should a page load the package twice. */
export const DATACIRCLE_KEY = Symbol.for('@datacircle/vue') as InjectionKey<DatacircleCache>

let pageCache: DatacircleCache | undefined

function useCache(): DatacircleCache {
  const provided = hasInjectionContext() ? inject(DATACIRCLE_KEY, null) : null
  return provided ?? (pageCache ??= new DatacircleCache(new DatacircleClient()))
}

/** The client the composables call: the plugin's, else the page's. Use it in event handlers. */
export function useDatacircleClient(): DatacircleClient {
  return useCache().client
}

/** What each composable gives. */
export interface DatacircleResult<T> {
  /** The API's answer, once it came. Kept while `refetch` calls again. */
  data: ComputedRef<T | undefined>
  /** Why the last call failed: a `DatacircleError` holds the API's status and words. */
  error: ComputedRef<Error | undefined>
  /** Whether a call is under way. */
  isLoading: ComputedRef<boolean>
  /** Calls the API again. */
  refetch: () => Promise<void>
}

/** A composable's options. */
export interface DatacircleComposableOptions<T> {
  /** An answer you already have, like one your server got with `DatacircleClient`: the composable shows it and makes no call. */
  initialData?: T
}

/** Parameters as a composable takes them: a plain object, a ref or getter of one, or an object whose values are refs or getters. */
export type DatacircleParamsInput<P> = MaybeRefOrGetter<{ [K in keyof P]?: MaybeRefOrGetter<P[K] | null | undefined> } | null | undefined>

/** A slug as a composable takes it: a string, a ref or a getter. No call while it is empty. */
export type DatacircleSlugInput = MaybeRefOrGetter<string | null | undefined>

// Calls are made in the browser alone: on a server the composables give `initialData`, or nothing, and make no call.
const IN_BROWSER = typeof window !== 'undefined'

function read<P extends object>(params: DatacircleParamsInput<P>): P {
  const values: Record<string, unknown> = {}
  for (const [name, value] of Object.entries(toValue(params) ?? {})) values[name] = toValue(value)
  return values as P
}

function filled(slug: string | null | undefined): slug is string {
  return typeof slug === 'string' && slug.trim() !== ''
}

function useCall<T>(address: (client: DatacircleClient) => string | null, initialData: T | undefined): DatacircleResult<T> {
  const cache = useCache()
  const url = computed(() => address(cache.client))
  // initialData is the answer of the first call alone: a call with other parameters is made.
  if (url.value !== null && initialData !== undefined) cache.seed(url.value, { data: initialData, isLoading: false })
  if (IN_BROWSER) {
    // Stopped with the component, or the effect scope, that called the composable: its call is cancelled when nobody else waits.
    watch(url, (now, _, onCleanup) => {
      if (now !== null) onCleanup(cache.hold(now))
    }, { immediate: true })
  }
  const entry = computed(() => (url.value === null ? undefined : cache.get<T>(url.value)))
  return {
    data: computed(() => entry.value?.data),
    error: computed(() => entry.value?.error),
    isLoading: computed(() => url.value !== null && (entry.value?.isLoading ?? true)),
    refetch: () => (url.value === null ? Promise.resolve() : cache.load(url.value)),
  }
}

/**
 * Every API on Datacircle's sheet, with its slug, how many plans and providers it has, its best plan and its pages.
 * `GET /apis`
 */
export function useDatacircleApis(options: DatacircleComposableOptions<DatacircleApi[]> = {}): DatacircleResult<DatacircleApi[]> {
  return useCall(client => client.apisUrl(), options.initialData)
}

/**
 * An API's plans, best first by their score out of 100, each with its rank. `GET /apis/{slug}/best`
 * @param slug The API's slug, like "email-finder": a string, a ref or a getter. No call while it is empty.
 * @param params `{ limit }`, each a value, a ref or a getter. A change calls again.
 */
export function useDatacircleBest(
  slug: DatacircleSlugInput,
  params: DatacircleParamsInput<DatacircleBestParams> = {},
  options: DatacircleComposableOptions<DatacircleBest> = {},
): DatacircleResult<DatacircleBest> {
  return useCall((client) => {
    const value = toValue(slug)
    return filled(value) ? client.bestUrl(value, read(params)) : null
  }, options.initialData)
}

/**
 * Every plan, or one API's, or those whose provider or plan name holds every word of `query`, sorted by score, provider
 * or price. `GET /plans`
 * @param params `{ api, query, sort, limit, offset }`, each a value, a ref or a getter. A change calls again.
 */
export function useDatacirclePlans(
  params: DatacircleParamsInput<DatacirclePlansParams> = {},
  options: DatacircleComposableOptions<DatacirclePlans> = {},
): DatacircleResult<DatacirclePlans> {
  return useCall(client => client.plansUrl(read(params)), options.initialData)
}

/**
 * One provider on every API it sells: its rank on each and its plans there. `GET /providers/{slug}`
 * @param slug The provider's slug, like "bright-data": a string, a ref or a getter. No call while it is empty.
 * @param params `{ plans }`, a value, a ref or a getter. A change calls again.
 */
export function useDatacircleProvider(
  slug: DatacircleSlugInput,
  params: DatacircleParamsInput<DatacircleProviderParams> = {},
  options: DatacircleComposableOptions<DatacircleProvider> = {},
): DatacircleResult<DatacircleProvider> {
  return useCall((client) => {
    const value = toValue(slug)
    return filled(value) ? client.providerUrl(value, read(params)) : null
  }, options.initialData)
}
