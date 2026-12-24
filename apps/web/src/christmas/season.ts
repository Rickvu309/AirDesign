import { christmasAt, christmasEnds, christmasPlace, type Christmas } from "@airdesign/catalog"
import { useSyncExternalStore } from "react"
import type { Point } from "@/motion/motion"

export type AiraBody = {
  readonly unit: number
  readonly head: Point & { readonly tilt: number; readonly radius: number }
  readonly neck: Point & { readonly lean: number }
  readonly feet: readonly [Point, Point]
}

export type SnowyGround = { readonly left: number; readonly right: number; readonly at: (x: number) => number }

export type Costume = {
  readonly step: (dt: number, body: AiraBody, ground?: SnowyGround) => void
  readonly draw: (pen: CanvasRenderingContext2D, body: AiraBody) => void
  readonly drawSnow: (pen: CanvasRenderingContext2D, ground: SnowyGround) => void
  readonly calm: () => boolean
}

export const sledgePicture = { width: 240, height: 104, presentX: 92 } as const

type SledgeScene = { readonly openPresent: () => void; readonly settle: () => void; readonly close: () => void }

export type OpenSledge = (canvas: HTMLCanvasElement, quiet: () => boolean) => SledgeScene | undefined

export type Dressing = {
  readonly makeCostume: () => Costume
  readonly openSledge: OpenSledge
}

type Season = { readonly christmas: Christmas; readonly dressing?: Dressing }

type Place = Pick<Storage, "getItem" | "setItem">

const mark = "data-christmas"
const longestTimer = 2 ** 31 - 1
const listeners = new Set<() => void>()
const everyday: Season = { christmas: "over" }
let season = everyday
let load: (() => Promise<Dressing>) | undefined
let place: Place | undefined
let timer: ReturnType<typeof setTimeout> | undefined

function put(next: Season): void {
  season = next
  document.documentElement.toggleAttribute(mark, next.dressing !== undefined)
  for (const each of listeners) each()
}

async function dress(): Promise<void> {
  const dressing = await load?.().catch(() => undefined)
  if (dressing !== undefined && season.christmas === "on") put({ christmas: "on", dressing })
}

export function startChristmas(
  from: () => Promise<Dressing>,
  { webdriver }: Pick<Navigator, "webdriver">,
  store: () => Place = () => localStorage,
  clock: () => number = Date.now,
): void {
  const now = clock()
  let kept: string | null = null
  try {
    place = store()
    kept = place.getItem(christmasPlace)
  } catch {
    place = undefined
  }
  load = from
  const christmas = christmasAt(now, kept, webdriver)
  put({ christmas })
  if (christmas === "over") return
  const watchTheClock = () => {
    clearTimeout(timer)
    const left = christmasEnds() - clock()
    if (left > 0) timer = setTimeout(watchTheClock, Math.min(left, longestTimer))
    else if (season.christmas !== "over") put({ christmas: "over" })
  }
  watchTheClock()
  document.addEventListener("visibilitychange", watchTheClock)
  window.addEventListener("storage", ({ key, newValue }) => {
    if (key === christmasPlace && (newValue === "on" || newValue === "off")) show(newValue)
  })
  if (christmas === "on") void dress()
}

function show(to: "on" | "off"): void {
  if (season.christmas === "over" || season.christmas === to) return
  put({ christmas: to })
  if (to === "on") void dress()
}

export function turnChristmas(to: "on" | "off"): void {
  try {
    place?.setItem(christmasPlace, to)
  } catch {
    place = undefined
  }
  show(to)
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const current = () => season

export const useChristmas = (): Season => useSyncExternalStore(subscribe, current, () => everyday)
