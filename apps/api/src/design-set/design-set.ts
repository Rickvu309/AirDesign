import { readFileSync } from "node:fs"

import { designAddress, designImage } from "@airdesign/catalog"
import { limits } from "@airdesign/doom"

import { fetchBytes, type FetchWatch, nodeNet } from "../platform/image-fetch.js"
import type { PinnedNet } from "../platform/pinned-net.js"
import { imageAddress } from "../platform/web-address.js"
import { inked } from "./colors-art.js"
import { type Fitted, fitting, type Named } from "./fitting.js"
import { type Pattern, patternSample, patternSheet, sheetOf } from "./pattern.js"
import { withAccent } from "./recolor.js"
import { type DesignKind, type DesignSet, isSet, type SetName, sets } from "./sets.js"

type Item = Named & {
  readonly set: SetName
  readonly slug: string
  readonly width: number
  readonly height: number
  readonly file: string
  readonly pattern?: Pattern
}

export type Design = {
  readonly image: string
  readonly preview: string
  readonly width: number
  readonly height: number
  readonly alt: string
  readonly credit: string
  readonly licence: string
  readonly page: string
}

const linesOf = (file: string) =>
  readFileSync(new URL(`../../designs/${file}`, import.meta.url), "utf8")
    .split("\n")
    .filter((line) => line !== "")
const textureSide = 2048
const textureLook = "https://acg-media.struffelproductions.com/file/ambientCG-Web/media/thumbnail/256-JPG-FFFFFF/"

type PatternRow = readonly [string, string, string, string, number, number, number, readonly string[]]

const patternItems = (set: SetName): readonly Item[] =>
  linesOf(`${set}.jsonl`).map((line) => {
    const [slug, name, words, mode, width, height, stroke, layers] = JSON.parse(line) as PatternRow
    const pattern = { mode, width, height, stroke, layers }
    const { width: across, height: down } = sheetOf(pattern)
    return { set, slug, name, words, file: "", pattern, width: across, height: down }
  })

const listedItems = (set: SetName): readonly Item[] =>
  linesOf(`${set}.tsv`).map((line) => {
    const [slug = "", name = "", words = "", size = "", file] = line.split("\t")
    const [width = textureSide, height = textureSide] = size === "" ? [] : size.split("x").map(Number)
    return { set, slug, name, words, width, height, file: file ?? `${slug}.svg` }
  })

const isDrawn = (set: SetName) => sets[set].files.length === 0

const held = new Map<SetName, ReadonlyMap<string, Item>>()

function itemsOf(set: SetName): ReadonlyMap<string, Item> {
  const before = held.get(set)
  if (before !== undefined) return before
  const items = new Map((isDrawn(set) ? patternItems(set) : listedItems(set)).map((item) => [item.slug, item]))
  held.set(set, items)
  return items
}

const setsOf = (kind: DesignKind) =>
  (Object.entries(sets) as readonly (readonly [SetName, DesignSet])[])
    .filter(([, { kinds }]) => kinds.includes(kind))
    .map(([name]) => name)

const takes = (set: SetName, colors: readonly string[]) =>
  isDrawn(set) ? colors : (sets[set] as DesignSet).accent === undefined ? [] : colors.slice(0, 1)

function designOf({ set, slug, name, width, height, file }: Item, colors: readonly string[]): Design {
  const { credit, licence, page } = sets[set]
  const image = designAddress({ set, slug, colors: takes(set, colors) })
  const texture = set === "ambientcg"
  return {
    image,
    preview: texture ? `${textureLook}${file.slice(0, file.indexOf("/"))}.jpg` : image,
    width,
    height,
    alt: name,
    credit,
    licence,
    page: texture ? `https://ambientcg.com/a/${file.slice(0, file.indexOf("/"))}` : page,
  }
}

export function findDesigns(
  kind: DesignKind,
  query: string,
  count: number,
  colors: readonly string[] = [],
): readonly Fitted<Design>[] {
  const items = setsOf(kind).flatMap((set) => [...itemsOf(set).values()])
  return fitting(items, query)
    .slice(0, count)
    .map(({ item, fit }) => ({ item: designOf(item, colors), fit }))
}

function painted(item: Item, bytes: Uint8Array, colors: readonly string[]): Uint8Array {
  const { accent, ink } = sets[item.set] as DesignSet
  const [color] = colors
  if (ink === undefined && (accent === undefined || color === undefined)) return bytes
  const svg = new TextDecoder().decode(bytes)
  const next = ink === "white" ? svg.replaceAll('fill="white"', `fill="${inked}"`) : withAccent(svg, color!, accent!)
  return new TextEncoder().encode(next)
}

export type DesignBytes =
  | { readonly ok: true; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly refusal: "unknown" | "status" | "timeout" }

const filesWait = { sample: 3_500, whole: 10_000 } as const

export async function designBytes(
  name: string,
  look: "sample" | "whole",
  net: PinnedNet = nodeNet,
  fetched?: FetchWatch["fetched"],
): Promise<DesignBytes> {
  const asked = designImage(name)
  const item = asked === undefined || !isSet(asked.set) ? undefined : itemsOf(asked.set).get(asked.slug)
  if (asked === undefined || item === undefined) return { ok: false, refusal: "unknown" }
  if (item.pattern !== undefined) {
    const draw = look === "sample" ? patternSample : patternSheet
    return { ok: true, bytes: new TextEncoder().encode(draw(item.pattern, asked.colors)) }
  }
  let refusal: "status" | "timeout" = "status"
  const files = sets[item.set].files
  const hosts = new Set(files.map((base) => new URL(base).hostname))
  const watch = { may: (url: URL) => hosts.has(url.hostname), ...(fetched === undefined ? {} : { fetched }) }
  for (const base of files) {
    const address = imageAddress(`${base}${item.file.split("/").map(encodeURIComponent).join("/")}`)
    if (address === null) continue
    const got = await fetchBytes(address, net, { wait: filesWait[look] / files.length, cap: limits.media }, watch)
    if (got.ok) return { ok: true, bytes: painted(item, got.bytes, asked.colors) }
    refusal = got.refusal === "timeout" ? "timeout" : "status"
  }
  return { ok: false, refusal }
}
