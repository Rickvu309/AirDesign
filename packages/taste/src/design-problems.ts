import { type Doom, type NodeId, type Resolved, childrenOf, deckOf, propOf, slidesOf } from "@airdesign/doom"

import type { Schema } from "./block-props.js"
import { blockDefinitions } from "./blocks/index.js"
import { variablesOf } from "./variables.js"
import design from "../files/variables/design.json" with { type: "json" }

type Area = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
export type Side = "top" | "middle" | "bottom" | "left" | "right"

export type DesignProblem =
  | {
      readonly node: NodeId
      readonly code: "empty-band"
      readonly side: Side
      readonly share: number
      readonly area: Area
      readonly grows: boolean
    }
  | { readonly node: NodeId; readonly code: "title-long"; readonly words: number; readonly lines: number }
  | { readonly node: NodeId; readonly code: "body-long"; readonly words: number; readonly points: number }
  | { readonly node: NodeId; readonly code: "no-source"; readonly block: string }
  | { readonly node: NodeId; readonly code: "no-focus"; readonly block: string }
  | { readonly node: NodeId; readonly code: "no-title" }
  | { readonly node: NodeId; readonly code: "deck-length"; readonly slides: number }
  | { readonly node: NodeId; readonly code: "title-duplicate"; readonly with: NodeId }

export const designCodes: readonly DesignProblem["code"][] = [
  "empty-band",
  "title-long",
  "body-long",
  "no-source",
  "no-focus",
  "no-title",
  "deck-length",
  "title-duplicate",
]

export type SlideLook = {
  readonly slide: NodeId
  readonly order: readonly { readonly node: NodeId; readonly name: string; readonly share: number }[]
  readonly used: number
}

const wordsOf = (chars: string) => chars.split(/\s+/u).filter((word) => /[\p{L}\p{N}]/u.test(word)).length

