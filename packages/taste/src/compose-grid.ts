import * as doom from "@airdesign/doom"

import { variablesOf } from "./variables.js"

export const layouts = [
  "cover",
  "section",
  "statement",
  "figures",
  "exhibit",
  "split",
  "rail",
  "columns",
  "quote",
] as const
export type Layout = (typeof layouts)[number]

export type Figure = { readonly value: string; readonly label: string }
export type Point = { readonly heading: string; readonly text?: string }
export type Exhibit = { readonly block: string } & Readonly<Record<string, unknown>>

export type SlideSpec = {
  readonly layout?: Layout
  readonly kicker?: string
  readonly title: string
  readonly text?: string
  readonly exhibit?: Exhibit
  readonly figures?: readonly Figure[]
  readonly points?: readonly Point[]
  readonly source?: string
}

export type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
export type TextLook = {
  readonly textStyle: doom.TextStyleName
  readonly color?: string
  readonly size?: number
  readonly case?: "upper"
  readonly letterSpacing?: number
  readonly align?: "left" | "center" | "right"
}
export type Place =
  | {
      readonly kind: "text"
      readonly box: Box
      readonly text: string
      readonly look: TextLook
      readonly title?: boolean
    }
  | { readonly kind: "rule"; readonly box: Box; readonly fill: string; readonly bleed?: boolean }
  | { readonly kind: "block"; readonly box: Box; readonly exhibit: Exhibit }
export type Body = { readonly y: number; readonly h: number; readonly members: readonly number[] }
export type Band = { readonly top: number; readonly bottom: number; readonly most: number }
export type Composed = {
  readonly layout: Layout
  readonly fill?: string
  readonly places: readonly Place[]
  readonly body?: Body
  readonly band?: Band
}
export type Refused = { readonly field: string; readonly note: string }

export type TextMeasure = (text: string, style: doom.TextStyleName, width: number, size?: number) => number
export type Deck = { readonly theme: doom.Theme; readonly size: { readonly w: number; readonly h: number } }

export type Grid = {
  readonly left: number
  readonly width: number
  readonly columns: number
  readonly gutter: number
  readonly titleY: number
  readonly bodyY: number
  readonly sourceY: number
  readonly bottom: number
  readonly slide: { readonly w: number; readonly h: number }
  readonly gap: { readonly related: number; readonly group: number; readonly section: number }
  readonly text: (style: doom.TextStyleName) => { readonly size: number; readonly line: number }
}

export function gridOf({ theme, size }: Deck): Grid {
  const v = variablesOf(theme, size) as Record<string, unknown>
  const n = (name: string) => Number(v[name])
  const sourceY = n("layout.region.source.y")
  const section = n("gap.section")
  return {
    left: n("layout.margin.side"),
    width: n("layout.region.body.w"),
    columns: n("layout.grid.columns"),
    gutter: n("layout.grid.gutter"),
    titleY: n("layout.region.title.y"),
    bodyY: n("layout.region.body.y"),
    sourceY,
    bottom: sourceY - section,
    slide: size,
    gap: { related: n("gap.related"), group: n("gap.group"), section },
    text: (style) => {
      const found = v[`text.${style}`] as { fontSize: number; lineHeight: number }
      return { size: found.fontSize, line: Math.ceil(found.fontSize * found.lineHeight) }
    },
  }
}

export const share = (grid: Grid, part: number) => Math.round(grid.columns * part)

export function span(grid: Grid, from: number, count: number): { readonly x: number; readonly w: number } {
  const column = (grid.width - (grid.columns - 1) * grid.gutter) / grid.columns
  return {
    x: Math.round(grid.left + from * (column + grid.gutter)),
    w: Math.round(count * column + (count - 1) * grid.gutter),
  }
}

export function balanced(measure: TextMeasure, text: string, style: doom.TextStyleName, width: number, size?: number) {
  const tall = measure(text, style, width, size)
  let low = Math.round(width / 2)
  let high = width
  if (measure(text, style, low, size) <= tall) return { w: low, h: tall }
  while (high - low > 8) {
    const mid = Math.round((low + high) / 2)
    if (measure(text, style, mid, size) <= tall) high = mid
    else low = mid
  }
  return { w: Math.min(width, high + 4), h: tall }
}

export function contrast(theme: doom.Theme, front: string, back: string): number {
  const hex = (color: string) => doom.channels(doom.resolveColor(doom.namedColor(color) ?? (color as doom.Hex), theme))
  return doom.contrastRatio(hex(front), hex(back))
}

export const readable = (theme: doom.Theme, wanted: string, fallback: string, back: string, least: number) =>
  contrast(theme, wanted, back) >= least ? wanted : fallback

export type Built = { places: Place[]; bottom: number }

export function kickerAndTitle(
  grid: Grid,
  measure: TextMeasure,
  deck: Deck,
  spec: SlideSpec,
  at: { readonly x: number; readonly w: number; readonly y: number },
  style: doom.TextStyleName,
  back: string,
  color?: string,
  size?: number,
): Built {
  const places: Place[] = []
  let y = at.y
  if (spec.kicker !== undefined) {
    const label = grid.text("label")
    const accent = readable(deck.theme, "accent1", color ?? "text", back, 4.5)
    places.push({
      kind: "text",
      box: { x: at.x, y, w: at.w, h: label.line },
      text: spec.kicker,
      look: { textStyle: "label", color: accent, case: "upper", letterSpacing: 2 },
    })
    y += label.line + grid.gap.related
  }
  const fit = balanced(measure, spec.title, style, at.w, size)
  places.push({
    kind: "text",
    box: { x: at.x, y, w: fit.w, h: fit.h },
    text: spec.title,
    look: { textStyle: style, ...(color === undefined ? {} : { color }), ...(size === undefined ? {} : { size }) },
    title: true,
  })
  return { places, bottom: y + fit.h }
}

export function sourceLine(grid: Grid, measure: TextMeasure, spec: SlideSpec, x: number, w: number): Place[] {
  if (spec.source === undefined) return []
  const h = measure(spec.source, "caption", w)
  return [
    {
      kind: "text",
      box: { x, y: grid.sourceY, w, h },
      text: spec.source,
      look: { textStyle: "caption", color: "text2" },
    },
  ]
}

export const centred = (top: number, room: number, used: number) => top + Math.max(0, Math.round((room - used) * 0.46))

export function posterSize(
  grid: Grid,
  measure: TextMeasure,
  text: string,
  width: number,
  room: number,
): number | undefined {
  const display = grid.text("display")
  const steps: readonly (readonly [number, number])[] = [
    [2, 3],
    [1.5, 4],
    [1, 6],
  ]
  for (const [step, most] of steps) {
    const size = display.size * step
    const h = measure(text, "display", width, step === 1 ? undefined : size)
    if (h <= Math.ceil(display.line * step) * most + 1 && h <= room) return step === 1 ? undefined : size
  }
  return undefined
}

export function stacked(places: readonly Place[]): number {
  return Math.max(...places.map((place) => place.box.y + place.box.h)) - Math.min(...places.map((place) => place.box.y))
}

export function shifted(places: readonly Place[], dy: number): Place[] {
  return places.map((place) => ({ ...place, box: { ...place.box, y: place.box.y + dy } }))
}
