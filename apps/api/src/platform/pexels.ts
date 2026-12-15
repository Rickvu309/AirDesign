import type { DeckHost } from "@airdesign/agent"

import { fetchBytes } from "./image-fetch.js"
import { pinnedNet, type PinnedNet } from "./pinned-net.js"
import { imageAddress } from "./web-address.js"

const searchWait = 8_000
const answerCap = 400_000
const longestSide = 2400
const longestName = 80
const photoHost = "images.pexels.com"
const pageHost = "www.pexels.com"

const pexelsNet = pinnedNet("application/json", "AirDesign-photo-search/1")

export type PhotoSearch = NonNullable<DeckHost["photos"]>
type PhotoAsk = Parameters<PhotoSearch>[0]
type PhotosFound = Awaited<ReturnType<PhotoSearch>>
type Photo = Extract<PhotosFound, { readonly ok: true }>["photos"][number]

type Pexels = { readonly key: string; readonly net: PinnedNet }

const field = (value: unknown, name: string): unknown =>
  typeof value === "object" && value !== null && name in value ? (value as Record<string, unknown>)[name] : undefined

const onHost = (raw: unknown, host: string): URL | undefined => {
  if (typeof raw !== "string" || !URL.canParse(raw)) return undefined
  const url = new URL(raw)
  return url.protocol === "https:" && url.hostname === host ? url : undefined
}

const side = (value: unknown) => (Number.isInteger(value) && (value as number) > 0 ? (value as number) : undefined)

const plain = (value: unknown, most: number) =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, most) : ""

function photoOf(raw: unknown): Photo | undefined {
  const original = onHost(field(field(raw, "src"), "original"), photoHost)
  const page = onHost(field(raw, "url"), pageHost)
  const width = side(field(raw, "width"))
  const height = side(field(raw, "height"))
  const name = plain(field(raw, "photographer"), longestName)
  if (original === undefined || page === undefined || width === undefined || height === undefined || name === "")
    return undefined
  const scale = Math.min(1, longestSide / Math.max(width, height))
  const shown = { width: Math.round(width * scale), height: Math.round(height * scale) }
  const image = new URL(`${original.origin}${original.pathname}`)
  image.searchParams.set("auto", "compress")
  image.searchParams.set("cs", "tinysrgb")
  if (scale < 1)
    image.searchParams.set(width >= height ? "w" : "h", String(width >= height ? shown.width : shown.height))
  return {
    image: image.href,
    ...shown,
    alt: plain(field(raw, "alt"), 200),
    credit: `Photo by ${name} on Pexels`,
    page: `${page.origin}${page.pathname}`,
  }
}

function photosOf(bytes: Uint8Array): PhotosFound {
  try {
    const listed = field(JSON.parse(new TextDecoder().decode(bytes)), "photos")
    if (!Array.isArray(listed)) return { ok: false, refusal: "server" }
    return { ok: true, photos: listed.flatMap((raw) => photoOf(raw) ?? []) }
  } catch {
    return { ok: false, refusal: "server" }
  }
}

async function searchPexels(pexels: Pexels, ask: PhotoAsk): Promise<PhotosFound> {
  const query = new URLSearchParams({ query: ask.query, per_page: String(ask.count) })
  if (ask.orientation !== undefined) query.set("orientation", ask.orientation)
  const address = imageAddress(`https://api.pexels.com/v1/search?${query}`)
  if (address === null) return { ok: false, refusal: "server" }
  const answer = await fetchBytes(address, pexels.net, {
    wait: searchWait,
    cap: answerCap,
    headers: { authorization: pexels.key, accept: "application/json" },
    statuses: new Set([200, 429]),
  })
  if (!answer.ok) return { ok: false, refusal: "server" }
  if (answer.status === 429) return { ok: false, refusal: "limit" }
  return photosOf(answer.bytes)
}

export function searchesOnce(search: PhotoSearch, most = 3): PhotoSearch {
  let used = 0
  return async (ask) => ((used += 1) > most ? { ok: false, refusal: "many" } : search(ask))
}

export const pexelsSearch =
  (key: string, net: PinnedNet = pexelsNet): PhotoSearch =>
  (ask) =>
    searchPexels({ key, net }, ask)
