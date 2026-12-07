import { columnFrame, originBox, rowFrame } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { PartSample } from "./sample.js"

const sizes = [
  { width: 344, bar: 16, gap: 8 },
  { width: 440, bar: 20, gap: 8 },
  { width: 610, bar: 26, gap: 10 },
]

const nameWidth = 110
const valueWidth = 92
const labelGap = 14

type Item = { readonly name: string; readonly value: number; readonly focus?: boolean }
type Size = { readonly width: number; readonly bar: number; readonly gap: number }

const markets: readonly Item[] = [
  { name: "Germany", value: 412, focus: true },
  { name: "France", value: 268 },
  { name: "Spain", value: 164 },
]

const figures = [
  { name: "Germany", value: 1248.75 },
  { name: "France", value: 860.4 },
  { name: "Spain", value: 42 },
]

const numberFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  trailingZeroDisplay: "stripIfInteger",
})
const longText = "Orders awaiting a manual address check"
const fixed = { w: "fixed", h: "fixed" } as const
const footprint = { kind: "solid", color: "{color.surface.default}", opacity: 0 }

const mark = (row: string, item: Item) => (row === "emphasised" ? (item.focus ? "emphasised" : "muted") : row)

export function barSpecimens(kit: Kit): readonly PartSample[] {
  const barOf = (name: string, emphasis: string, length: number, thickness: number) =>
    kit.part("bar", { name, emphasis, orientation: "horizontal" }, { box: originBox(length, thickness), sizing: fixed })
  const caption = (name: string, text: string, width: number, emphasis: string, figures?: string) =>
    kit.part(
      "label",
      { name, text, size: "caption", align: "left", emphasis, ...(figures ? { figures } : {}) },
      { box: originBox(width, 0), sizing: { w: width ? "fixed" : "hug", h: "hug" } },
    )
  const ranking = (
    size: Size,
    items: readonly Item[],
    row: string,
    {
      title,
      showText = true,
      maximum = Math.max(...items.map(({ value }) => value)),
    }: { readonly title?: string; readonly showText?: boolean; readonly maximum?: number } = {},
  ) => {
    const reach = size.width - nameWidth - valueWidth - labelGap * 2
    return columnFrame(
      "Ranking",
      {
        box: originBox(size.width, 0),
        sizing: { w: "fixed", h: "hug" },
        gap: size.gap,
        fills: [footprint],
      } as Parameters<typeof columnFrame>[1],
      [
        ...(title ? [caption("Title", title, 230, row)] : []),
        ...items.map((item) => {
          const emphasis = mark(row, item)
          const value = numberFormat.format(item.value)
          return rowFrame(
            item.name || "Orders",
            { sizing: { w: "fill", h: "hug" }, gap: labelGap, align: "center-left" },
            [
              caption(`Name: ${item.name}`, showText ? item.name : "", nameWidth, emphasis),
              barOf(`Bar: ${item.name}`, emphasis, (reach * item.value) / maximum, size.bar),
              ...(showText ? [caption(`Value: ${value}`, value, 0, emphasis, "tabular")] : []),
            ],
          )
        }),
      ],
    )
  }
  const ranked = (row: string) =>
    sizes.map((size, column) => ({
      column,
      props: { emphasis: row },
      node: ranking(size, markets, row),
    }))
  return [
    ...ranked("default"),
    ...ranked("emphasised"),
    ...ranked("muted"),
    ...sizes.map((size, column) => ({
      column,
      hard: "Long text",
      props: { emphasis: "default" },
      node: ranking(size, [{ name: "", value: 92 }], "default", { title: longText, maximum: 100 }),
    })),
    ...sizes.map((size, column) => ({
      column,
      hard: "Empty text",
      empty: true,
      props: { emphasis: "default" },
      node: ranking(size, markets.slice(0, 2), "default", { showText: false }),
    })),
    ...sizes.map((size, column) => ({
      column,
      hard: "Number text",
      props: { emphasis: "default" },
      node: ranking(size, figures, "default"),
    })),
  ]
}
