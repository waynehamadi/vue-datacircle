// The calls the composables share: one call an address, however many components ask for it, its answer kept for the page's life.
// A call no component waits for any more is cancelled.
import { shallowReactive, toRaw } from 'vue'
import type { DatacircleClient } from './client.js'

/** What the composables read of one address. */
export interface DatacircleEntry<T = unknown> {
  /** The API's answer, once it came. Kept while the address is called again. */
  data?: T
  /** The last call's error: a DatacircleError for the API's refusals. */
  error?: Error
  /** Whether a call is under way. */
  isLoading: boolean
}

export class DatacircleCache {
  readonly client: DatacircleClient
  // Reactive by address: a component that reads an address's entry renders again when it changes. Each entry is replaced whole,
  // and an answer is never made reactive itself.
  private readonly entries = shallowReactive(new Map<string, DatacircleEntry>())
  private readonly waiting = new Map<string, number>()
  private readonly calls = new Map<string, { controller: AbortController, done: Promise<void> }>()

  constructor(client: DatacircleClient) {
    this.client = client
  }

  /** The entry of an address, read reactively. */
  get<T>(url: string): DatacircleEntry<T> | undefined {
    return this.entries.get(url) as DatacircleEntry<T> | undefined
  }

  /** An answer given before any call (a composable's `initialData`): kept, and no call made for it, when the address has none yet. */
  seed<T>(url: string, entry: DatacircleEntry<T>): void {
    if (!toRaw(this.entries).has(url)) this.entries.set(url, entry)
  }

  /** Waits for an address, and calls it when it has no answer yet or its last call failed. The function returned stops waiting. */
  hold(url: string): () => void {
    this.waiting.set(url, (this.waiting.get(url) ?? 0) + 1)
    const entry = toRaw(this.entries).get(url)
    if (!this.calls.has(url) && (!entry || (entry.error && entry.data === undefined))) void this.load(url)
    let held = true
    return () => {
      if (!held) return
      held = false
      this.waiting.set(url, (this.waiting.get(url) ?? 1) - 1)
      // Checked a moment after: a component that takes another's place asks for the same address at once, and the call goes on.
      setTimeout(() => {
        if ((this.waiting.get(url) ?? 0) > 0) return
        this.waiting.delete(url)
        this.calls.get(url)?.controller.abort()
      }, 0)
    }
  }

  /** Calls an address, or joins its call under way. Never throws: an error is in the entry. */
  load(url: string): Promise<void> {
    const running = this.calls.get(url)
    if (running) return running.done
    const controller = new AbortController()
    const before = toRaw(this.entries).get(url)
    this.entries.set(url, { data: before?.data, error: undefined, isLoading: true })
    const done = this.client.get(url, { signal: controller.signal }).then(
      (data) => {
        this.entries.set(url, { data, error: undefined, isLoading: false })
      },
      (error: unknown) => {
        if (controller.signal.aborted) {
          // Cancelled: nobody waits for it; the next one to ask calls it again.
          if (before) this.entries.set(url, before)
          else this.entries.delete(url)
          return
        }
        this.entries.set(url, { data: before?.data, error: error instanceof Error ? error : new Error(String(error)), isLoading: false })
      },
    ).finally(() => this.calls.delete(url))
    this.calls.set(url, { controller, done })
    return done
  }
}
