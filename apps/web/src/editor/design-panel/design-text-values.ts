import {
  familyOf,
  paintedFace,
  sameValue,
  storedFace,
  textFont,
  type Color,
  type Para,
  type Span,
  type Text,
  type TextStyleName,
  type Theme,
} from "@airdesign/doom"
import type { CaretText } from "../text/index"
import { hundredths } from "./design-values"

export type TextLook = {
  readonly size: number
  readonly font: string
  readonly weight: number
  readonly bold: boolean
  readonly italic: boolean
  readonly underline: boolean
  readonly strike: boolean
  readonly color: Color
}

function lookFrom(
  font: string,
  style: Theme["textStyles"][TextStyleName],
  span: Omit<Span, "end"> | undefined,
): TextLook {
  const painted = paintedFace(font, style.weight, span?.bold)
  return {
    size: span?.size ?? style.size,
    font: painted.family,
    weight: painted.weight,
    bold: painted.bold,
    italic: span?.italic ?? false,
    underline: span?.underline ?? false,
    strike: span?.strike ?? false,
    color: span?.color ?? { var: "text" },
  }
}

function looksOf(text: Text, theme: Theme): readonly TextLook[] {
  const style = theme.textStyles[text.style]
  const themeFont = textFont(text, theme)
  if (text.spans.length === 0) return [lookFrom(themeFont, style, undefined)]
  return text.spans.map((span) => lookFrom(span.font ?? themeFont, style, span))
}

function spanWithoutFont({ font: _, ...span }: Span): Span {
  return span
}

export function textWithWeight(
  text: Text,
  theme: Theme,
  picked: { readonly weight: number; readonly italic: boolean },
): Text {
  const length = text.chars.length
  if (length === 0) return text
  const themeFont = textFont(text, theme)
  const base = text.spans.length === 0 ? [{ end: length }] : text.spans
  return {
    ...text,
    spans: base.map((span) => {
      const stored = storedFace(familyOf(span.font ?? themeFont), picked.weight)
      const next = { ...span, bold: stored.bold, italic: picked.italic }
      return stored.font === themeFont ? spanWithoutFont(next) : { ...next, font: stored.font }
    }),
  }
}

export type TextShown = {
  readonly style: TextStyleName
  readonly look: { readonly [K in keyof TextLook]: { readonly value: TextLook[K]; readonly mixed: boolean } }
  readonly align: { readonly value: NonNullable<Para["align"]>; readonly mixed: boolean }
  readonly alignV: { readonly value: Text["alignV"]; readonly mixed: boolean }
  readonly list: { readonly value: "none" | "bullets" | "numbers"; readonly mixed: boolean }
}

function agreed<T>(values: readonly T[]): { readonly value: T; readonly mixed: boolean } {
  const [first] = values
  if (first === undefined) throw new Error("No values")
  return { value: first, mixed: values.some((value) => !sameValue(value, first)) }
}

function shownFrom(
  style: TextStyleName,
  looks: readonly TextLook[],
  paras: readonly Para[],
  alignV: Text["alignV"],
): TextShown {
  const pick = <K extends keyof TextLook>(key: K) => agreed(looks.map((look) => look[key]))
  return {
    style,
    look: {
      size: pick("size"),
      font: pick("font"),
      weight: pick("weight"),
      bold: pick("bold"),
      italic: pick("italic"),
      underline: pick("underline"),
      strike: pick("strike"),
      color: pick("color"),
    },
    align: agreed(paras.map((para) => para.align ?? "left")),
    alignV: { value: alignV, mixed: false },
    list: agreed(
      paras.map((para) => (para.list === "bullet" ? "bullets" : para.list === "number" ? "numbers" : "none")),
    ),
  }
}

export function shownText(text: Text, theme: Theme): TextShown {
  return shownFrom(text.style, looksOf(text, theme), text.paras, text.alignV)
}

export function shownCaretText(caret: CaretText, theme: Theme): TextShown {
  const style = theme.textStyles[caret.style]
  const themeFont = theme.fonts[caret.fontRole ?? style.font]
  const looks = caret.looks.map((look) => lookFrom(look.font ?? themeFont, style, look))
  return shownFrom(caret.style, looks, caret.paras, caret.alignV)
}

export const sizeToHundredths = (px: number): number => Math.round(px * hundredths)
export const sizeFromHundredths = (stored: number): number => stored / hundredths
