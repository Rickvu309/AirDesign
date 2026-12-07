import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

const textColumns = [{ fr: 2 }, { fr: 1 }, { px: 48 }] as const
const numberColumns = [{ fr: 3 }, { px: 96 }, { fr: 2 }] as const
const widths = [376, 488, 632]
const lines: readonly (readonly string[])[] = [
  ["Enterprise", "Europe", "18.6"],
  ["Mid-market", "Nordics", "12.4"],
  ["Public sector", "Asia", "9.1"],
]
const cases: readonly (Case & { readonly marked?: number; readonly rows?: readonly (readonly string[])[] })[] = [
  { emphasis: "default" },
  { emphasis: "emphasised", marked: 1 },
  { emphasis: "muted", marked: 2 },
  {
    hard: "Long text",
    rows: [lines[0]!, ["Sign two Benelux staffing agencies", "Europe", "15.2"], lines[2]!],
  },
  { hard: "Empty text", rows: [["Enterprise", "", "18.6"]] },
  {
    hard: "Number text",
    rows: [
      ["Enterprise", "1,248.75", "37.0%"],
      ["Mid-market", "906.40", "26.9%"],
      ["Public sector", "1,213.10", "36.1%"],
    ],
  },
]

export function rowSpecimens(kit: Kit): readonly PartSample[] {
  return cases.flatMap(({ emphasis = "default", marked, hard, rows = lines }) =>
    widths.map((width, column) => {
      const numbers = hard === "Number text"
      const ruled = rows.map((entries, index) => {
        const ink = index === marked ? emphasis : "default"
        return kit.part(
          "row",
          { name: `Row ${index + 1}`, emphasis: ink },
          {
            sizing: { w: "fill", h: "hug" },
            layout: {
              mode: "grid",
              columns: numbers ? numberColumns : textColumns,
              rows: ["hug"],
              gap: numbers ? "{space.200}" : "{space.250}",
              padding: { t: "{space.075}", r: 0, b: "{space.075}", l: 0 },
            },
            children: entries.map((text, at) =>
              kit.part("cell", {
                name: `Row ${index + 1} entry ${at + 1}`,
                text,
                role: "compact",
                emphasis: ink,
                align: at === 0 || (at === 1 && !numbers) ? "start" : "end",
              }),
            ),
          },
        )
      })
      return {
        column,
        hard,
        props: { emphasis },
        node: {
          type: "frame",
          name: "Rows",
          props: {
            box: { x: 0, y: 0, w: width - 24, h: 0, rotation: 0, flipH: false, flipV: false },
            sizing: { w: "fixed", h: "hug" },
            layout: { mode: "column", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
          },
          children: ruled,
        },
      }
    }),
  )
}
