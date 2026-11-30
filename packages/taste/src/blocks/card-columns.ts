import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"

export type CardRow = {
  readonly name: string
  readonly cells: readonly (readonly Child[])[]
  readonly close?: boolean
}

const none = { t: 0, r: 0, b: 0, l: 0 } as const
const edge = "{inset.card}"

export function cardColumns(
  kit: Kit,
  {
    name,
    keys,
    rows,
    gutter,
    joined,
    picked = -1,
  }: {
    readonly name: string
    readonly keys: readonly string[]
    readonly rows: readonly CardRow[]
    readonly gutter: number
    readonly joined: boolean
    readonly picked?: number
  },
): LayoutFrame {
  const colOf = (at: number) => at * 2
  const columns = keys.flatMap((_, at) => (at === 0 ? [{ fr: 1 }] : [{ fr: gutter }, { fr: 1 }]))
  const cards = keys.map((key, at) =>
    kit.part(
      "card",
      { name: `Card: ${key}`, emphasis: at === picked ? "emphasised" : "default" },
      { cell: { row: 0, col: colOf(at), rowSpan: rows.length }, sizing: { w: "fill", h: "fill" } },
    ),
  )
  const slots = rows.flatMap(({ name: row, cells, close = false }, at) =>
    keys.map((key, column): Child => ({
      type: "frame",
      name: `${row} in ${key}`,
      props: {
        cell: { row: at, col: colOf(column) },
        sizing: { w: "fill", h: "fill" },
        layout: {
          mode: "column",
          gap: "{gap.related}",
          padding: {
            t: at === 0 ? edge : close ? "{gap.related}" : "{gap.group}",
            r: edge,
            b: at === rows.length - 1 ? edge : 0,
            l: edge,
          },
          align: "top-left",
        },
      },
      children: cells[column] ?? [],
    })),
  )
  const arrows = joined
    ? keys
        .slice(1)
        .map((key, at) =>
          kit.part(
            "arrow",
            { name: `Arrow: ${key}`, from: `Card: ${keys[at]!}`, to: `Card: ${key}`, ends: "clear" },
            { cell: { row: 0, col: colOf(at) + 1 } },
          ),
        )
    : []
  return {
    type: "frame",
    name,
    props: {
      box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "hug" },
      layout: {
        mode: "grid",
        columns,
        rows: rows.map(() => "hug" as const),
        gap: 0,
        padding: none,
      },
    },
    children: [...cards, ...slots, ...arrows],
  }
}
