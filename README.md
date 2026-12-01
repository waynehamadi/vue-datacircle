# Datacircle for Vue

Find the best GTM APIs. We benchmark all the GTM APIs and we put the results on our website.

Our website: https://datacircle.dev

This package gives your Vue 3 app a plugin, four composables and a few components. They call Datacircle's open API, https://api.datacircle.dev/v1. You need no key and no account.

| Composable | What you get | Call |
| --- | --- | --- |
| `useDatacircleApis()` | Every GTM API on Datacircle, with the API's slug, number of plans, number of providers and best plan | `GET /apis` |
| `useDatacircleBest(slug, { limit })` | One API's plans, sorted by score out of 100, best first. Each plan comes with a rank | `GET /apis/{slug}/best` |
| `useDatacirclePlans({ api, query, sort, limit, offset })` | Search plans by API, provider name or plan name. You can sort them by score, provider or price | `GET /plans` |
| `useDatacircleProvider(slug, { plans })` | The APIs a provider sells, and the provider's rank and plans on each API | `GET /providers/{slug}` |

For Nuxt, use the Nuxt module, `@datacircle/nuxt`.

## Install

```bash
npm install @datacircle/vue
```

The package works with Vue 3.3 and later.

```ts
import { createApp } from 'vue'
import { datacircle } from '@datacircle/vue'
import App from './App.vue'

createApp(App).use(datacircle).mount('#app')
```

The plugin registers the Datacircle components for all your templates. The composables work without the plugin too.

## Show the best plans

`DatacircleBestPlans` shows an API's best plans as a table:

```vue
<template>
  <DatacircleBestPlans api="email-finder" :limit="5" />
</template>
```

The table shows each plan's rank, provider, name, score and price for 1,000 results. Each plan name links to the plan's page on datacircle.dev. A credit line under the table links to the page of the API's best plans.

Set `caption` for your own table title, or `:caption="null"` for no title. The `loading` slot replaces the "Loading…" line. The `error` slot gets `{ error }`.

## Use the composables

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { useDatacirclePlans } from '@datacircle/vue'

const api = ref('email-finder')
const { data, error, isLoading } = useDatacirclePlans({ api, sort: 'price', limit: 5 })
</script>

<template>
  <select v-model="api">
    <option value="email-finder">Email finder</option>
    <option value="phone-finder">Phone finder</option>
  </select>
  <p v-if="isLoading">Loading…</p>
  <p v-else-if="error">{{ error.message }}</p>
  <ol v-else>
    <li v-for="plan in data?.plans" :key="plan.page">
      <a :href="plan.page">{{ plan.provider }} {{ plan.plan }}</a>: ${{ plan.perThousand }} per 1,000
    </li>
  </ol>
</template>
```

Each composable returns `data`, `error` and `isLoading` as refs. Each composable also returns `refetch`.

- **useDatacircleApis()** lists every API on our sheet, with the best plan for each.
- **useDatacircleBest(slug, { limit })** gives one API's plans, best first. Set `slug` to an API's slug, like `email-finder`. Set `limit` from 1 to 50 plans. Leave `limit` out and you get 10.
- **useDatacirclePlans({ api, query, sort, limit, offset })** searches every plan. Set `api` to an API's slug or name. Set `query` to words that must all be in the provider name or the plan name, like `bright data`. Sort by `score`, `provider` or `price`. Set `limit` from 1 to 50. Leave `limit` out and you get 10. Set `offset` to the number of plans to skip.
- **useDatacircleProvider(slug, { plans })** gives one provider, like `bright-data`, with the provider's rank on each API. Set `plans` to `all` for every plan on each API. Set `plans` to `best` for the best plan alone. Set `plans` to `none` for no plans.

A slug can be a string, a ref or a getter. The parameters can be an object, a `reactive` object, a ref, or a getter like `() => ({ limit: props.limit })`. Each parameter can be a ref too. Change a parameter and the composable calls the API again. The composable makes no call for an empty slug.

Components that ask for the same call share one call. The answer stays in memory until the page closes. Ask again from another component and the composable shows the answer at once. `refetch()` calls the API again. A call stops when no component waits for the answer any more.

## Server code

`DatacircleClient` has four methods, one for each API call. The client works in the browser, in Node and in other server code:

```ts
import { DatacircleClient } from '@datacircle/vue'

const datacircle = new DatacircleClient()
const best = await datacircle.best('email-finder', { limit: 5 })
console.log(best.plans[0].provider)
```

The client's methods are `apis()`, `best(slug, { limit })`, `plans({ api, query, sort, limit, offset })` and `provider(slug, { plans })`. Each method takes the options of `fetch` as the last argument, like `signal`.

The composables call the API from the browser only. On a server, the composables make no call. Give the server's answer to a composable as `initialData`. Give the server's answer to `DatacircleBestPlans` as `initial-data`:

```ts
const { data } = useDatacircleBest('email-finder', { limit: 5 }, { initialData: best })
```

The composable shows `initialData` and makes no call. Change the parameters and the composable calls the API again. `DatacircleBestPlansTable` shows the server's answer as a table, with no call: `<DatacircleBestPlansTable :best="best" />`.

## Credit

The API's data is under the CC BY 4.0 license. `<DatacircleCredit />` gives the credit: a link to https://datacircle.dev that says "Data from Datacircle". Set `href` to the data's source page, like `best.bestPage`. To change the link text, put your words between the tags.

## Types

Each answer from the API has a TypeScript type. You can import the types:

```ts
import type { DatacircleApi, DatacirclePlan, DatacircleProvider } from '@datacircle/vue'
```

Each plan comes with `provider`, `plan`, `rank`, `score` and `perThousand`, the price of 1,000 results in dollars. Plans hold `pay`, the price of the plan, and `currency`, the currency of `pay`. The `page` field holds the link to the plan's page on datacircle.dev. The `pricingPage` and `docs` fields link the provider's pages. Read what each key means at https://datacircle.dev/fields.

Vue templates also get the types of each component in the plugin.

## Errors

On a refused call, the composable's `error` is a `DatacircleError`. `error.status` holds the status, like 404. `error.message` holds the API's words, like `no API has the slug nope`. The client's methods throw the same error. On a failed connection to the API, `error.status` is 0.

## Network

Each call is one HTTPS GET request to https://api.datacircle.dev/v1. The request holds only the call's parameters, and no key. The API takes up to 60 calls a minute from one IP address. After a 429, the client waits for the delay in the API's answer. The client waits 30 seconds at most. Then the client calls again once. A call fails after 30 seconds without an answer. The package stores nothing outside the page's memory.

To call the API through a proxy, pass your proxy's URL as `baseUrl`: `app.use(datacircle, { baseUrl: 'https://your-proxy.example/v1' })`. To use your own client, pass your client as the `client` option. To skip the plugin's components, pass `components: false`. For calls in event handlers, get the plugin's client from `useDatacircleClient()`.

## Links

- Datacircle: https://datacircle.dev
- The API: https://datacircle.dev/api
- The API's spec: https://api.datacircle.dev/v1/openapi.json
- What each key means: https://datacircle.dev/fields
- The Nuxt module: https://www.npmjs.com/package/@datacircle/nuxt

MIT license.
