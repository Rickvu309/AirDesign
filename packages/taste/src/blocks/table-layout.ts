import type { Child, LayoutFrame, LayoutProps } from "../block-tree.js"

export type Grid = (kind: "head" | "body" | "last") => LayoutProps

export const none = { t: 0, r: 0, b: 0, l: 0 } as const
export const stacked = { mode: "column", gap: 0, padding: none, align: "top-left" } as const

export type Space = 0 | `{${string}}`
export type Padding = { readonly t: Space; readonly r: Space; readonly b: Space; readonly l: Space }
export type Column = { readonly fr: number | `{${string}}` } | "hug"

export const gridOf =
  (columns: readonly Column[], gap: Space, padding: (kind: Parameters<Grid>[0]) => Padding): Grid =>
  (kind) => ({
    sizing: { w: "fill", h: "hug" },
    layout: { mode: "grid", columns, rows: ["hug"], gap, padding: padding(kind) },
  })

export const shared = (shares: readonly (number | `{${string}}`)[]): readonly Column[] => shares.map((fr) => ({ fr }))

type GridLayout = Extract<LayoutProps["layout"], { columns: unknown; rows: unknown }>

export function tableGrid({
  name,
  columns,
  rows,
  gap = 0,
  sizing = { w: "fill", h: "hug" },
  cells,
}: {
  readonly name: string
  readonly columns: GridLayout["columns"]
  readonly rows: GridLayout["rows"]
  readonly gap?: GridLayout["gap"]
  readonly sizing?: LayoutProps["sizing"]
  readonly cells: (row: number) => readonly Child[]
}): LayoutFrame {
  return {
    type: "frame",
    name,
    props: { sizing, layout: { mode: "grid", columns, rows, gap, padding: none } },
    children: rows.flatMap((_, row) => cells(row)),
  }
}
