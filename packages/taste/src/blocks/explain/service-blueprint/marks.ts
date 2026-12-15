import {
  type Child,
  type TemplateNode,
  drawBlock,
  gridFrame,
  noPadding,
  originBox,
  rowFrame,
} from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"

export const laneKinds = ["customer", "frontstage", "backstage", "support"] as const
export type Lane = (typeof laneKinds)[number]
export const markKinds = ["truth", "unsupported", "assumption"] as const
export type Mark = (typeof markKinds)[number]
const markWords: Readonly<Record<Mark, string>> = {
  truth: "Moment of truth",
  unsupported: "Unsupported moment",
  assumption: "Assumption",
}
const visible = {
  color: "{color.serviceBlueprint.blue}",
  paper: "{color.serviceBlueprint.sky}",
  ink: "{color.serviceBlueprint.blueText}",
} as const
const internal = {
  color: "{color.serviceBlueprint.teal}",
  paper: "{color.serviceBlueprint.mint}",
  ink: "{color.serviceBlueprint.tealText}",
} as const

export const tints = {
  customer: {
    ...visible,
    full: "{layout.region.serviceBlueprint.customerTint}",
    pale: "{layout.region.serviceBlueprint.customerPale}",
  },
  frontstage: {
    ...visible,
    full: "{layout.region.serviceBlueprint.staffTint}",
    pale: "{layout.region.serviceBlueprint.staffPale}",
  },
  backstage: {
    ...internal,
    full: "{layout.region.serviceBlueprint.staffTint}",
    pale: "{layout.region.serviceBlueprint.staffPale}",
  },
  support: {
    ...internal,
    full: "{layout.region.serviceBlueprint.supportTint}",
    pale: "{layout.region.serviceBlueprint.supportPale}",
  },
} as const

type Tint = (typeof tints)[Lane]

export const inkOf = (kit: Kit, lane: Lane) => (kit.lightOnDark ? tints[lane].paper : tints[lane].ink)

export const paperOf = (kit: Kit, tint: Tint, mark?: Mark) => ({
  kind: "solid" as const,
  color: kit.lightOnDark || mark === "assumption" ? tint.color : tint.paper,
  opacity: kit.number(
    mark === "assumption" ? tint.pale : kit.lightOnDark ? tint.full : "{layout.region.serviceBlueprint.paperTint}",
  ),
})

export const ringOf = (
  mark: Mark | undefined,
  tint: Tint,
): Pick<NonNullable<TemplateNode["props"]>, "strokes" | "stroke"> =>
  mark === "truth"
    ? {
        strokes: [{ kind: "solid", color: tint.color }],
        stroke: { weight: "{stroke.heavy}", align: "inside", dash: "solid" },
      }
    : mark === "unsupported"
      ? {
          strokes: [{ kind: "solid", color: tint.color }],
          stroke: { weight: "{stroke.thin}", align: "inside", dash: "dash" },
        }
      : {}

type Used = { readonly kind: Mark; readonly tint: Tint }

export const marksKey = (kit: Kit, used: readonly Used[], across: number): Child =>
  gridFrame(
    "Marks key",
    {
      sizing: { w: "hug", h: "hug" },
      columns: used.slice(0, across).map(() => "hug" as const),
      rows: used.filter((_, order) => order % across === 0).map(() => "hug" as const),
      gap: "{space.050}",
    },
    used.map(({ kind, tint }, order) =>
      rowFrame(
        `Mark: ${markWords[kind]}`,
        {
          cell: { row: Math.floor(order / across), col: order % across },
          sizing: { w: "hug", h: "hug" },
          gap: "{space.100}",
          padding: { ...noPadding, r: "{space.200}" },
          align: "center-left",
        },
        [
          drawBlock({
            type: "frame",
            name: `Key swatch: ${markWords[kind]}`,
            props: {
              box: originBox("{sizing.serviceBlueprint.swatch.w}", "{sizing.serviceBlueprint.swatch.h}"),
              sizing: { w: "fixed", h: "fixed" },
              fills: [paperOf(kit, tint, kind)],
              ...ringOf(kind, tint),
            },
            children: [],
          }),
          kit.part("label", {
            name: `Key: ${markWords[kind]}`,
            text: markWords[kind],
            size: "caption",
            emphasis: "muted",
          }),
        ],
      ),
    ),
  )
