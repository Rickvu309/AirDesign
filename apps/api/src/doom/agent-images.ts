import type { NamedImage } from "@airdesign/agent"
import {
  brandImage,
  type DeckId,
  designImage,
  type person,
  readStoredPicture,
  type StoredPicture,
} from "@airdesign/catalog"
import type * as doom from "@airdesign/doom"

import { designBytes } from "../design-set/design-set.js"
import { dataImageBytes } from "../platform/data-image.js"
import { fetchImage, readImage, type FetchWatch } from "../platform/image-fetch.js"
import { shownLogoAddress } from "../platform/logo-dev.js"
import type { OriginalStore } from "../platform/original-store.js"
import { inkColor } from "../platform/picture-ink.js"
import type { PinnedNet } from "../platform/pinned-net.js"
import type { Sql } from "../platform/pool.js"
import { imageAddress } from "../platform/web-address.js"
import { findLogos, type LogoFinder } from "./brand-logo.js"
import { keepMedia, storedPixelSize } from "./media.js"
import { pictureHosts } from "./picture-hosts.js"
import { type PictureReader, pictureReader } from "./picture-reader.js"

export type ImageStore = {
  readonly stores: number
  readonly originals: OriginalStore | undefined
  readonly net: PinnedNet | undefined
  readonly logos: LogoFinder | undefined
}

type Fetched = {
  readonly bytes: Uint8Array
  readonly width: number
  readonly height: number
  readonly alpha: boolean
  readonly type: string
  readonly brand?: { readonly name: string; readonly color?: doom.Hex }
}
const keptRefusal = (refusal: string) =>
  refusal === "limit" ? "full" : refusal === "busy" || refusal === "size" ? refusal : "store"

type Unfetched = { readonly refusal: Exclude<Extract<NamedImage, { readonly ok: false }>["refusal"], "ask"> }
type Unasked = { readonly ask: string }

type PictureRule = { readonly may: (url: URL) => boolean }

export function personPictures(said: ReturnType<typeof person.said> | undefined): PictureRule {
  const hosts = new Set([...pictureHosts, ...(said?.hosts ?? [])])
  const allowed = new Set(said?.allowed ?? [])
  return { may: (url) => hosts.has(url.hostname) || allowed.has(`fetch:${url.href}`) }
}

async function fetchedImage(
  db: Sql,
  name: string,
  images: ImageStore,
  watch: FetchWatch,
  email: string,
): Promise<Fetched | Unfetched | Unasked> {
  const data = dataImageBytes(name)
  if (data !== null) return readImage(data, email)
  if (designImage(name) !== undefined) {
    const design = await designBytes(name, "whole", images.net, watch.fetched)
    return design.ok ? readImage(design.bytes, email) : { refusal: design.refusal }
  }
  const brand = brandImage(name)
  if (brand === undefined) {
    const address = imageAddress(name)
    if (address === null) return { refusal: "address" }
    const fetched = await fetchImage(address, images.net, { lane: email }, watch)
    if (fetched.ok) return fetched
    return fetched.refusal === "ask" ? { ask: fetched.url } : { refusal: fetched.refusal }
  }
  const site = brand.deeper === true ? new URL(`https://${brand.domain}/`) : undefined
  if (site !== undefined && watch.may?.(site) === false) return { ask: site.href }
  const found = await findLogos(db, brand, watchedLogos(images.logos, watch.fetched))
  const [first] = found.ok ? found.logos : []
  if (first === undefined) return { refusal: found.ok ? "none" : found.miss === "limit" ? "lookups" : found.miss }
  const color = first.color ?? (await inkColor(first.bytes, email).catch(() => undefined))
  return { ...first, brand: { name: first.name, ...(color === undefined ? {} : { color }) } }
}

function watched(net: PinnedNet, fetched: (url: string) => void): PinnedNet {
  return {
    resolve: (host, signal) => net.resolve(host, signal),
    get: (url, at, signal, headers) => {
      fetched(shownLogoAddress(url))
      return net.get(url, at, signal, headers)
    },
  }
}

function watchedLogos(finder: LogoFinder | undefined, fetched: FetchWatch["fetched"]): LogoFinder | undefined {
  if (finder === undefined || fetched === undefined) return finder
  const { page, image, logoDev } = finder
  return {
    ...finder,
    ...(page === undefined ? {} : { page: watched(page, fetched) }),
    ...(image === undefined ? {} : { image: watched(image, fetched) }),
    ...(logoDev === undefined
      ? {}
      : { logoDev: { ...logoDev, net: watched(logoDev.net, fetched), image: watched(logoDev.image, fetched) } }),
  }
}

type Kept = (sha256: StoredPicture) => void

async function namedImage(
  db: Sql,
  deck: DeckId,
  email: string,
  name: string,
  images: ImageStore,
  kept: Kept,
  rule: PictureRule | undefined,
  reader: () => Promise<PictureReader | undefined>,
): Promise<NamedImage> {
  const held = readStoredPicture(name)
  if (held !== undefined) {
    if (images.originals === undefined) return { ok: false, refusal: "store" }
    if ((await reader())?.(held) !== true) return { ok: false, refusal: "absent" }
    const size = await storedPixelSize(db, deck, held, images.originals)
    return size === undefined ? { ok: false, refusal: "absent" } : { ok: true, asset: held, ...size }
  }
  const addresses: string[] = []
  const watch: FetchWatch = { ...(rule === undefined ? {} : { may: rule.may }), fetched: (url) => addresses.push(url) }
  const fetched = await fetchedImage(db, name, images, watch, email)
  const named = addresses.length === 0 ? {} : { fetched: addresses }
  if ("ask" in fetched)
    return { ok: false, refusal: "ask", ask: { kind: "fetch", address: fetched.ask, allow: `fetch:${fetched.ask}` } }
  if ("refusal" in fetched) return { ok: false, refusal: fetched.refusal, ...named }
  const stored = await keepMedia(db, deck, fetched.bytes, email, images.originals, images.stores)
  if (!stored.ok) return { ok: false, refusal: keptRefusal(stored.refusal), ...named }
  if (stored.fresh) kept(stored.sha256)
  const { width, height, alpha, brand } = fetched
  const vector = fetched.type === "image/svg+xml"
  return {
    ok: true,
    asset: stored.sha256,
    width,
    height,
    alpha,
    ...(vector ? { vector } : {}),
    ...(brand === undefined ? {} : { brand }),
    ...named,
  }
}

export async function storedImages(
  db: Sql,
  deck: DeckId,
  email: string,
  names: readonly string[],
  images: ImageStore,
  kept: Kept,
  rule: PictureRule | undefined,
): Promise<ReadonlyMap<string, NamedImage>> {
  const found = new Map<string, NamedImage>()
  let reading: Promise<PictureReader | undefined> | undefined
  const reader = () => (reading ??= pictureReader(db, deck, email))
  for (const name of names) {
    try {
      found.set(name, await namedImage(db, deck, email, name, images, kept, rule, reader))
    } catch {
      found.set(name, { ok: false, refusal: "store" })
    }
  }
  return found
}
