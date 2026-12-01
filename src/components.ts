// An API's best plans as a table, and a link to datacircle.dev, the credit the API's data asks for (CC BY 4.0).
// Render functions, no template to compile: they run in any build, and on a server.
import { defineComponent, h } from 'vue'
import type { PropType, VNode } from 'vue'
import { HOME } from './constants.js'
import { useDatacircleBest } from './composables.js'
import type { DatacircleBest, DatacirclePlan } from './types.js'

/** A link to https://datacircle.dev that says "Data from Datacircle": its words in the default slot, its page in `href`. */
export const DatacircleCredit = defineComponent({
  name: 'DatacircleCredit',
  props: {
    /** The page the link opens, like an answer's `bestPage`: https://datacircle.dev when left out or null. */
    href: { type: String as PropType<string | null>, default: null },
  },
  setup(props, { slots }) {
    return () => h('a', { href: props.href || HOME, class: 'datacircle-credit' }, slots.default?.() ?? 'Data from Datacircle')
  },
})

const DOLLARS = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })
const CENTS = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumSignificantDigits: 2 })

/** Dollars for 1,000: cents kept below $1, like $0.017. */
export function formatPerThousand(value: number | null | undefined): string {
  if (value === null || value === undefined) return '–'
  return value > 0 && value < 1 ? CENTS.format(value) : DOLLARS.format(value)
}

function key(plan: DatacirclePlan, index: number): string {
  return `${plan.page || `${plan.provider} ${plan.plan}`} ${index}`
}

/** The plans of an answer of `best()` or `useDatacircleBest`, best first: rank, provider, plan (a link to its page on datacircle.dev), score out of 100, $ per 1,000. */
export const DatacircleBestPlansTable = defineComponent({
  name: 'DatacircleBestPlansTable',
  props: {
    /** The answer of `best()` or `useDatacircleBest`. */
    best: { type: Object as PropType<DatacircleBest>, required: true },
    /** The table's caption: "Best <API> plans" when left out, none when null. */
    caption: { type: String as PropType<string | null>, default: undefined },
  },
  setup(props) {
    return () => h('figure', { class: 'datacircle-best' }, [
      h('table', [
        props.caption === null ? null : h('caption', props.caption ?? `Best ${props.best.api} plans`),
        h('thead', h('tr', ['Rank', 'Provider', 'Plan', 'Score /100', '$ per 1,000'].map(name => h('th', { scope: 'col' }, name)))),
        h('tbody', props.best.plans.map((plan, index) => h('tr', { key: key(plan, index) }, [
          h('td', String(plan.rank ?? '–')),
          h('td', plan.provider),
          h('td', plan.page ? h('a', { href: plan.page }, plan.plan) : plan.plan),
          h('td', String(plan.score ?? '–')),
          h('td', formatPerThousand(plan.perThousand)),
        ]))),
      ]),
      h('figcaption', h(DatacircleCredit, { href: props.best.bestPage })),
    ])
  },
})

// A slot of one element is the root itself, so that an `id` or a `class` given to the component lands on it.
function one(nodes: VNode[] | undefined): VNode | VNode[] | undefined {
  return nodes?.length === 1 ? nodes[0] : nodes
}

/**
 * An API's best plans, called with `useDatacircleBest` and shown as `DatacircleBestPlansTable`. A failed call shows the API's
 * words. Slots: `loading`, and `error` with `{ error }`.
 */
export const DatacircleBestPlans = defineComponent({
  name: 'DatacircleBestPlans',
  props: {
    /** The API's slug, like "email-finder". */
    api: { type: String, required: true },
    /** How many plans to show, 1 to 50: 5 when left out. */
    limit: { type: Number, default: 5 },
    /** An answer you already have for the same API and limit: shown at once, no call made. */
    initialData: { type: Object as PropType<DatacircleBest>, default: undefined },
    /** The table's caption: "Best <API> plans" when left out, none when null. */
    caption: { type: String as PropType<string | null>, default: undefined },
  },
  setup(props, { slots }) {
    const { data, error } = useDatacircleBest(() => props.api, { limit: () => props.limit }, { initialData: props.initialData })
    return () => {
      if (data.value) return h(DatacircleBestPlansTable, { best: data.value, caption: props.caption })
      if (error.value) {
        return one(slots.error?.({ error: error.value })) ?? h('p', { class: 'datacircle-error', role: 'alert' }, error.value.message)
      }
      return one(slots.loading?.()) ?? h('p', { class: 'datacircle-loading', 'aria-busy': 'true' }, 'Loading…')
    }
  },
})
