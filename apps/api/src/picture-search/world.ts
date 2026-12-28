import { setTimeout as paused } from "node:timers/promises"

import type { PinnedNet } from "../platform/pinned-net.js"
import { type Bare, bareKinds, bareWords } from "./bare.js"
import {
  altOf,
  askJson,
  bareLast,
  field,
  type Found,
  listOf,
  longestName,
  nameOf,
  near,
  onHost,
  plain,
  type PictureAsk,
  type PicturesFound,
  type PictureSource,
  searchNet,
  ranked,
  shaped,
  side,
  unreleased,
  wordsOf,
} from "./source.js"

export const worldHosts = ["upload.wikimedia.org", "thumb.wikimedia.org"] as const
const pageHost = "commons.wikimedia.org"
const shownWidth = 1920
const previewWidth = 500
const leastWidth = 1200
const asked = 40
const atOnce = 3
const mostWaiting = 18
const tooMany = { ok: false, refusal: "limit" } as const
const longestCredit = 240
const longestMarkup = 4_000
const rest = 60_000
const shortRest = 10_000
const tries = { busy: 6, broken: 3 } as const
const pause = 500

const openLicences =
  "haswbstatement:P275=Q6938433|P275=Q20007257|P275=Q14947546|P275=Q18810333|P275=Q19125117|P6216=Q19652"
const readable = /^(?:CC0|Public domain|CC BY \d\.\d(?: [a-z]{2})?)$/i
const cleared = /^(?:personality|trademarked|trademark)$/i
const photographs = ["filetype:bitmap", `filew:>${String(leastWidth)}`]
const drawings = ["filetype:drawing"]
const givenAway = [
  ...photographs,
  'incategory:"Images from Unsplash|Images from Pixabay"',
  '-incategory:"Images from Unsplash (review needed)"',
]
const colourless = /black[ -]and[ -]white/i
const scanned = /\bscans?\b|documents|manuscript|engraving|lithograph|\bHAER\b/i
const oldYear = /\b1[89]\d\ds?\b/
const firstModern = 2005
const wantsOld = /\b(?:1\d{3}|200[0-4])\b|histor|vintage|retro|archive|\b(?:old|war)\b/i
const nameless = /^(?:$|(?:unknown|anonymous|unnamed|author unknown)\b)/i

const hides = /\sstyle=["'][^"']*display:\s*none/i
const empty = /^(?:br|hr|img|input|wbr|\/.*|!)$/
const hidesText = (name: string, tag: string) => hides.test(tag) && !empty.test(name) && !tag.endsWith("/")
const entities: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " " }

function textOf(html: string): string {
  const [start = "", ...pieces] = html.split("<")
  const kept = [start]
  let hidden = ""
  let depth = 0
  for (const piece of pieces) {
    const name = /^\/?[a-z][a-z0-9]*|^!/i.exec(piece)?.[0].toLowerCase()
    const end = piece.startsWith("!--") ? piece.lastIndexOf(">") : piece.indexOf(">")
    const inside = piece.slice(0, Math.max(end, 0))
    if (depth > 0) {
      if (name === hidden && !inside.endsWith("/")) depth += 1
      if (name === `/${hidden}`) depth -= 1
      if (depth > 0 || name !== `/${hidden}`) continue
    }
    if (name === undefined) kept.push("<", piece)
    else if (name === "style" || name === "script" || hidesText(name, inside)) {
      hidden = name
      depth = 1
    } else if (end >= 0) kept.push(" ", piece.slice(end + 1))
  }
  return kept.join("")
}

