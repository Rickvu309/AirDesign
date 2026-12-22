import {
  advise,
  BlockPropertyError,
  choice,
  filled,
  keysOf,
  list,
  reference,
  text,
  whole,
  counts,
} from "../../../tree/index.js"
import { type LayoutFrame, columnFrame, gridFrame, originBox } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { flat, scaleColumn, scaleTrack, trackCentre } from "../../../families/plots/index.js"

const rules = counts({ named: 5, points: 7, listed: 12 })
const advice = "Use an options table for more choices or a two-by-two for two dimensions."
const words = list(
  filled("Level"),
  [],
  rules.listed,
  `named levels in order, including the poles, up to five reading best. ${advice}`,
)
const pointCount = whole(5, rules.listed)

const props = {
  left: filled("Centralized"),
  right: filled("Decentralized"),
  points: {
    ...pointCount,
    type: `a whole number from 2 to ${String(rules.listed)}, up to 7 reading best. ${advice}`,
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
  evidence: ["Levels of an offer or positions on one scale"],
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
    const most = named ? rules.named : rules.points
    if (count > most)
      advise(
        named ? "levels" : "points",
        "block-count",
        `${String(count)} ${named ? "levels" : "points"} are more than the ${String(most)} a scale reads well with. Merge neighbouring ones, or weigh the choices in an options table.`,
      )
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
                box: originBox("{sizing.tradeMark}", "{sizing.tradeMark}"),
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
                box: originBox(0, "{sizing.marker}"),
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
                  "marker-number",
                  {
                    name: `Number: ${String(index + 1)}`,
                    number: index + 1,
                    treatment: "axis",
                  },
                  { plot: { x: at(index), y: trackCentre } },
                ),
              ),
            },
          ]
        : []
    return scaleColumn("Trade-off scale", "{layout.region.tradeOff.w}", "{layout.region.tradeOff.h}", [
      kit.part("header", {
        name: "Choice",
        text: position === null ? "Decision pending" : selected,
        size: "small",
      }),
      columnFrame("Exhibit", { sizing: { w: "fill", h: "hug" }, padding: flat }, [
        track,
        gridFrame(
          "Scale labels",
          {
            sizing: { w: "fill", h: "hug" },
            columns: poleLabels.map(() => ({ fr: 1 })),
            rows: ["hug"],
            gap: "{space.200}",
            padding: flat,
          },
          poleLabels.map((said, index) => {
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
        ),
        ...pointNumbers,
      ]),
      ...(position === null || rationale === "" ? [] : [kit.part("note", { name: "Trade-off", text: rationale })]),
    ])
  },
  advice,
})
