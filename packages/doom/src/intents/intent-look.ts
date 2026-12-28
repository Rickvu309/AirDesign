import type { IntentColor, IntentFill, IntentLook } from "./intent-read.js"
import type { IntentPaint, IntentTracks, NodeId, Sizing, Track } from "../model/index.js"
import { labelStyle } from "../layout/index.js"
import type { Arrow } from "../model/index.js"
import { adjustOf, shapeGeometry } from "../layout/index.js"
import { sameValue } from "../model/index.js"
import { type Values, stop } from "./intent-draft.js"
import { effectsOf } from "./intent-effects.js"
import { colorOf } from "./intent-color.js"
import type { Align9, Layout } from "../model/index.js"
import { withScheme } from "../model/index.js"
import { textFromMarkdown } from "../model/index.js"
import { cropWindow } from "../model/index.js"
import {
  type Color,
  type Effect,
  type EffectStyleName,
  type Paint,
  type Sides,
  type StrokeStyle,
} from "../model/index.js"
import type { Defaults } from "./placement-rules.js"
import { type Theme, textFont } from "../model/index.js"
import type { Box, Geometry } from "../model/index.js"
import { zeroBox } from "../model/index.js"
import { familyOf, storedFace, type WeightName } from "../model/index.js"
import type { Para, Text, TextStyleName } from "../model/index.js"
import {
  type IntentRange,
  type TextPatch,
  type TextRun,
  lookWrite,
  paraWrite,
  patched,
  placesOf,
  styleWrite,
  withParagraphs,
  withRange,
  wordsWrite,
} from "../model/index.js"

export type Now = {
  readonly fills?: readonly Paint[] | undefined
  readonly stroke?: StrokeStyle | undefined
  readonly box?: Box | undefined
  readonly layout?: Layout | undefined
  readonly text?: Text | undefined
  readonly effects?: readonly Effect[] | EffectStyleName | undefined
  readonly sizing?: Sizing | undefined
  readonly geometry?: Geometry | undefined
}

export function askedArrow(asked: boolean | Arrow | undefined, kept: Arrow): Arrow {
  if (asked === undefined) return kept
  if (typeof asked === "boolean") return asked ? "arrow" : "none"
  return asked
}

export const solid = (color: IntentColor): Paint => ({ kind: "solid", color: colorOf(color) })

const faded = (opacity: number | undefined) => (opacity === undefined ? {} : { opacity })

const spotOf = (name: "center" | "radius", spot: readonly [number, number] | undefined) =>
  spot === undefined ? {} : { [name]: { x: spot[0], y: spot[1] } }

function paintOf(paint: IntentPaint): Paint {
  if (typeof paint !== "object") return solid(paint)
  if ("color" in paint) return { ...solid(paint.color), ...faded(paint.opacity) }
  if ("image" in paint) return { kind: "image", asset: paint.image, fit: paint.fit ?? "fit", ...faded(paint.opacity) }
  const last = paint.gradient.length - 1
  const radial = paint.radial ?? (paint.center !== undefined || paint.radius !== undefined)
  const stops = paint.gradient.map((color, at) => {
    const opacity = paint.opacities?.[at] ?? 1
    return { at: paint.stops?.[at] ?? at / last, color: colorOf(color), ...(opacity < 1 ? { opacity } : {}) }
  })
  return {
    kind: "gradient",
    shape: radial ? "radial" : "linear",
    angle: paint.angle ?? 0,
    stops,
    ...(radial ? { ...spotOf("center", paint.center), ...spotOf("radius", paint.radius) } : {}),
    ...faded(paint.opacity),
  }
}

function paintsOf(fill: IntentFill): readonly Paint[] {
  if (fill === "none") return []
  return Array.isArray(fill) ? fill.map(paintOf) : [paintOf(fill as IntentPaint)]
}

export const imageOf = (fill: IntentFill | undefined): string | undefined => {
  if (fill === undefined || fill === "none") return undefined
  const paints: readonly IntentPaint[] = Array.isArray(fill) ? fill : [fill as IntentPaint]
  for (const paint of paints) if (typeof paint === "object" && "image" in paint) return paint.image
  return undefined
}

type Image = Extract<Paint, { kind: "image" }>

function fittedImage(paint: Image, fit: Image["fit"] | undefined, look: IntentLook): Image {
  if (fit === undefined) return paint
  const { crop, ...rest } = paint
  if (fit !== "crop") return { ...rest, fit }
  const shown = look.crop === undefined ? crop : cropWindow(look.crop)
  return { ...rest, fit, ...(shown === undefined ? {} : { crop: shown }) }
}