function nameOf(fold: Doom, id: NodeId): string {
  const node = fold.nodes.get(id)
  const origin = propOf(node, "origin")
  const label = propOf(node, "name")
  const text = propOf(node, "text")?.chars
  if (origin !== undefined) return label ? `${origin.block} "${label}"` : origin.block
  if (text !== undefined && text.trim() !== "") {
    const words = text
      .replace(/[*_#`]/gu, "")
      .trim()
      .split(/\s+/u)
    return `text "${words.slice(0, 5).join(" ")}${words.length > 5 ? "…" : ""}"`
  }
  return label ? `${node?.type ?? "layer"} "${label}"` : (node?.type ?? "layer")
}

function bodyRegion(fold: Doom): Area {
  const { theme, size } = deckOf(fold)
  const v = variablesOf(theme, size)
  return {
    x: Number(v["layout.margin.side"]),
    y: Number(v["layout.region.body.y"]),
    w: Number(v["layout.region.body.w"]),
    h: Number(v["layout.region.body.h"]),
  }
}

const isTitle = (fold: Doom, id: NodeId) => {
  const role = propOf(fold.nodes.get(id), "role")
  return role === "title" || role === "subtitle"
}

function isCover(fold: Doom, slide: NodeId, layers: readonly Resolved[]): boolean {
  if (slidesOf(fold)[0]?.id === slide) return true
  return layers.some((layer) => {
    const node = fold.nodes.get(layer.id as NodeId)
    return propOf(node, "role") === "title" && propOf(node, "text")?.style === "display"
  })
}

function bodyLayers(fold: Doom, layers: readonly Resolved[], body: Area): readonly Resolved[] {
  const thin = design.thinLayer
  return layers.filter(({ id, box }) => {
    const node = fold.nodes.get(id as NodeId)
    if (node === undefined || isTitle(fold, id as NodeId) || propOf(node, "role") === "footer") return false
    if (box.h < thin || box.w < thin) return false
    return box.y < body.y + body.h - thin && box.y + box.h > body.y
  })
}

function largestGap(spans: readonly (readonly [number, number])[], from: number, to: number) {
  let at = from
  let best = { start: from, size: 0 }
  for (const [start, end] of [...spans].sort(([a], [b]) => a - b)) {
    if (start > at && start - at > best.size) best = { start: at, size: start - at }
    at = Math.max(at, end)
  }
  if (to - at > best.size) best = { start: at, size: to - at }
  return best
}

const hugs = (fold: Doom, layer: Resolved) => propOf(fold.nodes.get(layer.id as NodeId), "sizing")?.h === "hug"

function emptyBand(fold: Doom, slide: NodeId, inBody: readonly Resolved[], body: Area): DesignProblem | undefined {
  if (inBody.length === 0) return undefined
  const clip = (a: number, b: number, from: number, to: number) => [Math.max(a, from), Math.min(b, to)] as const
  const down = largestGap(
    inBody.map(({ box }) => clip(box.y, box.y + box.h, body.y, body.y + body.h)),
    body.y,
    body.y + body.h,
  )
  const across = largestGap(
    inBody.map(({ box }) => clip(box.x, box.x + box.w, body.x, body.x + body.w)),
    body.x,
    body.x + body.w,
  )
  const downShare = down.size / body.h
  const acrossShare = across.size / body.w
  const limit = design.emptyBandShare
  if (downShare <= limit && acrossShare <= limit) return undefined
  const round = (n: number) => Math.round(n)
  const grows = inBody.some((layer) => !hugs(fold, layer))
  if (downShare >= acrossShare) {
    const side: Side =
      down.start <= body.y + 1 ? "top" : down.start + down.size >= body.y + body.h - 1 ? "bottom" : "middle"
    return {
      node: slide,
      code: "empty-band",
      side,
      share: Math.round(downShare * 100) / 100,
      area: { x: body.x, y: round(down.start), w: body.w, h: round(down.size) },
      grows,
    }
  }
  const side: Side = across.start <= body.x + 1 ? "left" : "right"
  return {
    node: slide,
    code: "empty-band",
    side: across.start + across.size >= body.x + body.w - 1 ? "right" : side,
    share: Math.round(acrossShare * 100) / 100,
    area: { x: round(across.start), y: body.y, w: round(across.size), h: body.h },
    grows,
  }
}

const figure = /^[−\-+]?[$€£¥]?\d[\d,.]*\s?(%|[kKmMbB]|bn|pts?|x)?$/u

const figuresIn = (value: unknown): number =>
  typeof value === "number"
    ? 1
    : typeof value === "string"
      ? Number(figure.test(value.trim()))
      : Array.isArray(value)
        ? value.reduce((sum: number, each) => sum + figuresIn(each), 0)
        : typeof value === "object" && value !== null
          ? Object.values(value).reduce((sum: number, each) => sum + figuresIn(each), 0)
          : 0

function blockProblems(fold: Doom, id: NodeId): readonly DesignProblem[] {
  const origin = propOf(fold.nodes.get(id), "origin")
  const schema: Schema | undefined = origin === undefined ? undefined : blockDefinitions.get(origin.block)?.props
  if (origin === undefined || schema === undefined) return []
  const props = origin.props as Readonly<Record<string, unknown>>
  const figures = Object.entries(props).reduce(
    (sum, [key, value]) => (key === "source" || key === "title" ? sum : sum + figuresIn(value)),
    0,
  )
  if (figures < design.leastFigures) return []
  const found: DesignProblem[] = []
  if ("source" in schema && String(props.source ?? "").trim() === "")
    found.push({ node: id, code: "no-source", block: origin.block })
  const focus = schema.focus
  if (focus !== undefined && focus.default !== "" && String(props.focus ?? "").trim() === "")
    found.push({ node: id, code: "no-focus", block: origin.block })
  return found
}

function textProblems(fold: Doom, layers: readonly Resolved[], body: Area): readonly DesignProblem[] {
  const found: DesignProblem[] = []
  let words = 0
  let points = 0
  let longest: NodeId | undefined
  let most = 0
  for (const layer of layers) {
    const id = layer.id as NodeId
    const node = fold.nodes.get(id)
    const text = propOf(node, "text")
    if (text === undefined || propOf(node, "origin") !== undefined) continue
    if (propOf(node, "role") === "title") {
      const count = wordsOf(text.chars)
      const lines = layer.text?.lines.length ?? 0
      if (count > design.titleMostWords || lines > design.titleMostLines)
        found.push({ node: id, code: "title-long", words: count, lines })
      continue
    }
    if (isTitle(fold, id) || layer.box.y >= body.y + body.h || text.style === "caption") continue
    const count = wordsOf(text.chars)
    const listed = text.paras.filter((para) => para.list !== undefined).length
    if (count > most) [longest, most] = [id, count]
    words += count
    points = Math.max(points, listed)
  }
  if (longest !== undefined && (words > design.bodyMostWords || points > design.bodyMostPoints))
    found.push({ node: longest, code: "body-long", words, points })
  return found
}

export function slideDesignProblems(fold: Doom, slide: NodeId, layers: readonly Resolved[]): readonly DesignProblem[] {
  if (fold.nodes.get(slide)?.type !== "slide") return []
  if (isCover(fold, slide, layers)) return []
  const body = bodyRegion(fold)
  const titled = layers.some(({ id }) => propOf(fold.nodes.get(id as NodeId), "role") === "title")
  const found: DesignProblem[] = [
    ...(titled || layers.length === 0 ? [] : [{ node: slide, code: "no-title" as const }]),
    ...textProblems(fold, layers, body),
  ]
  for (const layer of layers) found.push(...blockProblems(fold, layer.id as NodeId))
  const band = emptyBand(fold, slide, bodyLayers(fold, layers, body), body)
  return band === undefined ? found : [band, ...found]
}

export function slideLook(fold: Doom, slide: NodeId, layers: readonly Resolved[]): SlideLook | undefined {
  if (fold.nodes.get(slide)?.type !== "slide") return undefined
  const body = bodyRegion(fold)
  const inBody = bodyLayers(fold, layers, body)
  const area = body.w * body.h
  const weightOf = (layer: Resolved) => {
    const runs = layer.text?.lines.flatMap((line) => line.runs) ?? []
    const largest = Math.max(0, ...runs.map((run) => run.size))
    const emphasis = largest >= design.bigTextSize ? design.bigTextWeight : 1
    return ((layer.box.w * layer.box.h) / area) * emphasis
  }
  const title = layers.find(({ id }) => propOf(fold.nodes.get(id as NodeId), "role") === "title")
  const ranked = [...inBody].sort((a, b) => weightOf(b) - weightOf(a))
  const order = [
    ...(title === undefined ? [] : [{ node: title.id as NodeId, name: "title", share: 0 }]),
    ...ranked.slice(0, design.lookLayers).map((layer) => ({
      node: layer.id as NodeId,
      name: nameOf(fold, layer.id as NodeId),
      share: Math.min(1, Math.round(((layer.box.w * layer.box.h) / area) * 100) / 100),
    })),
  ]
  const used = Math.min(1, inBody.reduce((sum, { box }) => sum + Math.max(0, box.w) * Math.max(0, box.h), 0) / area)
  return { slide, order, used: Math.round(used * 100) / 100 }
}

function titleOf(fold: Doom, slide: NodeId): string | undefined {
  for (const child of childrenOf(fold, slide))
    if (propOf(child, "role") === "title") return propOf(child, "text")?.chars
  return undefined
}

export function deckDesignProblems(fold: Doom): readonly DesignProblem[] {
  const slides = slidesOf(fold).map(({ id }) => id)
  const found: DesignProblem[] = []
  if (slides.length > design.deckMostSlides)
    found.push({ node: slides.at(-1)!, code: "deck-length", slides: slides.length })
  const seen = new Map<string, NodeId>()
  for (const slide of slides) {
    const title = titleOf(fold, slide)?.trim().toLowerCase()
    if (title === undefined || title === "") continue
    const first = seen.get(title)
    if (first === undefined) seen.set(title, slide)
    else found.push({ node: slide, code: "title-duplicate", with: first })
  }
  return found
}
