import type { DeckHost } from "@airdesign/agent"
import { limits, mediaSize, mediaTypeOf } from "@airdesign/doom"

import { fetchBytes, type FetchWatch } from "../platform/image-fetch.js"
import { type PinnedNet, pinnedNet } from "../platform/pinned-net.js"
import { imageAddress } from "../platform/web-address.js"
import { altOf, type Found, shaped, wordsOf } from "./source.js"
import { unmarked } from "./world.js"

type PageAsk = Omit<Parameters<NonNullable<DeckHost["photos"]>>[0], "from" | "page"> & { readonly page: string }
type Shown = Found & { readonly shot?: string }
export type PageFound =
  | { readonly ok: true; readonly photos: readonly Shown[] }
  | Extract<Awaited<ReturnType<NonNullable<DeckHost["photos"]>>>, { readonly ok: false }>

const siteAgent = "AirDesign-image-fetch/1"
const pageWait = 4_000
const pageCap = 1_500_000
const pictureWait = 4_000
const pictureCap = 2_000_000
const mostTried = 12
const longestTag = 6_000
const leastSide = 500
const pageNet = pinnedNet("text/html", siteAgent)
const pictureNet = pinnedNet("image/jpeg, image/png, image/webp", siteAgent)

const notPhotos = /\.(?:svg|gif|ico)(?:$|\?)|logo|icon|sprite|avatar|favicon|placeholder|pixel|badge|captcha/i
const attribute = /(?<![\w:-])([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
const lead = new Set(["og:image", "og:image:url", "og:image:secure_url", "twitter:image"])

const tagsOf = (html: string): readonly ReadonlyMap<string, string>[] =>
  html
    .split("<")
    .filter((piece) => /^(?:img|meta|source)\s/i.test(piece))
    .map(
      (piece) =>
        new Map(
          [...piece.slice(0, longestTag).matchAll(attribute)].map(([, name = "", double, single]) => [
            name.toLowerCase(),
            (double ?? single ?? "").replaceAll("&amp;", "&"),
          ]),
        ),
    )

function widest(srcset: string | undefined): string | undefined {
  const sizes = (srcset ?? "").split(/,\s/).map((each) => {
    const [address = "", size = ""] = each.trim().split(/\s/)
    return { address, size: Number.parseFloat(size) || 0 }
  })
  return sizes.toSorted((left, right) => right.size - left.size)[0]?.address || undefined
}

type Named = { readonly url: string; readonly alt: string }

export function picturesOn(html: string, base: URL): readonly Named[] {
  const first: Named[] = []
  const rest: Named[] = []
  for (const about of tagsOf(html)) {
    const leads = lead.has(about.get("property") ?? about.get("name") ?? "")
    const set = widest(about.get("srcset") ?? about.get("data-srcset"))
    const raw = leads ? about.get("content") : (set ?? about.get("data-src") ?? about.get("src"))
    if (raw === undefined || !URL.canParse(raw, base.href)) continue
    const { href, protocol, pathname } = new URL(raw, base.href)
    if (protocol !== "https:" || notPhotos.test(pathname)) continue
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
    preview: url,
    ...size,
    alt,
    credit: `From ${page.hostname}`,
    licence: `Not known. It belongs to ${page.hostname} or to its photographer`,
    page: page.href,
    ...(got.bytes.byteLength < pictureCap ? { shot: Buffer.from(got.bytes).toString("base64") } : {}),
  }
}

export async function pagePictures(
  ask: PageAsk,
  may: FetchWatch["may"],
  over: AbortSignal,
  nets: { readonly page: PinnedNet; readonly picture: PinnedNet } = { page: pageNet, picture: pictureNet },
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
    const said = `${alt} ${url}`.toLowerCase()
    return words.filter((word) => said.includes(word)).length
  }
  const named = picturesOn(new TextDecoder().decode(got.bytes), got.url)
    .toSorted((left, right) => says(right) - says(left))
    .slice(0, mostTried)
  const shown = await Promise.all(named.map((each) => shownOf(each, got.url, nets.picture, over)))
  return { ok: true, photos: shown.flatMap((photo) => photo ?? []).filter((photo) => shaped(photo, ask)) }
}
