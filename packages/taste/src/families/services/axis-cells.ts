import { BlockPropertyError } from "../../block-props.js"
import type { Child, LayoutFrame } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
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
