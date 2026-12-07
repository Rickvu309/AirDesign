import { type Child, type LayoutFrame, type LayoutProps, columnFrame, originBox } from "../block-tree.js"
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
    plain,
  }: {
    readonly name: string
    readonly keys: readonly string[]
    readonly rows: readonly CardRow[]
    readonly gutter: number
    readonly joined: boolean
    readonly picked?: { readonly index: number; readonly draw: (name: string, place: LayoutProps) => Child }
    readonly plain?: (name: string, place: LayoutProps) => Child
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
    if (at === picked?.index) return picked.draw(name, place)
    return plain === undefined ? kit.part("card", { name, emphasis: "default" }, place) : plain(name, place)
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
      return keys.map((key, column): Child =>
        columnFrame(
          `${row} in ${key}`,
          {
            cell: { row: at, col: colOf(column) },
            sizing: { w: "fill", h: "fill" },
            gap: "{gap.related}",
            padding: {
              t: at === 0 ? edge : close ? "{gap.related}" : "{gap.group}",
              r: edge,
              b: at === rows.length - 1 ? edge : 0,
              l: edge,
            },
          },
          cells[column] ?? [],
        ),
      )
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
      box: originBox("{layout.region.body.w}", 0),
      ...grid.props,
    },
    children: [...cards, ...grid.children, ...arrows],
  }
}
