import type { DeckHost, PhotoSource } from "@airdesign/agent"
import { mediaTypeOf } from "@airdesign/doom"

import { fetchBytes } from "../platform/image-fetch.js"
import { type PinnedNet, pinnedNet } from "../platform/pinned-net.js"
import { imageAddress } from "../platform/web-address.js"
import { artPictures, chicagoHost, clevelandHost } from "./art.js"
import { iconHost, iconPictures } from "./icon.js"
import { type Found, searchAgent, type Sources } from "./source.js"
import { spaceHost, spacePhotos } from "./space.js"
import { stockHost, stockPhotos } from "./stock.js"
import { textureHost, texturePictures } from "./texture.js"
import { commonsPictures, worldHosts } from "./world.js"

type AgentSearch = NonNullable<DeckHost["photos"]>
type PhotoAsk = Parameters<AgentSearch>[0]
type AgentFound = Awaited<ReturnType<AgentSearch>>
type Sheet = NonNullable<DeckHost["sheet"]>

type PictureFound =
  | { readonly ok: true; readonly from: PhotoSource; readonly photos: readonly Found[] }
  | Extract<AgentFound, { readonly ok: false }>

export type PictureSearch = {
  readonly find: (ask: PhotoAsk) => Promise<PictureFound>
  readonly preview: (address: string) => Promise<string | undefined>
}

export const searchedHosts: readonly string[] = [
  stockHost,
  ...worldHosts,
  chicagoHost,
  clevelandHost,
  spaceHost,
  textureHost,
  iconHost,
]

const previewWait = 4_000
const previewCap = 1_500_000
const previewNet = pinnedNet("image/jpeg, image/png, image/webp", searchAgent)
const mostSearches = 4
const mostKept = 200
const sourceWait = 5_500
const lastWord = 300
const day = 86_400_000
const sheetWait = 4_000
const callWait = 14_000
const sheetTile = { w: 4, h: 3 } as const

export function openSources(pexelsKey: string | undefined, now: () => number): Sources {
  return {
    ...(pexelsKey === undefined ? {} : { stock: stockPhotos(pexelsKey) }),
    ...commonsPictures(),
    icon: iconPictures(),
    art: artPictures(),
    space: spacePhotos(),
    texture: texturePictures(now),
  }
}

async function previewOf(net: PinnedNet, address: string): Promise<string | undefined> {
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

export function pictureSearch(sources: Sources, net: PinnedNet = previewNet): PictureSearch {
  const kept = new Map<string, { readonly photos: readonly Found[]; readonly old: AbortSignal }>()
  const from = async (name: PhotoSource, ask: PhotoAsk): Promise<PictureFound> => {
    const source = sources[name]
    if (source === undefined) return { ok: false, refusal: "setup" }
    const key = JSON.stringify([name, ask.query.toLowerCase(), ask.orientation, ask.style, ask.count])
    const before = kept.get(key)
    if (before?.old.aborted === false) return { ok: true, from: name, photos: before.photos }
    const found = await within(
      source(ask, AbortSignal.timeout(sourceWait)),
      AbortSignal.timeout(sourceWait + lastWord),
      noAnswer,
    )
    if (!found.ok) return found
    const photos = found.photos.slice(0, ask.count)
    if (photos.length > 0) kept.set(key, { photos, old: AbortSignal.timeout(day) })
    const [oldest] = kept.keys()
    if (kept.size > mostKept && oldest !== undefined) kept.delete(oldest)
    return { ok: true, from: name, photos }
  }
  return {
    find: async (ask) => {
      if (ask.from !== undefined) return from(ask.from, ask)
      const stock = await from("stock", ask)
      return stock.ok && stock.photos.length > 0 ? stock : from("world", ask)
    },
    preview: (address) => previewOf(net, address),
  }
}

async function sheetOf(
  search: PictureSearch,
  photos: readonly Found[],
  first: number,
  sheet: Sheet,
): Promise<string | undefined> {
  const shots = await Promise.all(photos.map(({ preview }) => search.preview(preview)))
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
): AgentSearch {
  let used = 0
  let numbered = 0
  let over: AbortSignal | undefined
  return async (ask) => {
    used += 1
    over ??= AbortSignal.timeout(waits.call)
    if (used > mostSearches || over.aborted) return { ok: false, refusal: "many" }
    const found = await within(search.find(ask), over, noAnswer)
    if (!found.ok) return found
    const first = numbered + 1
    numbered += found.photos.length
    const soon = AbortSignal.any([over, AbortSignal.timeout(waits.sheet)])
    const seen =
      sheet === undefined || found.photos.length === 0
        ? undefined
        : await within(
            sheetOf(search, found.photos, first, sheet).catch(() => undefined),
            soon,
            undefined,
          )
    const photos = found.photos.map(({ preview: _preview, ...photo }, at) => ({ number: first + at, ...photo }))
    return { ok: true, from: found.from, photos, ...(seen === undefined ? {} : { sheet: seen }) }
  }
}
