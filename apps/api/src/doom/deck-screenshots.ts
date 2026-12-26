import {
  screenshotsWantedMilliseconds,
  type DeckId,
  type ShotMoment,
  type SlideScreenshots,
  type TabSelection,
} from "@airdesign/catalog"
import type { SlideShot } from "@airdesign/agent"
import type { NodeId } from "@airdesign/doom"

import { ServerPictures } from "../picture/server-pictures.js"

const screenshotsCap = 200_000_000
export const leaseGrace = 5_000
export const silentFor = 60_000

export type Shelf = string & { readonly shelf: unique symbol }

export const shelfOf = (deck: DeckId, account: string) => `${deck}\n${account}` as Shelf

export type ScreenshotKey = { readonly slide: NodeId; readonly key: string }

type Taken = ReadonlyMap<NodeId, SlideShot>

type Held = { readonly key: string; readonly data: string; readonly moments?: readonly ShotMoment[] }

const numberBytes = 56

type Shots = {
  readonly revision: number
  readonly keys: ReadonlyMap<NodeId, string>
  readonly held: Map<NodeId, Held>
  readonly fontFailures: ReadonlyMap<NodeId, SlideScreenshots["keys"][number]>
}

function heldBytes(shots: Shots): number {
  let total = 0
  for (const { data, moments = [] } of shots.held.values()) {
    total += data.length
    for (const { things, letters } of moments) total += (things.length * 4 + letters.length * 5) * numberBytes
  }
  return total
}

function missingOf(shots: Shots): readonly NodeId[] {
  return [...shots.keys].flatMap(([slide, key]) => (shots.held.get(slide)?.key === key ? [] : [slide]))
}

type OpenTab = { readonly deck: DeckId; readonly selection: TabSelection | undefined }

type HeldTab = { readonly tab: OpenTab; readonly place: number }

type AnsweredTabs = { readonly place: number; readonly count: number; readonly until: number }

const tabKey = (email: string, { deck, selection }: OpenTab) =>
  [email, deck, selection?.slide, ...(selection?.ids ?? [])].join("\n")

type Wanted = { readonly until: number; readonly requests: Set<ReadonlySet<NodeId>> }

export class DeckScreenshots {
  private readonly shelves = new Map<Shelf, Shots>()
  private readonly waiting = new Map<Shelf, Set<() => void>>()
  private readonly wanting = new Map<Shelf, Wanted>()
  private readonly painters = new Map<Shelf, Set<() => void>>()
  private readonly tabs = new Map<string, Set<HeldTab>>()
  private readonly answeredTabs = new Map<string, AnsweredTabs>()
  private places = 0
  private readonly renewed = new Map<Shelf, number>()
  private readonly silent = new Map<Shelf, number>()
  private bytes = 0
  private readonly cap: number
  private readonly now: () => number
  readonly pictures: ServerPictures
  readonly exports: ServerPictures

  constructor(cap = screenshotsCap, now: () => number = Date.now, pictures = new ServerPictures()) {
    this.pictures = pictures
    this.exports = new ServerPictures(undefined, undefined, pictures)
    this.cap = cap
    this.now = now
  }

  private want(shelf: Shelf, slides: readonly ScreenshotKey[]): () => void {
    const requests = this.wanting.get(shelf)?.requests ?? new Set<ReadonlySet<NodeId>>()
    const request = new Set(slides.map(({ slide }) => slide))
    requests.add(request)
    this.wanting.set(shelf, { until: this.now() + screenshotsWantedMilliseconds, requests })
    const woken = this.painters.get(shelf) ?? new Set()
    this.painters.delete(shelf)
    for (const each of woken) each()
    return () => requests.delete(request)
  }

  wanted(shelf: Shelf): boolean {
    const held = this.wanting.get(shelf)
    return held !== undefined && held.until > this.now()
  }

  wantedAmong(shelf: Shelf, slides: readonly NodeId[]): readonly NodeId[] {
    const held = this.wanting.get(shelf)
    if (held === undefined || held.until <= this.now()) return []
    const wanted = new Set([...held.requests].flatMap((request) => [...request]))
    return slides.filter((slide) => wanted.has(slide))
  }

