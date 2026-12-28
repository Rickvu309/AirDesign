import type { DeckHost, PhotoSource } from "@airdesign/agent"
import { designImage, type SitePicture } from "@airdesign/catalog"
import { mediaTypeOf } from "@airdesign/doom"

import { designBytes } from "../design-set/design-set.js"
import { fetchBytes, type FetchWatch } from "../platform/image-fetch.js"
import type { PinnedNet } from "../platform/pinned-net.js"
import { imageAddress } from "../platform/web-address.js"
import { artPictures, clevelandHost } from "./art.js"
import { designPictures } from "./design.js"
import { libraryHost, libraryPhotos } from "./library.js"
import { iconHost, iconPictures } from "./icon.js"
import { metHosts } from "./met.js"
import { leadPicture, type PageFound, pagePictures } from "./page.js"
import {
  byTurns,
  type Found,
  namedBare,
  near,
  pictureNet,
  ranked,
  saysAll,
  saysAny,
  type Sources,
  together,
} from "./source.js"
import { spaceHost, spacePhotos } from "./space.js"
import { stockHost, stockPhotos } from "./stock.js"
import { textureHost, texturePictures } from "./texture.js"
import { commonsPictures, worldHosts } from "./world.js"

type AgentSearch = NonNullable<DeckHost["photos"]>
type PhotoAsk = Parameters<AgentSearch>[0]
type AgentFound = Awaited<ReturnType<AgentSearch>>
type May = FetchWatch["may"]
type Sheet = NonNullable<DeckHost["sheet"]>

type PictureFound =
  | { readonly ok: true; readonly from?: PhotoSource; readonly photos: readonly Found[] }
  | Extract<AgentFound, { readonly ok: false }>

export type PictureSearch = {
  readonly find: (ask: PhotoAsk, over?: AbortSignal) => Promise<PictureFound>
  readonly page: (ask: PhotoAsk & { readonly page: string }, may: May, over: AbortSignal) => Promise<PageFound>
  readonly preview: (address: string) => Promise<string | undefined>
  readonly lead: (page: string, over: AbortSignal) => Promise<SitePicture | undefined>
}

export const searchedHosts: readonly string[] = [
  stockHost,
  libraryHost,
  ...worldHosts,
  ...metHosts,
  clevelandHost,
  spaceHost,
  textureHost,
  iconHost,
]

const previewWait = 4_000
const previewCap = 1_500_000
const mostSearches = 4
const mostKept = 200
const mostRanked = 30
const patience = 1_500
const longerPatience = 3_000
const sourceWait = 5_500
const lastWord = 300
const day = 86_400_000
const sheetWait = 4_000
const callWait = 14_000
const lastSecond = 1_000
const sheetTile = { w: 4, h: 3 } as const

export function openSources(pexelsKey: string | undefined, now: () => number): Sources {
  const { given, ...commons } = commonsPictures()
  const free = [libraryPhotos(), given]
  return {
    stock: together(...(pexelsKey === undefined ? free : [stockPhotos(pexelsKey), ...free])),
    ...commons,
    icon: iconPictures(),
    art: artPictures(),
    space: spacePhotos(),
    texture: texturePictures(now),
    "3d": designPictures("3d"),
    illustration: designPictures("illustration"),
    shape: designPictures("shape"),
    pattern: designPictures("pattern"),
  }
}

async function previewOf(net: PinnedNet, address: string): Promise<string | undefined> {
  if (designImage(address) !== undefined) {
    const design = await designBytes(address, "sample", net)
    return design.ok ? Buffer.from(design.bytes).toString("base64") : undefined
  }
  const url = imageAddress(address)
  if (url === null) return undefined
  const got = await fetchBytes(url, net, { wait: previewWait, cap: previewCap })
  if (!got.ok || mediaTypeOf(got.bytes) === undefined) return undefined
  return Buffer.from(got.bytes).toString("base64")
}

async function within<Value>(promise: Promise<Value>, signal: AbortSignal, otherwise: Value): Promise<Value> {
  if (signal.aborted) return otherwise
  let stop = () => {}
  const late = new Promise<Value>((answered) => {
    stop = () => answered(otherwise)
    signal.addEventListener("abort", stop, { once: true })
  })
  return Promise.race([promise, late]).finally(() => signal.removeEventListener("abort", stop))
}

const noAnswer = { ok: false, refusal: "server" } as const

