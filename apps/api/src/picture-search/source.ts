import type { DeckHost, PhotoSource } from "@airdesign/agent"

import { fetchBytes } from "../platform/image-fetch.js"
import { pinnedNet, type PinnedNet } from "../platform/pinned-net.js"
import { imageAddress } from "../platform/web-address.js"

type Asked = Parameters<NonNullable<DeckHost["photos"]>>[0]
export type PictureAsk = Omit<Asked, "from">
type Answered = Extract<Awaited<ReturnType<NonNullable<DeckHost["photos"]>>>, { readonly ok: true }>["photos"][number]

export type Found = Omit<Answered, "number"> & { readonly preview: string; readonly dated?: boolean }
export type PicturesFound =
  | { readonly ok: true; readonly photos: readonly Found[]; readonly missing?: boolean }
  | { readonly ok: false; readonly refusal: "limit" | "server" }
export type PictureSource = (ask: PictureAsk, over?: AbortSignal) => Promise<PicturesFound>
export type Sources = Readonly<Partial<Record<PhotoSource, PictureSource>>>

const searchWait = 7_000
const answerCap = 1_500_000
export const longestName = 80
const longestAlt = 200
export const mostBytes = 9_500_000

export const searchAgent = "AirDesign/1 (+https://airdesign.app)"
export const searchNet = pinnedNet("application/json", searchAgent)

export const field = (value: unknown, name: string): unknown =>
  typeof value === "object" && value !== null && name in value ? (value as Record<string, unknown>)[name] : undefined

export const listOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : [])

export const side = (value: unknown) => {
  const read = typeof value === "string" ? Number(value) : value
  return Number.isInteger(read) && (read as number) > 0 ? (read as number) : undefined
}

export const plain = (value: unknown, most: number) =>
  typeof value === "string" ? [...value.replace(/\s+/g, " ").trim()].slice(0, most).join("") : ""

const joining = new Set(["a", "an", "and", "at", "by", "for", "from", "in", "of", "on", "or", "the", "to", "with"])

export const wordsOf = (text: string): readonly string[] =>
  (
    text
      .normalize("NFC")
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
  ).filter((word) => !joining.has(word))

export function byTurns(...lists: readonly (readonly Found[])[]): readonly Found[] {
  const longest = Math.max(0, ...lists.map((list) => list.length))
  const turns = Array.from({ length: longest }, (_, at) => lists.flatMap((list) => list[at] ?? [])).flat()
  const seen = new Set<string>()
  return turns.filter(({ page }) => !seen.has(page) && seen.add(page))
}

export const termsOf = (text: string) => wordsOf(text).map((word) => (word.length > 3 ? word.replace(/s$/, "") : word))

function fileOf(page: string): string {
  const name = page.slice(page.lastIndexOf("/", page.length - 2))
  try {
    return decodeURIComponent(name)
  } catch {
    return name
  }
}

const missedBy = ({ alt, page }: Found, terms: readonly string[]) => {
  const said = wordsOf(`${alt} ${fileOf(page)}`)
  return terms.filter((term) => !said.some((each) => each.startsWith(term))).length
}

export function ranked(photos: readonly Found[], query: string): readonly Found[] {
  const terms = termsOf(query)
  const before = new Set<string>()
  return photos
    .map((photo) => {
      const same = `${photo.credit} ${photo.alt}`.replace(/\d+/g, "")
      const again = before.has(same) ? 1 : 0
      before.add(same)
      return { photo, place: missedBy(photo, terms) + again + (photo.dated === true ? 2 : 0) }
    })
    .toSorted((left, right) => left.place - right.place)
    .map(({ photo }) => photo)
}

export function near(photos: readonly Found[], query: string): readonly Found[] {
  const terms = termsOf(query)
  return photos.filter((photo) => photo.dated !== true && missedBy(photo, terms) <= terms.length / 2)
}

export const nameOf = (value: unknown) => plain(value, longestName)
export const altOf = (value: unknown) => plain(value, longestAlt)

export function onHost(raw: unknown, host: string): URL | undefined {
  if (typeof raw !== "string" || !URL.canParse(raw)) return undefined
  const url = new URL(raw)
  return url.protocol === "https:" && url.hostname === host ? url : undefined
}

export const unreleased = "but the people and brands in it have not agreed to an ad"
const nearSquare = 1.2

export function shaped({ width, height }: { readonly width: number; readonly height: number }, ask: PictureAsk) {
  if (ask.orientation === undefined) return true
  if (ask.orientation === "square") return Math.max(width / height, height / width) <= nearSquare
  return ask.orientation === "landscape" ? width > height : height > width
}

const stoppedBy = (net: PinnedNet, over: AbortSignal): PinnedNet => ({
  resolve: (host, signal) => net.resolve(host, AbortSignal.any([signal, over])),
  get: (url, at, signal, headers) => net.get(url, at, AbortSignal.any([signal, over]), headers),
})

export async function askJson(
  net: PinnedNet,
  address: string,
  over: AbortSignal | undefined,
  headers: Readonly<Record<string, string>> = {},
): Promise<
  { readonly ok: true; readonly json: unknown } | { readonly ok: false; readonly refusal: "limit" | "server" }
> {
  const url = imageAddress(address)
  if (url === null || over?.aborted === true) return { ok: false, refusal: "server" }
  const answer = await fetchBytes(url, over === undefined ? net : stoppedBy(net, over), {
    wait: searchWait,
    cap: answerCap,
    headers: { accept: "application/json", ...headers },
    statuses: new Set([200, 429]),
  })
  if (!answer.ok) return { ok: false, refusal: "server" }
  if (answer.status === 429) return { ok: false, refusal: "limit" }
  try {
    return { ok: true, json: JSON.parse(new TextDecoder().decode(answer.bytes)) }
  } catch {
    return { ok: false, refusal: "server" }
  }
}

export const together =
  (...sources: readonly PictureSource[]): PictureSource =>
  async (ask, over) => {
    const found = await Promise.all(sources.map((source) => source(ask, over)))
    const [first] = found
    if (first !== undefined && found.every((each) => !each.ok)) return first
    return {
      ok: true,
      photos: byTurns(...found.map((each) => (each.ok ? each.photos : []))),
      missing: found.some((each) => !each.ok || each.missing === true),
    }
  }