function recoloredImage(paint: Image, recolor: IntentLook["recolor"]): Image {
  if (recolor === undefined) return paint
  const { recolor: _held, ...rest } = paint
  return recolor === "none" ? rest : { ...rest, recolor: colorOf(recolor) }
}

function fitted(paints: readonly Paint[], look: IntentLook): readonly Paint[] {
  const fit = look.crop === undefined ? look.fit : "crop"
  return paints.map((paint) =>
    paint.kind === "image" ? recoloredImage(fittedImage(paint, fit, look), look.recolor) : paint,
  )
}

export function shapeOf(look: IntentLook, held: Geometry | undefined): Geometry | undefined {
  if (look.shape === undefined && look.adjust === undefined) return undefined
  const was = held === undefined ? "rect" : held.kind === "preset" ? held.name : held.kind
  const name = look.shape ?? was
  const names = Object.keys(adjustOf(name))
  const unknown = Object.keys(look.adjust ?? {}).find((each) => !names.includes(each))
  if (unknown !== undefined)
    stop(
      "shape",
      undefined,
      `adjust.${unknown}`,
      "unknown",
      names.length === 0 ? { code: "adjust-handles" } : { code: "one-of", options: names },
    )
  const kept = held?.kind === "preset" && held.name === name && held.adjust !== undefined
  return shapeGeometry(name, { ...(kept ? adjustOf(name, held.adjust) : {}), ...look.adjust })
}

export const sidesOf = (all: number | Sides): Sides =>
  typeof all === "number" ? { t: all, r: all, b: all, l: all } : all

export const turnOf = (look: IntentLook): Partial<Box> => ({
  ...(look.rotation === undefined ? {} : { rotation: look.rotation }),
  ...(look.flip === undefined ? {} : { flipH: look.flip.includes("h"), flipV: look.flip.includes("v") }),
})

const fixed: Sizing = { w: "fixed", h: "fixed" }

const sizingOf = (look: IntentLook, now: Sizing | undefined): Sizing | undefined =>
  look.sizing === undefined ? undefined : { ...(now ?? fixed), ...look.sizing }

function strokeOf(
  look: IntentLook,
  weight: number | undefined,
  now: StrokeStyle | undefined,
  align: StrokeStyle["align"],
  strokeWeight: number,
): StrokeStyle | undefined {
  if (weight === undefined && look.strokeSides === undefined) return undefined
  const held = now ?? { align, dash: "solid" as const, weight: strokeWeight }
  const { sides: _sides, ...bare } = held
  const sides = look.strokeSides === undefined ? held.sides : look.strokeSides === "none" ? undefined : look.strokeSides
  return {
    ...bare,
    ...(weight === undefined ? {} : { weight }),
    ...(look.dash === undefined ? {} : { dash: look.dash }),
    ...(sides === undefined ? {} : { sides }),
  }
}

export function surfaceOf(
  look: IntentLook,
  { strokeWeight, shadowOpacity }: Defaults,
  now: Now = {},
  align: StrokeStyle["align"] = "inside",
  theme?: Theme,
): Values {
  const drawn = (look.stroke !== undefined && look.stroke !== "none") || look.dash !== undefined
  const weight =
    look.strokeWidth ??
    (drawn && now.stroke === undefined ? strokeWeight : look.dash === undefined ? undefined : now.stroke?.weight)
  const fills = look.fill === undefined ? now.fills : paintsOf(look.fill)
  const fitting = look.fit !== undefined || look.crop !== undefined || look.recolor !== undefined
  const painted = !fitting || fills === undefined ? fills : fitted(fills, look)
  const stroke = strokeOf(look, weight, now.stroke, align, strokeWeight)
  const sizing = sizingOf(look, now.sizing)
  const effects = effectsOf(look, now.effects, shadowOpacity, theme)
  const geometry = shapeOf(look, now.geometry)
  return {
    ...(look.fill === undefined && !fitting ? {} : { fills: painted ?? [] }),
    ...(look.stroke === undefined ? {} : { strokes: look.stroke === "none" ? [] : [solid(look.stroke)] }),
    ...(stroke === undefined ? {} : { stroke }),
    ...(sizing === undefined ? {} : { sizing }),
    ...(look.cell === undefined || look.cell === "none" ? {} : { cell: look.cell }),
    ...(geometry === undefined ? {} : { geometry }),
    ...(look.radius === undefined ? {} : { radius: look.radius }),
    ...(effects === undefined ? {} : { effects }),
    ...(look.clip === undefined ? {} : { clip: look.clip }),
    ...(look.mask === undefined ? {} : { mask: look.mask }),
    ...(look.link === undefined || look.link === "none" ? {} : { link: withScheme(look.link) }),
    ...(look.opacity === undefined ? {} : { opacity: look.opacity }),
    ...(look.name === undefined ? {} : { name: look.name }),
    ...(look.hidden === undefined ? {} : { hidden: look.hidden }),
    ...(look.locked === undefined ? {} : { locked: look.locked }),
    ...(look.box === undefined && look.rotation === undefined && look.flip === undefined
      ? {}
      : {
          box: {
            ...(now.box ?? zeroBox),
            ...look.box,
            ...turnOf(look),
          },
        }),
  }
}

