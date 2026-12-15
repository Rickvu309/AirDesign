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
export const tints: Readonly<
  Record<Lane, { readonly color: "accent1" | "text2"; readonly full: `{${string}}`; readonly pale: `{${string}}` }>
> = {
  customer: {
    color: "accent1",
    full: "{layout.region.serviceBlueprint.customerTint}",
    pale: "{layout.region.serviceBlueprint.customerPale}",
  },
  frontstage: {
    color: "text2",
    full: "{layout.region.serviceBlueprint.staffTint}",
    pale: "{layout.region.serviceBlueprint.staffPale}",
  },
  backstage: {
    color: "text2",
    full: "{layout.region.serviceBlueprint.staffTint}",
    pale: "{layout.region.serviceBlueprint.staffPale}",
  },
  support: {
    color: "text2",
    full: "{layout.region.serviceBlueprint.supportTint}",
    pale: "{layout.region.serviceBlueprint.supportPale}",
  },
}

export const ringOf = (mark: Mark | undefined): Pick<NonNullable<TemplateNode["props"]>, "strokes" | "stroke"> =>
  mark === "truth"
    ? {
        strokes: [{ kind: "solid", color: { var: "accent1" } }],
        stroke: { weight: "{stroke.heavy}", align: "inside", dash: "solid" },
      }
    : mark === "unsupported"
      ? {
          strokes: [{ kind: "solid", color: { var: "text2" } }],
          stroke: { weight: "{stroke.thin}", align: "inside", dash: "dash" },
        }
      : {}

type Used = { readonly kind: Mark; readonly tint: (typeof tints)[Lane] }

export const marksKey = (kit: Kit, used: readonly Used[]): Child =>
  gridFrame(
    "Marks key",
    {
      sizing: { w: "hug", h: "hug" },
      columns: ["hug", "hug"],
      rows: used.filter((_, order) => order % 2 === 0).map(() => "hug" as const),
      gap: "{space.050}",
    },
    used.map(({ kind, tint }, order) =>
      rowFrame(
        `Mark: ${markWords[kind]}`,
        {
          cell: { row: Math.floor(order / 2), col: order % 2 },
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
              fills: [
                {
                  kind: "solid",
                  color: { var: tint.color },
                  opacity: kit.number(kind === "assumption" ? tint.pale : tint.full),
                },
              ],
              ...ringOf(kind),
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
