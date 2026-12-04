import type { Child, LayoutFrame, LayoutProps } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { tableGrid } from "./table.js"

export type CardRow = {
  readonly name: string
  readonly cells: readonly (readonly Child[])[]
  readonly close?: boolean
}

const edge = "{inset.card}"

export function cardColumns(
  kit: Kit,
  {
    name,
    keys,
    rows,
    gutter,
    joined,
    picked,
  }: {
    readonly name: string
    readonly keys: readonly string[]
    readonly rows: readonly CardRow[]
    readonly gutter: number
    readonly joined: boolean
    readonly picked?: { readonly index: number; readonly draw: (name: string, place: LayoutProps) => Child }
  },
): LayoutFrame {
  const colOf = (at: number) => at * 2
  const columns = keys.flatMap((_, at) => (at === 0 ? [{ fr: 1 }] : [{ fr: gutter }, { fr: 1 }]))
  const cards = keys.map((key, at) => {
    const name = `Card: ${key}`
    const place: LayoutProps = {
      cell: { row: 0, col: colOf(at), rowSpan: rows.length },
      sizing: { w: "fill", h: "fill" },
    }
    return at === picked?.index ? picked.draw(name, place) : kit.part("card", { name, emphasis: "default" }, place)
  })
  const grid = tableGrid({
    name,
    columns,
    rows: rows.map(() => "hug"),
    sizing: { w: "fixed", h: "hug" },
    cells: (at) => {
      const entry = rows[at]
      if (entry === undefined) return []
      const { name: row, cells, close = false } = entry
      return keys.map((key, column): Child => ({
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
      }))
    },
  })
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
    ...grid,
    props: {
      box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
      ...grid.props,
    },
    children: [...cards, ...grid.children, ...arrows],
  }
}
