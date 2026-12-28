import type { DeckHost, SiteLook } from "@airdesign/agent"
import type { SitePicture } from "@airdesign/catalog"
import { limits, mediaSize, mediaTypeOf } from "@airdesign/doom"

import { fetchBytes, type FetchWatch } from "../platform/image-fetch.js"
import { type PinnedNet, pinnedNet } from "../platform/pinned-net.js"
import { imageAddress } from "../platform/web-address.js"
import { readSite } from "../site-look/site-read.js"
import { altOf, type Found, shaped, wordsOf } from "./source.js"
import { unmarked } from "./world.js"

type PageAsk = Omit<Parameters<NonNullable<DeckHost["photos"]>>[0], "from" | "page"> & { readonly page: string }
type Shown = Found & { readonly shot?: string }
export type PageFound =
  | { readonly ok: true; readonly photos: readonly Shown[]; readonly site?: SiteLook }
  | Extract<Awaited<ReturnType<NonNullable<DeckHost["photos"]>>>, { readonly ok: false }>

const siteAgent = "AirDesign-image-fetch/1"
const pageWait = 7_000
const pageCap = 1_500_000
const charsetWithin = 100_000
const pictureWait = 4_000
const pictureCap = 1_500_000
const sheetWait = 4_000
const sheetCap = 1_000_000
const mostTried = 24
const mostTags = 400
const longestTag = 6_000
const leastSide = 500
const pageNet = pinnedNet("text/html", siteAgent)
const sheetNet = pinnedNet("text/css", siteAgent)
const pictureNet = pinnedNet("image/jpeg, image/png, image/webp", siteAgent)

const drawn = /\.(?:svg|gif|ico)$/i
const marks = new Set(["logo", "logos", "sprite", "avatar", "favicon", "placeholder", "captcha"])
const notPhoto = (path: string) =>
  drawn.test(path) ||
  path
    .slice(path.lastIndexOf("/"))
    .toLowerCase()
    .split(/[^a-z]/)
    .some((word) => marks.has(word))