  openTab(email: string): OpenTab | undefined {
    let last: HeldTab | undefined
    for (const each of this.tabs.get(email) ?? []) if (last === undefined || each.place > last.place) last = each
    return last?.tab
  }

  private placeOf(key: string): number {
    for (const [each, { until }] of this.answeredTabs) {
      if (until > this.now()) break
      this.answeredTabs.delete(each)
    }
    const answered = this.answeredTabs.get(key)
    if (answered === undefined) return (this.places += 1)
    if (answered.count === 1) this.answeredTabs.delete(key)
    else this.answeredTabs.set(key, { ...answered, count: answered.count - 1 })
    return answered.place
  }

  chooseTab(email: string, tab: OpenTab): void {
    this.tabAnswered(tabKey(email, tab), (this.places += 1))
  }

  private tabAnswered(key: string, place: number): void {
    const before = this.answeredTabs.get(key)
    this.answeredTabs.delete(key)
    this.answeredTabs.set(key, {
      place: Math.max(place, before?.place ?? 0),
      count: (before?.count ?? 0) + 1,
      until: this.now() + leaseGrace,
    })
  }

  watchTab(email: string, tab: OpenTab, signal: AbortSignal, gone: AbortSignal): void {
    if (signal.aborted) return
    const key = tabKey(email, tab)
    const held = { tab, place: this.placeOf(key) }
    const tabs = this.tabs.get(email) ?? new Set()
    tabs.add(held)
    this.tabs.set(email, tabs)
    signal.addEventListener(
      "abort",
      () => {
        tabs.delete(held)
        if (tabs.size === 0) this.tabs.delete(email)
        if (!gone.aborted) this.tabAnswered(key, held.place)
      },
      { once: true },
    )
  }

  leased(shelf: Shelf): boolean {
    if ((this.painters.get(shelf)?.size ?? 0) > 0) return true
    const renewed = this.renewed.get(shelf)
    if (renewed !== undefined && this.now() - renewed < leaseGrace) return true
    this.renewed.delete(shelf)
    return false
  }

  private quiet(shelf: Shelf): boolean {
    const until = this.silent.get(shelf)
    if (until !== undefined && until <= this.now()) this.silent.delete(shelf)
    return until !== undefined && until > this.now()
  }

  serverFree(): boolean {
    return this.pictures.painting() + this.exports.painting() === 0
  }

  lease(shelf: Shelf, signal: AbortSignal, gone: AbortSignal): Promise<boolean> {
    this.renewed.set(shelf, this.now())
    return new Promise((resolve) => {
      if (signal.aborted) {
        resolve(false)
        return
      }
      const held = this.painters.get(shelf) ?? new Set()
      const wake = () => {
        this.renewed.set(shelf, this.now())
        signal.removeEventListener("abort", stop)
        resolve(true)
      }
      const stop = () => {
        if (gone.aborted) this.renewed.delete(shelf)
        else this.renewed.set(shelf, this.now())
        const left = this.painters.get(shelf)
        left?.delete(wake)
        if (left?.size === 0) this.painters.delete(shelf)
        resolve(false)
      }
      held.add(wake)
      this.painters.set(shelf, held)
      signal.addEventListener("abort", stop, { once: true })
    })
  }

  async take(
    shelf: Shelf,
    slides: readonly ScreenshotKey[],
    wait: number,
    answered = wait,
    over: AbortSignal = new AbortController().signal,
  ): Promise<Taken | "no painter"> {
    if (!this.leased(shelf)) return "no painter"
    if (this.quiet(shelf)) {
      this.want(shelf, slides)()
      return "no painter"
    }
    const before = slides.map(({ slide, key }) => this.fontFailure(shelf, slide, key))
    const current = (): Taken =>
      new Map(
        slides.flatMap(({ slide, key }, at): (readonly [NodeId, SlideShot])[] => {
          const data = this.fresh(shelf, slide, key)
          if (data !== undefined) return [[slide, data]]
          const failure = this.fontFailure(shelf, slide, key)
          return failure !== undefined && failure !== before[at] ? [[slide, { failure: "fonts" }]] : []
        }),
      )
    let taken = current()
    if (taken.size === slides.length) return taken
    const heard = AbortSignal.any([over, AbortSignal.timeout(Math.max(wait, answered))])
    let until = AbortSignal.any([over, AbortSignal.timeout(wait)])
    const release = this.want(shelf, slides)
    try {
      while (taken.size < slides.length && !until.aborted) {
        await this.wait(shelf, until)
        if (!until.aborted) until = heard
        taken = current()
      }
      if (taken.size === 0 && !over.aborted) this.silent.set(shelf, this.now() + silentFor)
      return taken
    } finally {
      release()
    }
  }

