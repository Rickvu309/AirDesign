import type { DeckHost, PhotoSource } from "@airdesign/agent"

import { fetchBytes } from "../platform/image-fetch.js"
import { pinnedNet, type PinnedNet } from "../platform/pinned-net.js"
import { imageAddress } from "../platform/web-address.js"
import { bareWords } from "./bare.js"

type Asked = Parameters<NonNullable<DeckHost["photos"]>>[0]
export type PictureAsk = Omit<Asked, "from">
type Answered = Extract<Awaited<ReturnType<NonNullable<DeckHost["photos"]>>>, { readonly ok: true }>["photos"][number]

export type Found = Omit<Answered, "number"> & { readonly preview: string; readonly held?: "year" | "scan" | "bare" }
export type PicturesFound =
  | { readonly ok: true; readonly photos: readonly Found[]; readonly missing?: boolean }
  | { readonly ok: false; readonly refusal: "limit" | "server" }
export type PictureSource = (ask: PictureAsk, over?: AbortSignal) => Promise<PicturesFound>
export type Sources = Readonly<Partial<Record<PhotoSource, PictureSource>>>

const searchWait = 7_000
const answerCap = 1_500_000
export const longestName = 80
const leastSide = 1000
export const isLarge = ({ width, height }: { readonly width: number; readonly height: number }) =>
  Math.max(width, height) >= leastSide
export const lined = (...parts: readonly string[]) => parts.filter((part) => part !== "").join(", ")
const longestAlt = 200
export const mostBytes = 9_500_000

const searchAgent = "AirDesign/1 (+https://airdesign.app)"
export const pictureNet = pinnedNet("image/jpeg, image/png, image/webp", searchAgent)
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

const unspaced = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Khmer}\p{Script=Lao}]/u
const loosely = 0.3
const later = { year: 0.9, scan: 2, bare: 100 } as const
const behind = 0.5

const unaccented = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .normalize("NFC")

function missOf(said: readonly string[], word: string): number {
  const term = termsOf(word)[0] ?? word
  if (said.some((each) => each === word || each === term || each === `${term}s`)) return 0
  if (unspaced.test(word)) return said.some((each) => each.includes(word)) ? 0 : 1
  return said.some((each) => each.startsWith(term)) ? loosely : 1
}

function fitOf({ alt, page }: Found, query: string) {
  const said = wordsOf(unaccented(`${alt} ${fileOf(page)}`))
  const misses = wordsOf(unaccented(query)).map((word) => missOf(said, word))
  return {
    place: misses.reduce((sum, miss) => sum + miss, 0),
    missed: misses.filter((miss) => miss === 1).length,
    asked: misses.length,
  }
}

const leastName = 3
const lengthOf = (query: string) => wordsOf(query).length + (/\bof\b/i.test(query) ? 1 : 0)
const isWanted = (photo: Found, query: string) =>
  photo.held === "bare" &&
  (bareWords(query) !== undefined || (lengthOf(query) >= leastName && fitOf(photo, query).missed === 0))

export const bareLast = (photos: readonly Found[], query: string): readonly Found[] => {
  const waits = (photo: Found) => Number(photo.held === "bare" && !isWanted(photo, query))
  return photos.toSorted((left, right) => waits(left) - waits(right))
}

export function ranked(photos: readonly Found[], query: string, second: readonly Found[] = []): readonly Found[] {
  const waits = new Set(second)
  const before = new Set<string>()
  return photos
    .map((photo) => {
      const same = `${photo.credit} ${photo.alt}`.replace(/\(\d+\)|\s\d\d?$/g, "")
      const again = before.has(same) ? 1 : 0
      before.add(same)
      const { place, missed } = fitOf(photo, query)
      const old = photo.held === undefined || isWanted(photo, query) ? 0 : later[photo.held]
      return { photo, place: place + again + old + (missed > 0 && waits.has(photo) ? behind : 0) }
    })
    .toSorted((left, right) => left.place - right.place)
    .map(({ photo }) => photo)
}

export const near = (photos: readonly Found[], query: string): readonly Found[] =>
  photos.filter((photo) => {
    const { missed, asked } = fitOf(photo, query)
    if (photo.held === undefined || isWanted(photo, query)) return missed <= asked / 2
    return missed === 0 && photo.held === "year"
  })

export const saysAll = (photo: Found, query: string) => photo.held === undefined && fitOf(photo, query).missed === 0

export const namedBare = (photos: readonly Found[], query: string) =>
  photos.filter((photo) => {
    const { missed, asked } = fitOf(photo, query)
    return photo.held === "bare" && missed === 0 && asked > 1
  })

export const saysAny = (photo: Found, query: string) => {
  const { missed, asked } = fitOf(photo, query)
  return missed < asked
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