const attribute = /(?<![\w:-])([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g
const lead = new Set(["og:image", "og:image:url", "og:image:secure_url", "twitter:image"])

type Tag = { readonly name: string; readonly about: ReadonlyMap<string, string> }

const tagsOf = (html: string): readonly Tag[] =>
  html
    .split("<")
    .filter((piece) => /^(?:img|meta|source|base)\s/i.test(piece))
    .slice(0, mostTags)
    .map((piece) => ({
      name: piece.slice(0, 4).toLowerCase(),
      about: new Map(
        [...piece.slice(0, longestTag).matchAll(attribute)].map(([, name = "", double, single, bare]) => [
          name.toLowerCase(),
          (double ?? single ?? bare ?? "").replace(/&(?:amp|#0?38);/g, "&"),
        ]),
      ),
    }))

function widest(srcset: string | undefined): string | undefined {
  const sizes = (srcset ?? "").split(/,\s|(?<=\s[\d.]+[wx]),/).map((each) => {
    const [address = "", size = ""] = each.trim().split(/\s/)
    return { address, size: Number.parseFloat(size) || 0 }
  })
  return sizes.toSorted((left, right) => right.size - left.size)[0]?.address || undefined
}

function addressOf({ name, about }: Tag): string | undefined {
  const sets = [widest(about.get("srcset")), widest(about.get("data-srcset"))]
  const plain = name === "sour" ? [] : [about.get("data-src"), about.get("src")]
  return [...sets, ...plain].find((each) => each !== undefined && !each.startsWith("data:"))
}

type Named = { readonly url: string; readonly alt: string }

export function picturesOn(html: string, base: URL): readonly Named[] {
  const first: Named[] = []
  const rest: Named[] = []
  const tags = tagsOf(html)
  const root = tags.find(({ name }) => name === "base")?.about.get("href") ?? ""
  const from = URL.canParse(root, base.href) ? new URL(root, base.href) : base
  for (const tag of tags) {
    const { name, about } = tag
    const leads = name === "meta" && lead.has(about.get("property") ?? about.get("name") ?? "")
    const raw = name === "meta" ? (leads ? about.get("content") : undefined) : addressOf(tag)
    if (raw === undefined || name === "base" || !URL.canParse(raw, from.href)) continue
    const { href, protocol, pathname } = new URL(raw, from.href)
    if (protocol !== "https:" || notPhoto(pathname)) continue
    ;(leads ? first : rest).push({ url: href, alt: altOf(unmarked(about.get("alt"))) })
  }
  const byAddress = new Map<string, Named>()
  for (const named of [...first, ...rest]) {
    const before = byAddress.get(named.url)
    if (before === undefined || before.alt === "") byAddress.set(named.url, named)
  }
  return [...byAddress.values()]
}

async function shownOf({ url, alt }: Named, page: URL, net: PinnedNet, over: AbortSignal): Promise<Shown | undefined> {
  const address = imageAddress(url)
  if (address === null || over.aborted) return undefined
  const got = await fetchBytes(address, net, { wait: pictureWait, cap: pictureCap, partial: true })
  if (!got.ok || !["image/jpeg", "image/png", "image/webp"].includes(String(mediaTypeOf(got.bytes)))) return undefined
  const size = mediaSize(got.bytes)
  if (size === null || size.width * size.height > limits.pixels) return undefined
  if (Math.max(size.width, size.height) < leastSide) return undefined
  return {
    image: url,
    preview: "",
    ...size,
    alt,
    credit: `From ${page.hostname}`,
    licence: `Not known. It belongs to ${page.hostname} or to its photographer`,
    page: page.href,
    ...(got.bytes.byteLength < pictureCap ? { shot: Buffer.from(got.bytes).toString("base64") } : {}),
  }
}

const mostLeads = 8

export async function leadPicture(
  page: string,
  over: AbortSignal,
  nets: { readonly page: PinnedNet; readonly picture: PinnedNet } = { page: pageNet, picture: pictureNet },
): Promise<SitePicture | undefined> {
  const address = imageAddress(page)
  if (address === null) return undefined
  const got = await fetchBytes(address, nets.page, { wait: pageWait, cap: pageCap, partial: true })
  if (!got.ok) return undefined
  for (const named of picturesOn(pageText(got.bytes), got.url).slice(0, mostLeads)) {
    const shot = (await shownOf(named, got.url, nets.picture, over))?.shot
    const type = shot === undefined ? undefined : mediaTypeOf(Buffer.from(shot, "base64"))
    if (shot !== undefined && (type === "image/jpeg" || type === "image/png" || type === "image/webp"))
      return { type, data: shot }
  }
  return undefined
}

function pageText(bytes: Uint8Array): string {
  const start = new TextDecoder("latin1").decode(bytes.subarray(0, charsetWithin))
  const [, named = "utf-8"] = /<meta\b[^<>]{0,200}?\bcharset\s?=\s?["']?([\w-]{1,40})/i.exec(start) ?? []
  try {
    const text = new TextDecoder(/^utf-?16/i.test(named) ? "utf-8" : named).decode(bytes)
    const broken = text.match(/\uFFFD/g)?.length ?? 0
    const sound = text.match(/[^\0-\x7F\uFFFD]/g)?.length ?? 0
    return broken > sound ? new TextDecoder("latin1").decode(bytes) : text
  } catch {
    return new TextDecoder().decode(bytes)
  }
}

async function sheetText(url: string, net: PinnedNet): Promise<string | undefined> {
  const address = imageAddress(url)
  if (address === null) return undefined
  const got = await fetchBytes(address, net, { wait: sheetWait, cap: sheetCap, partial: true })
  return got.ok ? new TextDecoder().decode(got.bytes) : undefined
}

export async function pagePictures(
  ask: PageAsk,
  may: FetchWatch["may"],
  over: AbortSignal,
  nets: { readonly page: PinnedNet; readonly picture: PinnedNet; readonly sheet: PinnedNet } = {
    page: pageNet,
    picture: pictureNet,
    sheet: sheetNet,
  },
): Promise<PageFound> {
  const address = imageAddress(ask.page)
  if (address === null) return { ok: false, refusal: "address" }
  const got = await fetchBytes(
    address,
    nets.page,
    { wait: pageWait, cap: pageCap, partial: true },
    may === undefined ? {} : { may },
  )
  if (!got.ok) {
    if (got.refusal !== "ask") return { ok: false, refusal: "server" }
    return { ok: false, refusal: "ask", ask: { kind: "fetch", address: got.url, allow: `fetch:${got.url}` } }
  }
  const words = wordsOf(ask.query)
  const says = ({ url, alt }: Named) => {
    const said = `${alt} ${url}`.normalize("NFC").toLowerCase()
    return words.filter((word) => said.includes(word)).length
  }
  const html = pageText(got.bytes)
  const site = readSite({ html, base: got.url.href }, (sheet) => sheetText(sheet, nets.sheet), over)
  const named = picturesOn(html, got.url)
    .map((each) => ({ ...each, says: says(each) }))
    .toSorted((left, right) => right.says - left.says)
    .slice(0, mostTried)
  const shown = await Promise.all(named.map((each) => shownOf(each, got.url, nets.picture, over)))
  const photos = shown.flatMap((photo) => photo ?? []).filter((photo) => shaped(photo, ask))
  const look = await site
  return { ok: true, photos, ...(look === undefined ? {} : { site: look }) }
}
