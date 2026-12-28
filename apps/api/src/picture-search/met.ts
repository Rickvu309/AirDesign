import { limits, mediaSize } from "@airdesign/doom"

import { fetchBytes } from "../platform/image-fetch.js"
import type { PinnedNet } from "../platform/pinned-net.js"
import { imageAddress } from "../platform/web-address.js"
import { bareWork } from "./bare.js"
import {
  altOf,
  askJson,
  field,
  type Found,
  isLarge,
  lined,
  listOf,
  mostBytes,
  nameOf,
  onHost,
  type PictureAsk,
  type PicturesFound,
  side,
  wordsOf,
} from "./source.js"
import { unmarked } from "./world.js"

const metHost = "images.metmuseum.org"
export const metHosts = [metHost, "images2.metmuseum.org"] as const
const collection = "https://collectionapi.metmuseum.org/public/collection"
const asked = 24
const mostMeasured = 12
const objectWait = 2_000
const mostCopies = 3
const headWait = 2_000
const headCap = 65_536
const nudes = /\bnudes\b/i
const flat = /print|painting|textile|drawing|watercolor|photograph|book|poster|paper/i

type Work = Omit<Found, "width" | "height"> & { readonly late: boolean; readonly key: string }

function workOf(raw: unknown, words: readonly string[]): Work | undefined {
  const image = onHost(field(raw, "primaryImage"), metHost)
  const preview = onHost(field(raw, "primaryImageSmall"), metHost)
  const page = onHost(field(raw, "objectURL"), "www.metmuseum.org")
  if (field(raw, "isPublicDomain") !== true) return undefined
  if (image === undefined || preview === undefined || page === undefined) return undefined
  const title = altOf(unmarked(field(raw, "title")))
  const kind = nameOf(field(raw, "classification"))
  const maker = nameOf(field(raw, "artistDisplayName"))
  const said = `${title} ${kind}`.toLowerCase()
  const tags = listOf(field(raw, "tags")).map((tag) => nameOf(field(tag, "term")))
  const bare =
    bareWork(title, kind, tags.join(". ")) ??
    (flat.test(kind) && tags.some((tag) => nudes.test(tag)) ? "art" : undefined)
  if (bare === "people") return undefined
  return {
    key: maker === "" ? page.href : `${maker} ${title}`,
    late: !flat.test(kind) && !words.some((word) => said.includes(word)),
    image: image.href,
    preview: preview.href,
    alt: lined(title, altOf(field(raw, "medium"))),
    credit: `${lined(maker, title, nameOf(field(raw, "objectDate")))}. The Metropolitan Museum of Art`,
    licence: "CC0",
    page: page.href,
    ...(bare === undefined ? {} : { held: "bare" as const }),
  }
}

async function measured({ image }: Work, net: PinnedNet, over?: AbortSignal) {
  const address = imageAddress(image)
  if (address === null || over?.aborted === true) return undefined
  const head = await fetchBytes(address, net, { wait: headWait, cap: headCap, partial: true })
  if (!head.ok) return undefined
  const size = mediaSize(head.bytes)
  const fits = size !== null && size.width * size.height <= limits.pixels && (head.length ?? mostBytes) < mostBytes
  return { size: fits ? size : null }
}

export async function metWorks(
  net: PinnedNet,
  pictures: PinnedNet,
  { query }: PictureAsk,
  over: AbortSignal = AbortSignal.timeout(headWait + 2 * objectWait),
): Promise<PicturesFound> {
  const search = new URLSearchParams({ q: query, hasImages: "true", isPublicDomain: "true", limit: String(asked) })
  const answer = await askJson(net, `${collection}/v1.1/search?${search}`, over)
  if (!answer.ok) return answer
  const ids = listOf(field(answer.json, "objectIDs"))
    .flatMap((id) => side(id) ?? [])
    .slice(0, asked)
  const soon = AbortSignal.any([over, AbortSignal.timeout(objectWait)])
  const answers = await Promise.all(ids.map((id) => askJson(net, `${collection}/v1/objects/${String(id)}`, soon)))
  const [refused] = answers.filter((each) => !each.ok)
  if (refused !== undefined && answers.every((each) => !each.ok)) return refused
  const words = wordsOf(query)
  const works = answers
    .flatMap((each) => (each.ok ? (workOf(each.json, words) ?? []) : []))
    .toSorted((left, right) => Number(left.late) - Number(right.late))
    .filter(({ key }, at, all) => all.slice(0, at).filter((each) => each.key === key).length < mostCopies)
    .slice(0, mostMeasured)
  const sizes = await Promise.all(works.map((work) => measured(work, pictures, over)))
  const seen = new Set<string>()
  const photos = works.flatMap(({ late: _late, key, ...work }, at) => {
    const size = sizes[at]?.size ?? null
    if (size === null || !isLarge(size) || seen.has(key)) return []
    seen.add(key)
    return { ...work, ...size }
  })
  return { ok: true, photos, missing: refused !== undefined || sizes.includes(undefined) }
}