const horizontal = { left: "left", center: "center", right: "right" } as const

function alignWith(previous: Align9 | undefined, align: NonNullable<IntentLook["align"]>): Align9 {
  if (align.includes("-")) return align as Align9
  return `${previous?.split("-")[0] ?? "top"}-${horizontal[align as keyof typeof horizontal]}` as Align9
}

const tracksOf = (tracks: IntentTracks | undefined): readonly Track[] | undefined =>
  typeof tracks === "number" ? Array.from({ length: tracks }, () => ({ fr: 1 })) : tracks

const layoutFields = ["layout", "columns", "rows", "wrap", "gap", "padding", "align"] as const

export function layoutOf(
  look: IntentLook,
  now: Layout | undefined,
  fallbackGap: number,
  node?: NodeId,
): Layout | undefined {
  if (layoutFields.every((field) => look[field] === undefined)) return undefined
  if (look.layout === "none") {
    const unused = (["columns", "rows", "wrap"] as const).find((field) => look[field] !== undefined)
    if (unused !== undefined) stop("shape", node, unused, "needs", { code: "needs-layout" })
    return { mode: "none" }
  }
  const mode = look.layout ?? (now?.mode === "row" || now?.mode === "column" || now?.mode === "grid" ? now.mode : null)
  if (mode === null || look.align === "justify") return undefined
  const carried = now?.mode === mode ? now : undefined
  const padding = (held: Sides | undefined) =>
    look.padding === undefined ? (held ?? sidesOf(0)) : sidesOf(look.padding)
  if (mode === "grid") {
    const grid = carried?.mode === "grid" ? carried : undefined
    const flowOnly = look.align !== undefined ? "align" : look.wrap !== undefined ? "wrap" : undefined
    if (flowOnly !== undefined) stop("shape", node, flowOnly, "needs", { code: "flow-layout" })
    const columns = tracksOf(look.columns) ?? grid?.columns
    const rows = tracksOf(look.rows) ?? grid?.rows
    if (columns === undefined || rows === undefined)
      stop("shape", node, columns === undefined ? "columns" : "rows", "missing", { code: "grid-tracks" })
    return { mode, columns, rows, gap: look.gap ?? grid?.gap ?? fallbackGap, padding: padding(grid?.padding) }
  }
  const tracked = look.columns !== undefined ? "columns" : look.rows !== undefined ? "rows" : undefined
  if (tracked !== undefined) stop("shape", node, tracked, "needs", { code: "grid-tracks" })
  const flow = carried?.mode === "row" || carried?.mode === "column" ? carried : undefined
  const align = look.align === undefined ? (flow?.align ?? "top-left") : alignWith(flow?.align, look.align)
  const wrap = look.wrap ?? flow?.wrap
  return {
    mode,
    ...(wrap === undefined ? {} : { wrap }),
    gap: look.gap ?? flow?.gap ?? fallbackGap,
    padding: padding(flow?.padding),
    align,
  }
}

export function uniformColor(text: Text): Color | undefined {
  const first = text.spans[0]?.color
  return first !== undefined && text.spans.every((span) => sameValue(span.color, first)) ? first : undefined
}

export function uniformAlign(text: Text): Text["paras"][number]["align"] {
  const first = text.paras[0]?.align
  return text.paras.every((para) => para.align === first) ? first : undefined
}

const textKeys = [
  "language",
  "text",
  "ranges",
  "textStyle",
  "align",
  "color",
  "size",
  "font",
  "weight",
  "lineHeight",
  "letterSpacing",
  "case",
  "italic",
  "underline",
  "strike",
  "alignV",
  "resize",
  "spaceBefore",
  "spaceAfter",
] as const