export function pictureSearch(sources: Sources, net: PinnedNet = pictureNet): PictureSearch {
  const kept = new Map<string, { readonly photos: readonly Found[]; readonly old: AbortSignal }>()
  const from = async (name: PhotoSource, ask: PhotoAsk, enough?: AbortSignal): Promise<PictureFound> => {
    const source = sources[name]
    if (source === undefined) return { ok: false, refusal: "setup" }
    const key = JSON.stringify([name, ask.query.toLowerCase(), ask.orientation, ask.style, ask.colors, ask.count])
    const before = kept.get(key)
    if (before?.old.aborted === false) return { ok: true, from: name, photos: before.photos }
    const late = AbortSignal.timeout(sourceWait)
    const found = await within(
      source(ask, enough === undefined ? late : AbortSignal.any([late, enough])),
      AbortSignal.timeout(sourceWait + lastWord),
      noAnswer,
    )
    if (!found.ok) return found
    const photos = found.photos.slice(0, mostRanked)
    if (photos.length > 0 && found.missing !== true) kept.set(key, { photos, old: AbortSignal.timeout(day) })
    const [oldest] = kept.keys()
    if (kept.size > mostKept && oldest !== undefined) kept.delete(oldest)
    return { ok: true, from: name, photos }
  }
  const anywhere = async (ask: PhotoAsk, over?: AbortSignal): Promise<PictureFound> => {
    const enough = new AbortController()
    const gone = new AbortController()
    const stop = () => {
      enough.abort()
      setTimeout(() => gone.abort(), lastWord).unref()
    }
    if (over?.aborted === true) stop()
    over?.addEventListener("abort", stop, { once: true, signal: enough.signal })
    const asked = async (name: PhotoSource) => {
      const found = await from(name, ask, enough.signal)
      const photos = found.ok ? found.photos : []
      const isFull = photos.filter((photo) => saysAll(photo, ask.query)).length >= ask.count
      if (isFull || near(photos, ask.query).length >= ask.count)
        setTimeout(stop, isFull ? patience : longerPatience).unref()
      return found
    }
    const [stock, world] = await Promise.all([
      within(asked("stock"), gone.signal, noAnswer),
      within(asked("world"), gone.signal, noAnswer),
    ])
    if (!stock.ok || (stock.photos.length === 0 && !world.ok)) return world
    if (!world.ok) return stock
    const said = world.photos.filter((photo) => photo.held === undefined && saysAny(photo, ask.query))
    const fitting = ranked(near(byTurns(stock.photos, world.photos), ask.query), ask.query, world.photos)
    const others = ranked(byTurns(stock.photos, said), ask.query, said)
    const photos = byTurns([...fitting, ...others, ...namedBare(world.photos, ask.query)])
    return { ok: true, photos: photos.length > 0 ? photos : world.photos }
  }
  return {
    find: async (ask, over) => {
      const found = await (ask.from === undefined ? anywhere(ask, over) : from(ask.from, ask))
      return found.ok ? { ...found, photos: found.photos.slice(0, ask.count) } : found
    },
    page: pagePictures,
    lead: (page, over) => within(leadPicture(page, over), over, undefined),
    preview: (address) => previewOf(net, address),
  }
}

type Shown = Found & { readonly shot?: string }

async function sheetOf(
  search: PictureSearch,
  photos: readonly Shown[],
  first: number,
  sheet: Sheet,
): Promise<string | undefined> {
  const shots = await Promise.all(photos.map(({ preview, shot }) => shot ?? search.preview(preview)))
  if (shots.every((shot) => shot === undefined)) return undefined
  return sheet(
    sheetTile,
    shots.map((shot, at) => ({ number: first + at, shot })),
  )
}

export function agentSearch(
  search: PictureSearch,
  sheet: Sheet | undefined,
  waits: { readonly call: number; readonly sheet: number } = { call: callWait, sheet: sheetWait },
  may?: May,
): AgentSearch {
  let used = 0
  let numbered = 0
  let over: AbortSignal | undefined
  let soonOver: AbortSignal | undefined
  return async (ask) => {
    used += 1
    over ??= AbortSignal.timeout(waits.call)
    soonOver ??= AbortSignal.timeout(Math.max(0, waits.call - lastSecond))
    if (used > mostSearches || over.aborted) return { ok: false, refusal: "many" }
    const { page } = ask
    const found = await within<PictureFound | PageFound>(
      page === undefined ? search.find(ask, soonOver) : search.page({ ...ask, page }, may, over),
      over,
      noAnswer,
    )
    if (!found.ok) return found
    const shown: readonly Shown[] = found.photos.slice(0, ask.count)
    const first = numbered + 1
    numbered += shown.length
    const soon = AbortSignal.any([over, AbortSignal.timeout(waits.sheet)])
    const seen =
      sheet === undefined || shown.length === 0
        ? undefined
        : await within(
            sheetOf(search, shown, first, sheet).catch(() => undefined),
            soon,
            undefined,
          )
    const photos = shown.map(({ preview: _preview, shot: _shot, held: _held, ...photo }, at) => ({
      number: first + at,
      ...photo,
    }))
    const from = "from" in found ? found.from : undefined
    return {
      ok: true,
      ...(from === undefined ? {} : { from }),
      photos,
      ...(seen === undefined ? {} : { sheet: seen }),
      ...("site" in found && found.site !== undefined ? { site: found.site } : {}),
    }
  }
}
