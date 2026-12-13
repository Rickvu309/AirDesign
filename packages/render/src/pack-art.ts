import { pathSegments, type Hex } from "@airdesign/doom"
import type { IconNode } from "./icon-nodes.js"

const knockout = 0xe0
const neutral = 0x14
const plateReach = 0.9
const paints = new Set(["fill", "stroke", "stopColor"])
const shields = new Set(["mask", "clipPath"])
const unpainted = new Set(["defs", "linearGradient", "radialGradient"])
const shapes = new Set(["path", "circle", "rect", "ellipse", "polygon", "polyline"])
const black = [0, 0, 0] as const

type Bounds = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function channelsOf(color: string): readonly number[] | undefined {
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(color)
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color)
  return (short === null ? long?.slice(1) : short.slice(1).map((part) => part + part))?.map((part) =>
    parseInt(part, 16),
  )
}

const knockedOut = (channels: readonly number[]): boolean =>
  Math.min(...channels) >= knockout && Math.max(...channels) - Math.min(...channels) <= neutral

const lightness = (channels: readonly number[]): number => (Math.max(...channels) + Math.min(...channels)) / 510

const number = (value: unknown): number => (typeof value === "string" || typeof value === "number" ? Number(value) : 0)

function boundsOf(tag: string, attributes: Readonly<Record<string, unknown>>): Bounds | undefined {
  if (tag === "rect")
    return {
      x: number(attributes["x"]),
      y: number(attributes["y"]),
      w: number(attributes["width"]),
      h: number(attributes["height"]),
    }
  if (tag === "circle" || tag === "ellipse") {
    const rx = number(attributes[tag === "circle" ? "r" : "rx"])
    const ry = number(attributes[tag === "circle" ? "r" : "ry"])
    return { x: number(attributes["cx"]) - rx, y: number(attributes["cy"]) - ry, w: 2 * rx, h: 2 * ry }
  }
  if (tag !== "path" || typeof attributes["d"] !== "string") return undefined
  const points = pathSegments(attributes["d"]).flatMap((segment) =>
    segment.kind === "close" ? [] : segment.kind === "cubic" ? [segment.c1, segment.c2, segment.to] : [segment.to],
  )
  if (points.length === 0) return undefined
  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)
  return {
    x: Math.min(...xs),
    y: Math.min(...ys),
    w: Math.max(...xs) - Math.min(...xs),
    h: Math.max(...ys) - Math.min(...ys),
  }
}

type Painted = { readonly tag: string; readonly attributes: Readonly<Record<string, unknown>>; readonly fill: unknown }

function paintedShapes(nodes: readonly IconNode[]): readonly Painted[] {
  const found: Painted[] = []
  const visit = ([tag, attributes, children]: IconNode, fill: unknown): void => {
    if (shields.has(tag) || unpainted.has(tag)) return
    const own = attributes["fill"] ?? fill
    if (shapes.has(tag)) found.push({ tag, attributes, fill: own })
    for (const child of children ?? []) visit(child, own)
  }
  for (const node of nodes) visit(node, undefined)
  return found
}

const knockoutPaint = (value: unknown): boolean => {
  const channels = typeof value === "string" ? channelsOf(value) : undefined
  return channels !== undefined && knockedOut(channels)
}

function plated(nodes: readonly IconNode[], view: Bounds): boolean {
  const drawn = paintedShapes(nodes).filter(({ fill }) => fill !== "none")
  const [plate, ...rest] = drawn
  const color = typeof plate?.fill === "string" ? channelsOf(plate.fill)?.join() : undefined
  if (plate === undefined || color === undefined || knockoutPaint(plate.fill)) return false
  const bounds = boundsOf(plate.tag, plate.attributes)
  if (bounds === undefined || bounds.w < view.w * plateReach || bounds.h < view.h * plateReach) return false
  const paintsOf = ({ fill, attributes }: Painted): readonly unknown[] => [
    Number(attributes["fillOpacity"] ?? 1) === 0 ? "none" : fill,
    attributes["stroke"],
  ]
  const others = rest.flatMap(paintsOf).filter((paint) => paint !== undefined && paint !== "none")
  const flat = others.every(
    (paint) => knockoutPaint(paint) || (typeof paint === "string" && channelsOf(paint)?.join() === color),
  )
  return flat && others.some(knockoutPaint)
}