const askedLook = (look: PlacedLook | IntentRange): TextPatch =>
  Object.fromEntries(
    Object.entries({
      size: look.size,
      font: look.font,
      color: look.color === undefined ? undefined : colorOf(look.color),
      tracking: look.letterSpacing,
      case: look.case,
      italic: look.italic,
      underline: look.underline,
      strike: look.strike,
    }).filter(([, value]) => value !== undefined),
  )

const vertical = { top: "top", center: "center", bottom: "bottom" } as const

type PlacedLook = Omit<IntentLook, "align"> & { readonly align?: Para["align"] }

export function placedText(look: IntentLook): PlacedLook {
  const [v, h] = look.align?.split("-") ?? []
  if (h === undefined) return look as PlacedLook
  return {
    ...look,
    align: horizontal[h as keyof typeof horizontal],
    alignV: look.alignV ?? vertical[v as keyof typeof vertical],
  }
}

export function textOfLook(
  given: IntentLook,
  now: Text | undefined,
  fallback: TextStyleName,
  theme: Theme,
): Text | undefined {
  const look = placedText(given)
  if (look.padding === undefined && textKeys.every((key) => look[key] === undefined)) return undefined
  const style = look.textStyle ?? now?.style ?? fallback
  const base =
    now === undefined ? textFromMarkdown("", style) : look.textStyle === undefined ? now : styleWrite(now, style)
  let text = look.text === undefined ? base : wordsWrite(base, look.text)
  const patch = askedLook(look)
  if (Object.keys(patch).length > 0) text = lookWrite(text, patch)
  const para: Para = {
    ...(look.align === undefined ? {} : { align: look.align }),
    ...(look.lineHeight === undefined ? {} : { lineHeight: look.lineHeight }),
    ...(look.spaceBefore === undefined ? {} : { spaceBefore: look.spaceBefore }),
    ...(look.spaceAfter === undefined ? {} : { spaceAfter: look.spaceAfter }),
  }
  if (Object.keys(para).length > 0) text = paraWrite(text, para)
  if (look.weight !== undefined) text = weightOn(text, look.weight, look.font, theme)
  if (look.padding !== undefined) text = { ...text, padding: sidesOf(look.padding) }
  if (look.language !== undefined) text = { ...text, language: look.language }
  if (look.resize !== undefined) text = { ...text, resize: look.resize }
  if (look.ranges !== undefined) text = rangesOn(text, look.ranges, theme)
  return look.alignV === undefined ? text : { ...text, alignV: look.alignV }
}

export function labelOfLook(look: IntentLook, now: Text | undefined, theme: Theme): Text | undefined {
  const centred = now === undefined && look.text !== undefined ? { ...look, align: look.align ?? "center" } : look
  const made = textOfLook(centred, now, labelStyle, theme)
  return made === undefined ? undefined : { ...made, resize: "widthAndHeight" }
}

function placeOf(chars: string, { find, nth }: IntentRange, at: number): number {
  const places = placesOf(chars, find)
  const place = nth === undefined && places.length > 1 ? undefined : places[(nth ?? 1) - 1]
  const field = nth === undefined || places.length === 0 ? "find" : "nth"
  return place ?? stop("shape", undefined, `ranges.${at}.${field}`, "form", { code: "words-found", has: places.length })
}

function rangesOn(text: Text, ranges: readonly IntentRange[], theme: Theme): Text {
  const themeFont = textFont(text, theme)
  return ranges.reduce((held, range, at) => {
    const from = placeOf(held.chars, range, at)
    const to = from + range.find.length
    const { align, weight, font } = range
    const looked = withRange(held, from, to, (was) => {
      const look = patched(was, askedLook(range))
      return weight === undefined ? look : weighted(look, weight, font, themeFont)
    })
    return align === undefined ? looked : withParagraphs(looked, from, to, (para) => ({ ...para, align }))
  }, text)
}

function weighted<Look extends TextRun["look"]>(
  look: Look,
  weight: WeightName,
  askedFont: string | undefined,
  themeFont: string,
): Look {
  const stored = storedFace(familyOf(askedFont ?? look.font ?? themeFont), weight)
  const next = { ...look, bold: stored.bold }
  if (stored.font !== themeFont) return { ...next, font: stored.font }
  const { font: _font, ...rest } = next
  return rest as Look
}

function weightOn(text: Text, weight: WeightName, askedFont: string | undefined, theme: Theme): Text {
  if (text.chars.length === 0) return text
  const themeFont = textFont(text, theme)
  const spans = text.spans.length === 0 ? [{ end: text.chars.length }] : text.spans
  return {
    ...text,
    spans: spans.map((span) => weighted(span, weight, askedFont, themeFont)),
  }
}