export const unmarked = (html: unknown) =>
  typeof html !== "string"
    ? ""
    : textOf(
        textOf(html.slice(0, longestMarkup))
          .replace(/&#(\d{1,6});/g, (_, code: string) => String.fromCodePoint(Math.min(Number(code), 0x10ffff)))
          .replace(/&#x([0-9a-f]{1,5});/gi, (_, code: string) => String.fromCodePoint(Number.parseInt(code, 16)))
          .replace(/&([a-z]+);/g, (whole, name: string) => entities[name] ?? whole),
      )

const searchable = (query: string) => query.replace(/[^\p{L}\p{M}\p{N}'’]+/gu, " ").trim()

const titled = (title: unknown) =>
  typeof title === "string" ? title.replace(/^File:/, "").replace(/\.[a-z]{3,4}$/i, "") : ""

function previewOf(image: URL): string {
  const smaller = image.pathname.replace(/\/([\w-]*?)1920px-/, `/$1${String(previewWidth)}px-`)
  if (smaller !== image.pathname) return `${image.origin}${smaller}`
  const original = /^\/wikipedia\/commons\/(\w\/\w\w\/([^/]+\.(?:jpe?g|png)))$/i.exec(image.pathname)
  if (original === null) return `${image.origin}${image.pathname}`
  return `https://${worldHosts[0]}/wikipedia/commons/thumb/${original[1]!}/${String(previewWidth)}px-${original[2]!}`
}

function creditOf(about: (name: string) => unknown, title: string, licence: string): string | undefined {
  const free = !/^CC BY/i.test(licence)
  const wanted = plain(unmarked(about("Attribution")), longestCredit + 1)
  const maker = plain(unmarked(about("Artist")), longestName + 1)
  const named = !nameless.test(maker) && [...maker].length <= longestName
  if (free) return `${named ? `By ${maker}, via` : "From"} Wikimedia Commons`
  const deed = onHost(String(about("LicenseUrl") ?? "").replace(/^http:/, "https:"), "creativecommons.org")
  if (deed === undefined || [...wanted].length > longestCredit || (wanted === "" && !named)) return undefined
  const by = wanted === "" ? `“${title}” by ${maker}` : wanted
  const address = `(${deed.hostname}${deed.pathname.replace(/\/(?:deed\.\w+)?$/, "")})`
  const licensed = /\bCC[ -]BY\b/i.test(by) ? `${by} ${address}` : `${by}, ${licence} ${address}`
  return /wikimedia/i.test(by) ? licensed : `${licensed}, via Wikimedia Commons`
}

function photoOf(page: unknown): Found | undefined {
  const [info] = listOf(field(page, "imageinfo"))
  const about = (name: string) => field(field(field(info, "extmetadata"), name), "value")
  const licence = nameOf(unmarked(about("LicenseShortName")))
  const shown = field(info, "thumburl") ?? field(info, "url")
  const image = onHost(shown, worldHosts[0]) ?? onHost(shown, worldHosts[1])
  const source = onHost(field(info, "descriptionurl"), pageHost)
  const width = side(field(info, "thumbwidth")) ?? side(field(info, "width"))
  const height = side(field(info, "thumbheight")) ?? side(field(info, "height"))
  if (image === undefined || source === undefined || width === undefined || height === undefined) return undefined
  if (!readable.test(licence)) return undefined
  const limits = plain(about("Restrictions"), longestCredit)
    .split("|")
    .filter((limit) => limit !== "")
  if (!limits.every((limit) => cleared.test(limit))) return undefined
  const title = altOf(titled(field(page, "title")))
  const credit = creditOf(about, title, licence)
  if (credit === undefined) return undefined
  return {
    image: `${image.origin}${image.pathname}`,
    preview: previewOf(image),
    width,
    height,
    alt: altOf(unmarked(about("ImageDescription"))) || title,
    credit,
    licence: limits.length === 0 ? licence : `${licence}, but not for an ad: it shows a person or a mark with rights`,
    page: source.href,
  }
}

function pagesOf(json: unknown): readonly unknown[] | undefined {
  if (field(json, "error") !== undefined) return undefined
  const place = (page: unknown) => Number(field(page, "index"))
  return [...listOf(field(field(json, "query"), "pages"))].sort((left, right) => place(left) - place(right))
}

type Paged =
  | { readonly ok: true; readonly pages: readonly unknown[] }
  | (Extract<PicturesFound, { readonly ok: false }> & { readonly rest: number })

async function commons(
  net: PinnedNet,
  words: string,
  rules: readonly string[],
  wait: number,
  over: AbortSignal | undefined,
): Promise<Paged> {
  const query = new URLSearchParams({
    action: "query",
    format: "json",
    formatversion: "2",
    generator: "search",
    gsrnamespace: "6",
    gsrlimit: String(asked),
    gsrsearch: [...rules, openLicences, words].join(" "),
    prop: "imageinfo",
    iiprop: "url|size|extmetadata",
    iiurlwidth: String(shownWidth),
    iiextmetadatafilter:
      "LicenseShortName|LicenseUrl|Artist|Attribution|ImageDescription|Restrictions|DateTimeOriginal|Categories",
    iiextmetadatalanguage: "en",
  })
  let isBusy = false
  for (let tried = 1; tried <= (isBusy ? tries.busy : tries.broken); tried += 1) {
    if (tried > 1) await paused(wait, undefined, over === undefined ? {} : { signal: over }).catch(() => undefined)
    const answer = await askJson(net, `https://${pageHost}/w/api.php?${query}`, over)
    if (!answer.ok) return { ...answer, rest: answer.refusal === "limit" ? rest : 0 }
    const pages = pagesOf(answer.json)
    if (pages !== undefined) return { ok: true, pages }
    isBusy = /busy/.test(String(field(field(answer.json, "error"), "code")))
  }
  return isBusy ? { ...tooMany, rest: shortRest } : { ok: false, refusal: "server", rest: 0 }
}

function datedOf(page: unknown): Found["held"] {
  const [info] = listOf(field(page, "imageinfo"))
  const about = (name: string) => plain(field(field(field(info, "extmetadata"), name), "value"), longestMarkup)
  const kinds = `${titled(field(page, "title"))} ${about("Categories")}`
  const year = /\b\d{4}\b/.exec(about("DateTimeOriginal"))?.[0]
  const isModern = year !== undefined && Number(year) >= firstModern
  if (scanned.test(kinds) || (!isModern && colourless.test(kinds))) return "scan"
  return !isModern && (year !== undefined || oldYear.test(kinds)) ? "year" : undefined
}

const workOfArt = /^(?:PD-Art\b|Artworks (?:with|without|digital)\b)/
const workOfLight =
  /\b(?:department of photographs|photographs by|photography|photographers?|\d{4}s? photographs|nude photographs?)\b/i

function bareOf(page: unknown): Bare | undefined {
  const [info] = listOf(field(page, "imageinfo"))
  const about = (name: string) => field(field(field(info, "extmetadata"), name), "value")
  const kinds = plain(about("Categories"), longestMarkup).split("|")
  const title = String(field(page, "title") ?? "")
  const words = `${titled(title)}. ${unmarked(about("ImageDescription"))}`
  const found = bareKinds(kinds, `${title} ${words}`) ?? bareWords(words, `${kinds.join(" ")} ${title}`)
  const isArt = kinds.some((kind) => workOfArt.test(kind)) && !kinds.some((kind) => workOfLight.test(kind))
  return found === "people" && isArt ? "art" : found
}

const photosOf = (pages: readonly unknown[], ask: PictureAsk) =>
  pages
    .flatMap((page) => {
      const photo = photoOf(page)
      const bare = bareOf(page)
      if (photo === undefined || bare === "people" || bare === "sexual") return []
      if (bare === "art") return { ...photo, held: "bare" as const }
      const held = [wantsOld, scanned, colourless].some((wanted) => wanted.test(ask.query)) ? undefined : datedOf(page)
      return held === undefined ? photo : { ...photo, held }
    })
    .filter((photo) => shaped(photo, ask))

const released = (photo: Found) =>
  photo.licence.includes(", but") ? photo : { ...photo, licence: `${photo.licence}, ${unreleased}` }

export function commonsPictures(
  net: PinnedNet = searchNet,
  wait = pause,
): { readonly world: PictureSource; readonly drawing: PictureSource; readonly given: PictureSource } {
  let asking = 0
  const waiting: (() => void)[] = []
  let resting: AbortSignal | undefined
  const isResting = () => resting?.aborted === false
  const turn = (over: AbortSignal | undefined) =>
    new Promise<boolean>((answered) => {
      const next = () => {
        over?.removeEventListener("abort", leave)
        answered(true)
      }
      const leave = () => {
        waiting.splice(waiting.indexOf(next), 1)
        answered(false)
      }
      waiting.push(next)
      over?.addEventListener("abort", leave, { once: true })
    })
  const search = async (
    ask: PictureAsk,
    over: AbortSignal | undefined,
    rules: readonly string[],
    written: (query: string) => string,
  ): Promise<PicturesFound> => {
    const words = written(ask.query)
    if (words === "") return { ok: true, photos: [] }
    const answer = await commons(net, words, rules, wait, over)
    if (answer.ok) return { ok: true, photos: photosOf(answer.pages, ask) }
    if (answer.rest > 0 && !isResting()) resting = AbortSignal.timeout(answer.rest)
    return { ok: false, refusal: answer.refusal }
  }
  const source =
    (rules: readonly string[], written = searchable): PictureSource =>
    async (ask, over) => {
      if (waiting.length >= mostWaiting || over?.aborted === true || isResting()) return tooMany
      if (asking < atOnce) asking += 1
      else if (!(await turn(over))) return tooMany
      try {
        return isResting() ? tooMany : await search(ask, over, rules, written)
      } finally {
        const next = waiting.shift()
        if (next === undefined) asking -= 1
        else next()
      }
    }
  const anyWord = source(givenAway, (query) => {
    const words = wordsOf(query)
    return words.length === 0 ? "" : `(${words.join(" OR ")})`
  })
  const real = source(photographs)
  const drawn = source(drawings)
  return {
    given: async (ask, over) => {
      const found = await anyWord(ask, over)
      if (!found.ok) return found
      const photos = near(found.photos, ask.query).filter(({ image }) => /\.jpe?g$/i.test(image))
      return { ok: true, photos: ranked(photos.map(released), ask.query) }
    },
    world: async (ask, over) => {
      const found = await real(ask, over)
      return found.ok ? { ...found, photos: ranked(found.photos, ask.query) } : found
    },
    drawing: async (ask, over) => {
      const found = await drawn(ask, over)
      return found.ok ? { ...found, photos: bareLast(found.photos, ask.query) } : found
    },
  }
}
