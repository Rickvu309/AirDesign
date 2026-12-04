import { tinted, type Hex } from "@airdesign/doom"
import type { IconNode } from "./icon-nodes.js"

const knockout = 0xe0
const neutral = 0x14
const paints = new Set(["fill", "stroke", "stopColor"])
const shields = new Set(["mask", "clipPath"])
const unpainted = new Set(["defs", "linearGradient", "radialGradient"])
const shapes = new Set(["path", "circle", "rect", "ellipse", "polygon", "polyline"])
const black = [0, 0, 0] as const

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

function toned(tint: Hex, darkest: number): (value: string) => string {
  return (value) => {
    const channels = channelsOf(value)
    if (channels === undefined) return value.startsWith("#") ? tint : value
    if (knockedOut(channels)) return value
    return darkest >= 1 ? tint : tinted(tint, (lightness(channels) - darkest) / (1 - darkest))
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

export function packPaint(nodes: readonly IconNode[], scope: string, tint: Hex | undefined): readonly IconNode[] {
  const tone = tint === undefined ? undefined : toned(tint, Math.min(1, ...tonesOf(nodes).map(lightness)))
  const element = ([tag, attributes, children]: IconNode, shielded: boolean): IconNode => {
    const inside = shielded || shields.has(tag)
    const unfilled = tint !== undefined && shields.has(tag) && attributes["fill"] === undefined
    const painted = {
      ...packAttributes(attributes, scope, inside ? undefined : tone),
      ...(unfilled ? { fill: "#000" } : {}),
    }
    return children === undefined ? [tag, painted] : [tag, painted, children.map((child) => element(child, inside))]
  }
  return nodes.map((node) => element(node, false))
}
