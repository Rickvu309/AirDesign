import { BlockPropertyError, choice, filled, keysOf, list, reference, text, whole, counts } from "../block-props.js"
import type { LayoutFrame } from "../block-tree.js"
import { defineBlock } from "./define-block.js"
import { flat, scaleColumn, scaleTrack, trackCentre } from "./scale-track.js"

const rules = counts({ named: 5, points: 7 })
const advice = "Use an options table for more choices or a two-by-two for two dimensions."
const words = list(filled("Level"), [], rules.named, `up to five named levels in order, including the poles. ${advice}`)
const pointCount = whole(5, rules.points)

const props = {
  left: filled("Centralized"),
  right: filled("Decentralized"),
  points: {
    ...pointCount,
    type: `a whole number from 2 to 7. ${advice}`,
    accepts: (value: unknown): value is number => pointCount.accepts(value) && value >= 2,
  },
  labels: choice(["plain", "numbered"], "plain"),
  levels: words,
  position: reference(2, "the selected position (one-based), or null when pending"),
  selected: filled("Shared dispatch with local exceptions"),
  rationale: text("One team sets the schedule. Hubs give up control of routine routes."),
}

export const tradeOffScale = defineBlock<typeof props>({
  name: "trade-off-scale",
  need: "compare",
  purpose: "Name one choice between two opposing priorities and show what it trades away.",
  guidance:
    "Name antonym poles on one dimension. Use position as a one-based point number or null for a pending decision. Use 2 to 7 plain or numbered points, or supply 2 to 5 named levels including both poles. With named levels, their first and last entries are the pole labels.",
  layout: "sequence",
  minimum: ({ levels }) => ({
    w: levels.length === 0 ? "{sizing.tradeOffScale.minimum.w}" : "{sizing.tradeOffScale.minimum.named.w}",
    h: "{sizing.tradeOffScale.minimum.h}",
  }),
  props,
  variants: [],
  build: ({ left, right, points, labels, levels, position, selected, rationale }, kit) => {
    if (levels.length === 1)
      throw new BlockPropertyError("levels", "trade-off-scale: give both poles or leave levels empty")
    const count = levels.length || points
    if (position !== null && (!Number.isInteger(position) || position < 1 || position > count))
      throw new BlockPropertyError("position", "trade-off-scale: choose a whole number within the scale, or use null")
    const named = levels.length > 0
    const at = (index: number) => (named ? (index + trackCentre) / count : index / (count - 1))
    const selectedAt = position === null ? null : at(position - 1)
    const track = scaleTrack(kit, { min: 0, max: 1 }, "{layout.region.tradeTrack.h}", [
      ...Array.from({ length: count }, (_, index) =>
        selectedAt === at(index)
          ? []
          : [
              kit.part(
                "point",
                {
                  name: `Point: ${String(index + 1)}`,
                  emphasis: "muted",
                },
                { plot: { x: at(index), y: trackCentre } },
              ),
            ],
      ).flat(),
      ...(selectedAt === null
        ? []
        : [
            kit.part(
              "point",
              { name: "Selected mark", emphasis: "emphasised" },
              {
                box: {
                  x: 0,
                  y: 0,
                  w: "{sizing.tradeMark}",
                  h: "{sizing.tradeMark}",
                  rotation: 0,
                  flipH: false,
                  flipV: false,
                },
                plot: { x: selectedAt, y: trackCentre },
              },
            ),
          ]),
    ])
    const poleLabels = named ? levels : [left, right]
    const levelKeys = keysOf(levels)
    const pointNumbers: LayoutFrame[] =
      !named && labels === "numbered"
        ? [
            {
              type: "frame" as const,
              name: "Point numbers",
              props: {
                box: { x: 0, y: 0, w: 0, h: "{sizing.marker}", rotation: 0, flipH: false, flipV: false },
                sizing: { w: "fill" as const, h: "fixed" as const },
                layout: {
                  mode: "plot" as const,
                  x: { kind: "linear" as const, min: 0, max: 1 },
                  y: { kind: "linear" as const, min: 0, max: 1 },
                  padding: flat,
                },
              },
              children: Array.from({ length: count }, (_, index) =>
                kit.part(
                  "label",
                  {
                    name: `Number: ${String(index + 1)}`,
                    text: String(index + 1),
                    size: "caption",
                    fit: "hug",
                  },
                  { plot: { x: at(index), y: trackCentre } },
                ),
              ),
            },
          ]
        : []
    return scaleColumn("Trade-off scale", "{layout.region.tradeOff.w}", "{layout.region.tradeOff.h}", [
      kit.part("label", {
        name: "Choice",
        text: position === null ? "Decision pending" : selected,
        emphasis: "emphasised",
      }),
      {
        type: "frame",
        name: "Exhibit",
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
        },
        children: [
          track,
          {
            type: "frame",
            name: "Scale labels",
            props: {
              sizing: { w: "fill", h: "hug" },
              layout: {
                mode: "grid",
                columns: poleLabels.map(() => ({ fr: 1 })),
                rows: ["hug"],
                gap: "{space.200}",
                padding: flat,
              },
            },
            children: poleLabels.map((said, index) => {
              const start = index === 0
              return kit.part(
                "label",
                {
                  name: named ? `Level: ${levelKeys[index]!}` : start ? "Left pole" : "Right pole",
                  text: said,
                  size: named ? "caption" : "small",
                  align: named ? "center" : start ? "left" : "right",
                },
                { cell: { row: 0, col: index } },
              )
            }),
          },
          ...pointNumbers,
        ],
      },
      ...(position === null || rationale === "" ? [] : [kit.part("note", { name: "Trade-off", text: rationale })]),
    ])
  },
  advice,
})
