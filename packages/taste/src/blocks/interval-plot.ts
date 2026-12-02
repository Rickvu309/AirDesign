import { BlockPropertyError } from "../block-props.js"
import { fixedFacts } from "../fixed-facts.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import { niceTicks, type Ticks } from "../nice-ticks.js"
import type { Kit } from "../parts/define-part.js"
import { chartFrame, type ExhibitText, shown } from "./chart.js"

type Variable = `{${string}}`
type Row = { readonly key: string; readonly name: string; readonly basis?: string | undefined }

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const atSize = (w: Variable | 0, h: Variable | 0) => ({ x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false })
const half = 1 / 2

export const intervalRow = (index: number) => index * 2 + 1 + half

export function intervalPlot(
  {
    rows,
    pitch,
    axisPitch,
    nameWidth,
    basisWidth,
    ticks,
    reference,
    words,
    marks,
  }: {
    readonly rows: readonly Row[]
    readonly pitch: Variable
    readonly axisPitch: Variable
    readonly nameWidth: Variable
    readonly basisWidth?: Variable
    readonly ticks: Ticks
    readonly reference: number
    readonly words: string
    readonly marks: readonly Child[]
  },
  kit: Kit,
  scale: "labels" | "value-axis" = "labels",
): LayoutFrame {
  const last = rows.length
  const axis = intervalRow(last) - 1
  const unit = basisWidth === undefined ? 0 : 1
  const names = rows.map(({ key, name }, row): Child => ({
    type: "frame",
    name: `Label row: ${key}`,
    props: {
      cell: { row: row + 1, col: unit },
      box: atSize(nameWidth, pitch),
      sizing: { w: "fixed", h: "fixed" },
      layout: { mode: "row", gap: 0, padding: { ...flat, r: "{space.200}" }, align: "center-right" },
    },
    children: [
      kit.part("label", {
        name: `${basisWidth === undefined ? "Assumption" : "Method"}: ${key}`,
        text: name,
        size: "small",
        align: "right",
      }),
    ],
  }))
  const groups = rows.flatMap(({ basis }, row): Child[] =>
    basis === undefined || basisWidth === undefined
      ? []
      : [
          {
            type: "frame",
            name: `Basis row: ${basis}`,
            props: {
              cell: { row: row + 1, col: 0 },
              box: atSize(basisWidth, pitch),
              sizing: { w: "fixed", h: "fixed" },
              layout: { mode: "row", gap: 0, padding: { ...flat, r: "{space.100}" }, align: "center-left" },
            },
            children: [
              kit.part("label", { name: `Basis: ${basis}`, text: `**${basis}**`, size: "caption", emphasis: "muted" }),
            ],
          },
        ],
  )
  return {
    type: "frame",
    name: "Rows",
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: {
        mode: "grid",
        columns: [...(basisWidth === undefined ? [] : ["hug" as const]), "hug", { fr: 1 }],
        rows: Array.from({ length: last + 2 }, () => "hug"),
        gap: 0,
        padding: flat,
      },
    },
    children: [
      ...groups,
      ...names,
      ...[0, last + 1].map((row): LayoutFrame => ({
        type: "frame",
        name: row === 0 ? "Reference label space" : "Axis tick space",
        props: {
          cell: { row, col: unit },
          box: atSize(0, axisPitch),
          sizing: { w: "fill", h: "fixed" },
        },
        children: [],
      })),
      {
        type: "frame",
        name: "Plot",
        props: {
          cell: { row: 0, col: unit + 1, rowSpan: last + 2 },
          sizing: { w: "fill", h: "fill" },
          layout: {
            mode: "plot",
            x: { kind: "linear", min: ticks.low, max: ticks.high },
            y: { kind: "band", count: last * 2 + 2, share: 1 },
            padding: flat,
          },
        },
        children: [
          kit.part(
            "label",
            { name: "Reference label", text: words, size: "caption", emphasis: "emphasised", fit: "hug" },
            { plot: { x: reference, y: 0 } },
          ),
          ...(scale === "labels"
            ? ticks.at.map((x, at) =>
                kit.part(
                  "label",
                  {
                    name: `Tick: ${String(at + 1)}`,
                    text: ticks.printed[at],
                    size: "caption",
                    emphasis: "muted",
                    fit: "hug",
                  },
                  { plot: { x, y: last * 2 + 1 } },
                ),
              )
            : [
                kit.part("value-axis", {
                  side: "bottom",
                  at: last * 2 + 1,
                  spacing: "centered",
                  ticks: ticks.at.map((at, i) => ({ at, text: ticks.printed[i]!, name: `Tick: ${String(i + 1)}` })),
                  emphasis: "muted",
                }),
              ]),
          ...marks,
          kit.part(
            "reference-line",
            { name: "Reference line", orientation: "vertical", emphasis: "emphasised" },
            { plot: { x: reference, y: [half, axis] } },
          ),
          scale === "labels"
            ? kit.part(
                "reference-line",
                { name: "Value axis", orientation: "horizontal", emphasis: "muted" },
                { plot: { x: [ticks.low, ticks.high], y: axis } },
              )
            : kit.part("value-axis", {
                side: "bottom",
                ticks: [],
                baseline: "muted",
                baselineAt: axis,
                baselineSpan: [ticks.low, ticks.high],
                baselineName: "Value axis",
              }),
        ],
      },
    ],
  }
}

export function intervalValuePlot(input: Parameters<typeof intervalPlot>[0], kit: Kit): LayoutFrame {
  return intervalPlot(input, kit, "value-axis")
}

export function endpoint(
  kit: Kit,
  {
    name,
    value,
    digits,
    suffix,
    side,
    x,
    y,
  }: {
    readonly name: string
    readonly value: number
    readonly digits: number
    readonly suffix: string
    readonly side: "left" | "right"
    readonly x: number
    readonly y: number
  },
) {
  return kit.part("value-label", { name, text: shown(value, digits, suffix), side }, { plot: { x, y } })
}

export function unavailable(kit: Kit, key: string, x: number, y: number) {
  return kit.part(
    "label",
    {
      name: `Unavailable: ${key}`,
      text: "Unavailable",
      size: "caption",
      emphasis: "muted",
      fit: "hug",
    },
    { plot: { x, y, align: "center-left" } },
  )
}

export function intervalFrame(
  name: string,
  width: Variable,
  exhibit: ExhibitText,
  rows: LayoutFrame,
  kit: Kit,
  key?: LayoutFrame,
): LayoutFrame {
  const frame = chartFrame(name, width, exhibit, rows, kit, "", key)
  return {
    ...frame,
    props: {
      ...frame.props,
      sizing: { w: "fixed", h: "hug" },
      layout: { mode: "column", gap: "{space.100}", padding: flat, align: "top-left" },
    },
  }
}

export function intervalTicks(values: readonly number[], axisRoom: number) {
  const low = Math.min(...values)
  const high = Math.max(...values)
  const pad = (high - low || 1) * axisRoom
  const ticks = niceTicks([low - pad, high + pad], false)
  if (!Number.isFinite(ticks.high) || ticks.high > fixedFacts.chartAxisLimit || ticks.low < -fixedFacts.chartAxisLimit)
    throw new BlockPropertyError("box", "Use a larger reporting unit so the values fit on the common axis.")
  return ticks
}
