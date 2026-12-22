import * as doom from "@airdesign/doom"

import { lengthOf, numbersIn, type Element, type Matrix, type Style } from "./svg-read.js"

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export type Placed = { readonly box: Box; readonly rotation: number }

export type PaintScope = {
  readonly ids: ReadonlyMap<string, Element>
  readonly skip: (note: string) => void
  readonly bounds: Box
  readonly matrix: Matrix
  readonly placed: Placed
}

const themeColors = new Set<string>(doom.colorVars)

const hex2 = (value: number) =>
  Math.round(Math.min(255, Math.max(0, value)))
    .toString(16)
    .padStart(2, "0")

const named: Readonly<Record<string, readonly [number, number, number]>> = {
  white: [255, 255, 255],
  black: [0, 0, 0],
}

export type Tone = { readonly color: doom.Color; readonly alpha: number }

export function toneOf(raw: string, style: Style): Tone | "none" | undefined {
  const value = raw.trim()
  const lower = value.toLowerCase()
  if (lower === "none" || lower === "transparent") return "none"
  if (lower === "currentcolor") return style.color === undefined ? undefined : toneOf(style.color, {})
  const themed = /^var\(\s*--([a-z0-9]+)\s*(?:,[^)]*)?\)$/i.exec(value)
  if (themed !== null)
    return themeColors.has(themed[1]!) ? { color: { var: themed[1] as doom.ColorVar }, alpha: 1 } : undefined
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])([0-9a-f])?$/i.exec(value)
  if (short !== null) {
    const [, r, g, b, a] = short
    return {
      color: `#${r}${r}${g}${g}${b}${b}`.toLowerCase() as doom.Hex,
      alpha: a === undefined ? 1 : Number.parseInt(a + a, 16) / 255,
    }
  }
  const long = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(value)
  if (long !== null)
    return {
      color: `#${long[1]!.toLowerCase()}` as doom.Hex,
      alpha: long[2] === undefined ? 1 : Number.parseInt(long[2], 16) / 255,
    }
  const rgb = /^rgba?\(([^)]*)\)$/i.exec(value)
  if (rgb !== null) {
    const parts = rgb[1]!.split(/[\s,/]+/).filter((part) => part !== "")
    const channel = (part: string) =>
      part.endsWith("%") ? (Number.parseFloat(part) / 100) * 255 : Number.parseFloat(part)
    const [r, g, b] = parts.slice(0, 3).map(channel)
    const alpha =
      parts[3] === undefined
        ? 1
        : parts[3].endsWith("%")
          ? Number.parseFloat(parts[3]) / 100
          : Number.parseFloat(parts[3])
    if ([r, g, b, alpha].some((n) => n === undefined || !Number.isFinite(n))) return undefined
    return { color: `#${hex2(r!)}${hex2(g!)}${hex2(b!)}` as doom.Hex, alpha: Math.min(1, Math.max(0, alpha)) }
  }
  const known = named[lower]
  return known === undefined ? undefined : { color: `#${known.map(hex2).join("")}` as doom.Hex, alpha: 1 }
}

export function fraction(raw: string | undefined): number {
  if (raw === undefined) return 1
  const value = raw.trim().endsWith("%") ? Number.parseFloat(raw) / 100 : Number.parseFloat(raw)
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1
}

const opaque = (opacity: number) => (opacity >= 1 ? {} : { opacity })

export function paintsOf(
  raw: string | undefined,
  opacity: string | undefined,
  style: Style,
  scope: PaintScope,
): readonly doom.Paint[] {
  if (raw === undefined) return []
  const link = /^url\(\s*['"]?#([^'")]+)['"]?\s*\)\s*(.*)$/.exec(raw.trim())
  if (link !== null) {
    scope.skip(`${raw} is not a gradient this import reads, so it paints ${link[2] || "nothing"}.`)
    return link[2] ? paintsOf(link[2], opacity, style, scope) : []
  }
  const tone = toneOf(raw, style)
  if (tone === undefined) {
    scope.skip(`${raw} is not a color this import reads, so it paints nothing.`)
    return []
  }
  if (tone === "none") return []
  return [{ kind: "solid", color: tone.color, ...opaque(tone.alpha * fraction(opacity)) }]
}

export function strokeStyleOf(style: Style, weight: number, skip: (note: string) => void): doom.StrokeStyle {
  const dashes =
    style["stroke-dasharray"] === undefined || style["stroke-dasharray"] === "none"
      ? []
      : numbersIn(style["stroke-dasharray"])
  const unit = lengthOf(style["stroke-width"]) ?? 1
  const dash = dashes.every((n) => n === 0) ? "solid" : dashes[0]! <= unit * 1.5 ? "dot" : "dash"
  if (dash !== "solid") skip(`stroke-dasharray ${style["stroke-dasharray"]!} draws as Doom's ${dash} pattern.`)
  return { weight, align: "center", dash }
}
