import { textFromMarkdown, type TextStyleName } from "@airdesign/doom"
import { BlockPropertyError, drawBlock } from "../../tree/index.js"
import type { Child, LayoutFrame } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { rowBox, rowPlace } from "./service-row.js"

export type Span = { readonly at: number; readonly size: number }
export type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export function spans(sizes: readonly number[], gap: number, start = 0): readonly Span[] {
  let at = start
  return sizes.map((size) => {
    const span = { at, size }
    at += size + gap
    return span
  })
}

export const end = (list: readonly Span[]) => (list.length === 0 ? 0 : list.at(-1)!.at + list.at(-1)!.size)

export const boxOf = (column: Span, row: Span): Box => ({ x: column.at, y: row.at, w: column.size, h: row.size })

export function placed(kit: Kit, part: string, props: Readonly<Record<string, unknown>>, { x, y, w, h }: Box): Child {
  return kit.part(part, props, rowPlace(Math.round(w), Math.round(h), Math.round(x), Math.round(y)))
}

export function heading(
  kit: Kit,
  name: string,
  words: string,
  box: Box,
  look: { readonly align?: "left" | "center"; readonly size?: "small" | "caption" } = {},
): Child {
  return placed(
    kit,
    "label",
    {
      name,
      text: words,
      size: look.size ?? "small",
      weight: "bold",
      align: look.align ?? "left",
      alignV: "center",
    },
    box,
  )
}

export function cellsFrame(name: string, w: number, h: number, children: readonly Child[]): LayoutFrame {
  return {
    type: "frame",
    name,
    props: { box: rowBox(Math.ceil(w), Math.ceil(h)), sizing: { w: "fixed", h: "fixed" }, layout: { mode: "none" } },
    children,
  }
}

export function roomOf(kit: Kit, width: number | undefined, least: `{${string}}`) {
  const body = kit.number("{layout.region.body.w}")
  return Math.min(body, Math.max(kit.number(least), width ?? body))
}

export function refuser(block: string) {
  return (field: string, note: string): never => {
    throw new BlockPropertyError(field, `${block}: ${note}`)
  }
}

export const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export const isWords = (value: unknown): value is string => typeof value === "string"

export function distinct(names: readonly string[], what: string, refuse: (note: string) => never) {
  const seen = new Set<string>()
  for (const name of names) {
    const said = name.trim().toLowerCase()
    if (said === "") refuse(`name every ${what}`)
    if (seen.has(said)) refuse(`name each ${what} once: ${name.trim()} appears twice`)
    seen.add(said)
  }
}

export type CellLook = "plain" | "quiet" | "ink" | "focus" | "open" | "bare" | "lit"

const inks = {
  plain: "text",
  quiet: "text",
  ink: "background",
  focus: "accent1",
  open: "text2",
  bare: "text",
  lit: "accent1",
} as const

export function gridCell(
  name: string,
  words: string,
  { x, y, w, h }: Box,
  look: CellLook,
  {
    style = "caption",
    align = "center",
    alignV = "center",
    lead,
  }: {
    readonly lead?: `{${string}}`
    readonly style?: TextStyleName
    readonly align?: "left" | "center"
    readonly alignV?: "top" | "center"
  } = {},
): Child {
  const parsed = textFromMarkdown(words, style)
  const firstLine = parsed.chars.indexOf("\n")
  const plain = parsed.spans.length === 0 ? [{ end: parsed.chars.length }] : parsed.spans
  const runs =
    lead === undefined || firstLine < 0
      ? plain
      : [{ ...plain[0], end: firstLine, bold: true, size: lead }, { end: parsed.chars.length }]
  const stroke =
    look === "plain"
      ? {
          color: "text2" as const,
          opacity: "{opacity.400}" as const,
          weight: "{stroke.thin}" as const,
        }
      : look === "focus"
        ? { color: "accent1" as const, opacity: undefined, weight: "{stroke.regular}" as const }
        : undefined
  return drawBlock({
    type: "shape",
    name,
    props: {
      geometry: { kind: "rect" },
      box: rowBox(Math.round(w), Math.round(h), Math.round(x), Math.round(y)),
      sizing: { w: "fixed", h: "fixed" },
      absolute: true,
      radius: "{radius.card}",
      fills:
        look === "quiet"
          ? [{ kind: "solid" as const, color: { var: "background2" as const } }]
          : look === "ink"
            ? [{ kind: "solid" as const, color: { var: "text" as const } }]
            : [],
      ...(stroke === undefined
        ? {}
        : {
            strokes: [
              {
                kind: "solid",
                color: { var: stroke.color },
                ...(stroke.opacity === undefined ? {} : { opacity: stroke.opacity }),
              },
            ],
            stroke: { weight: stroke.weight, align: "inside", dash: "solid" },
          }),
      text: {
        ...parsed,
        spans: parsed.chars.length === 0 ? [] : runs.map((span) => ({ ...span, color: { var: inks[look] } })),
        paras: parsed.paras.map((para) => ({ ...para, ...(align === "left" ? {} : { align }), wrap: "pretty" })),
        alignV,
        wrap: "words",
        resize: "fixed",
        padding: { t: 0, r: "{space.150}", b: 0, l: "{space.150}" },
      },
    },
  })
}