  async landed(shelf: Shelf, { slide, key }: ScreenshotKey, over: AbortSignal): Promise<string | undefined> {
    for (;;) {
      const data = this.fresh(shelf, slide, key)
      if (data !== undefined || over.aborted) return data
      await this.wait(shelf, over)
    }
  }

  keep(shelf: Shelf, revision: number, screenshots: SlideScreenshots): readonly NodeId[] {
    this.renewed.set(shelf, this.now())
    this.silent.delete(shelf)
    const was = this.shelves.get(shelf)
    if (was !== undefined && was.revision > revision) return missingOf(was)
    const keys = new Map(screenshots.keys.map(({ slide, key }) => [slide, key]))
    const held = new Map<NodeId, Held>()
    for (const [slide, each] of was?.held ?? []) if (keys.get(slide) === each.key) held.set(slide, each)
    for (const { slide, type: _type, ...image } of screenshots.images) held.set(slide, image)
    const fontFailures = new Map(
      [...(was?.fontFailures ?? [])].filter(([slide, failure]) => keys.get(slide) === failure.key && !held.has(slide)),
    )
    for (const failure of screenshots.fontFailures ?? [])
      if (!held.has(failure.slide)) fontFailures.set(failure.slide, failure)
    const next: Shots = { revision, keys, held, fontFailures }
    if (was !== undefined) this.bytes -= heldBytes(was)
    this.shelves.delete(shelf)
    this.shelves.set(shelf, next)
    this.bytes += heldBytes(next)
    this.evict(shelf)
    this.wake(shelf)
    return missingOf(next)
  }

  moments(shelf: Shelf, { slide, key }: ScreenshotKey): readonly ShotMoment[] {
    const held = this.shelves.get(shelf)?.held.get(slide)
    return held?.key === key ? (held.moments ?? []) : []
  }

  fresh(shelf: Shelf, slide: NodeId, key: string): string | undefined {
    const shots = this.shelves.get(shelf)
    const held = shots?.held.get(slide)
    if (shots === undefined || held === undefined || held.key !== key) return undefined
    this.shelves.delete(shelf)
    this.shelves.set(shelf, shots)
    return held.data
  }

  fontFailure(shelf: Shelf, slide: NodeId, key: string): SlideScreenshots["keys"][number] | undefined {
    const failure = this.shelves.get(shelf)?.fontFailures.get(slide)
    return failure?.key === key ? failure : undefined
  }

  revision(shelf: Shelf): number | undefined {
    return this.shelves.get(shelf)?.revision
  }

  missing(shelf: Shelf): readonly NodeId[] {
    const shots = this.shelves.get(shelf)
    return shots === undefined ? [] : missingOf(shots)
  }

  wait(shelf: Shelf, signal: AbortSignal): Promise<void> {
    return new Promise((resolve) => {
      if (signal.aborted) {
        resolve()
        return
      }
      const wake = () => {
        signal.removeEventListener("abort", stop)
        resolve()
      }
      const stop = () => {
        this.waiting.get(shelf)?.delete(wake)
        resolve()
      }
      const held = this.waiting.get(shelf) ?? new Set()
      held.add(wake)
      this.waiting.set(shelf, held)
      signal.addEventListener("abort", stop, { once: true })
    })
  }

  private wake(shelf: Shelf): void {
    const woken = this.waiting.get(shelf) ?? new Set()
    this.waiting.delete(shelf)
    for (const each of woken) each()
  }

  private evict(kept: Shelf): void {
    for (const [shelf, shots] of this.shelves) {
      if (this.bytes <= this.cap) return
      if (shelf === kept) continue
      this.bytes -= heldBytes(shots)
      this.shelves.delete(shelf)
    }
  }
}