function tonesOf(nodes: readonly IconNode[]): readonly (readonly number[])[] {
  const tones: (readonly number[])[] = []
  const visit = ([tag, attributes, children]: IconNode, fill: unknown, drawn: boolean): void => {
    if (shields.has(tag)) return
    for (const [name, value] of Object.entries(attributes)) {
      const channels = paints.has(name) && typeof value === "string" ? channelsOf(value) : undefined
      if (channels !== undefined && !knockedOut(channels)) tones.push(channels)
    }
    const own = attributes["fill"] ?? fill
    const shown = drawn && !unpainted.has(tag)
    if (shown && own === undefined && shapes.has(tag)) tones.push(black)
    for (const child of children ?? []) visit(child, own, shown)
  }
  for (const node of nodes) visit(node, undefined, true)
  return tones
}

const grey = (share: number): string => {
  const part = Math.round(Math.max(0, Math.min(1, share)) * 255)
    .toString(16)
    .padStart(2, "0")
  return `#${part}${part}${part}`
}

function greyed(nodes: readonly IconNode[], plate: boolean): (value: string) => string {
  const darkest = Math.min(1, ...tonesOf(nodes).map(lightness))
  const shareOf = (channels: readonly number[]): number => {
    if (knockedOut(channels)) return plate ? 1 : 0
    if (plate) return 0
    return darkest >= 1 ? 1 : 1 - (lightness(channels) - darkest) / (1 - darkest)
  }
  return (value) => {
    const channels = channelsOf(value)
    if (channels !== undefined) return grey(shareOf(channels))
    return value.startsWith("#") ? grey(plate ? 0 : 1) : value
  }
}

function packAttributes(
  attributes: Readonly<Record<string, unknown>>,
  scope: string,
  tone: ((value: string) => string) | undefined,
): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [name, value] of Object.entries(attributes)) {
    if (name === "key") continue
    if (typeof value !== "string") out[name] = value
    else if (name === "id") out[name] = `${scope}${value}`
    else if (name === "href") out[name] = value.startsWith("#") ? `#${scope}${value.slice(1)}` : value
    else if (tone !== undefined && paints.has(name))
      out[name] = tone(value).replace(/url\(#([^)]+)\)/g, `url(#${scope}$1)`)
    else out[name] = value.replace(/url\(#([^)]+)\)/g, `url(#${scope}$1)`)
  }
  return out
}

function viewOf(viewBox: string): Bounds {
  const [x = 0, y = 0, w = 0, h = 0] = viewBox
    .trim()
    .split(/[\s,]+/)
    .map(Number)
  return { x, y, w, h }
}

export function packPaint(
  nodes: readonly IconNode[],
  scope: string,
  tint: Hex | undefined,
  viewBox: string,
): readonly IconNode[] {
  const view = viewOf(viewBox)
  const plate = tint !== undefined && plated(nodes, view)
  const tone = tint === undefined ? undefined : greyed(nodes, plate)
  const element = ([tag, attributes, children]: IconNode, shielded: boolean): IconNode => {
    const inside = shielded || shields.has(tag)
    const unfilled = tint !== undefined && shields.has(tag) && attributes["fill"] === undefined
    const painted = {
      ...packAttributes(attributes, scope, inside ? undefined : tone),
      ...(unfilled ? { fill: "#000" } : {}),
    }
    return children === undefined ? [tag, painted] : [tag, painted, children.map((child) => element(child, inside))]
  }
  const art = nodes.map((node) => element(node, false))
  if (tint === undefined) return art
  const symbol = `${scope}pack-symbol`
  const area = { x: view.x, y: view.y, width: view.w, height: view.h }
  return [
    ["mask", { id: symbol, fill: grey(plate ? 0 : 1) }, art],
    ["rect", { ...area, fill: tint, mask: `url(#${symbol})` }],
  ]
}
