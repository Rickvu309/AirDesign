import { keysOf } from "../../tree/index.js"
import { type Child, type LayoutFrame, columnFrame } from "../../tree/index.js"
import type { states } from "../../parts/index.js"
import type { Kit } from "../../parts/index.js"
import { ruledRows, underRule } from "./ruled-rows.js"
import { type Column, gridOf, stacked } from "./table-layout.js"

const gutter = "{space.200}"
const bodyBox = { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false } as const

export type RatedRow = {
  readonly claim: string
  readonly detail: string
  readonly rating: string
  readonly mark?: (typeof states)[number]
}
export type Heads = readonly [claim: string, detail: string, rating: string]

const padding = (col: number, kind: "head" | "body") =>
  ({ t: kind === "head" ? gutter : "{space.150}", r: gutter, b: "{space.150}", l: col === 0 ? 0 : gutter }) as const

function holder(name: string, col: number, kind: "head" | "body" | "marked", children: readonly Child[]): LayoutFrame {
  return {
    type: "frame",
    name,
    props: {
      cell: { row: 0, col },
      sizing: { w: "fill", h: "fill" },
      layout:
        kind === "marked"
          ? { mode: "row", gap: "{space.100}", padding: padding(col, "body"), align: "center-left" }
          : {
              mode: "column",
              gap: 0,
              padding: padding(col, kind),
              align: kind === "head" ? "bottom-left" : "top-left",
            },
    },
    children,
  }
}

export function ratedRows(
  kit: Kit,
  {
    root,
    heads,
    columns,
    rows,
    role,
    notes,
    detailAlign,
  }: {
    readonly root: string
    readonly heads: Heads
    readonly columns: readonly [Column, Column, Column]
    readonly rows: readonly RatedRow[]
    readonly role: string
    readonly notes: readonly { readonly name: string; readonly text: string }[]
    readonly detailAlign: "start" | "end"
  },
): LayoutFrame {
  const detailed = rows.some(({ detail }) => detail.trim() !== "")
  const names = heads.map((head) => head.trim()).filter((_, col) => detailed || col !== 1)
  const keys = keysOf(rows.map(({ claim }) => claim))
  const share = (column: Column) =>
    column === "hug" ? 0 : typeof column.fr === "number" ? column.fr : kit.number(column.fr)
  const [claimColumn, detailColumn, ratingColumn] = columns
  const shown: readonly Column[] = detailed ? columns : [{ fr: share(claimColumn) + share(detailColumn) }, ratingColumn]
  const ratingAt = shown.length - 1
  const table: Child = {
    type: "frame",
    name: "Rows",
    props: { sizing: { w: "fill", h: "hug" }, layout: stacked },
    children: ruledRows(kit, {
      header: names.map((head, col) =>
        holder(`Head: ${head}`, col, "head", [
          kit.part("label", {
            name: "Name",
            text: head,
            treatment: "table heading",
            align: detailed && col === 1 && detailAlign === "end" ? "right" : "left",
          }),
        ]),
      ),
      body: rows.map(({ claim, detail, rating, mark }, at) => [
        holder(`${role}: ${keys[at]!}`, 0, "body", [
          kit.part("cell", { name: "Words", text: claim.trim(), weight: "bold" }),
        ]),
        ...(detailed
          ? [
              holder(
                `Detail: ${keys[at]!}`,
                1,
                "body",
                detail.trim() === ""
                  ? []
                  : [kit.part("cell", { name: "Words", text: detail.trim(), align: detailAlign })],
              ),
            ]
          : []),
        holder(`Rating: ${keys[at]!}`, ratingAt, mark === undefined ? "body" : "marked", [
          ...(mark === undefined ? [] : [kit.part("status-mark", { name: "Mark", state: mark })]),
          kit.part("tag", { name: "Rated", text: rating }),
        ]),
      ]),
      rowNames: keys.map((key) => `Row: ${key}`),
      total: false,
      grid: gridOf(shown, 0, underRule),
    }),
  }
  return columnFrame(root, { box: bodyBox, sizing: { w: "fixed", h: "hug" }, gap: "{gap.group}" }, [
    table,
    ...notes.flatMap(({ name, text }) =>
      text.trim() === "" ? [] : [kit.part("caption", { name, text: text.trim() })],
    ),
  ])
}
