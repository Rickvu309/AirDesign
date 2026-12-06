import { BlockPropertyError, choice, filled, keysOf, list, reference, text, whole, counts } from "../block-props.js"
import { columnFrame, gridFrame, originBox, plotFrame } from "../block-tree.js"
import { defineBlock } from "./define-block.js"
import { flat, scaleTrack, trackCentre } from "./scale-track.js"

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
  fitWidth: true,
  build: ({ left, right, points, labels, levels, position, selected, rationale }, kit, _form, width) => {
    if (levels.length === 1)
      throw new BlockPropertyError("levels", "trade-off-scale: give both poles or leave levels empty")
    const count = levels.length || points
    if (position !== null && (!Number.isInteger(position) || position < 1 || position > count))
      throw new BlockPropertyError("position", "trade-off-scale: choose a whole number within the scale, or use null")
    const named = levels.length > 0
    const numbered = !named && labels === "numbered"
    const compact = named || numbered || (width !== undefined && width < kit.number("{layout.region.tradeOff.w}"))
    const at = (index: number) => (named ? (index + trackCentre) / count : index / (count - 1))
    const selectedAt = position === null ? null : at(position - 1)
    const trackHeight = compact ? "{layout.region.tradeTrack.compact.h}" : "{layout.region.tradeTrack.h}"
    const track = scaleTrack(kit, { min: 0, max: 1 }, trackHeight, [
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
    const pointNumbers = numbered
      ? [
          plotFrame(
            "Point numbers",
            {
              box: originBox(0, "{sizing.marker}"),
              sizing: { w: "fill", h: "fixed" },
              x: { kind: "linear", min: 0, max: 1 },
              y: { kind: "linear", min: 0, max: 1 },
              padding: flat,
            },
            Array.from({ length: count }, (_, index) =>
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
          ),
        ]
      : []
    const content = [
      kit.part("header", {
        name: "Choice",
        text: position === null ? "Decision pending" : selected,
        size: compact ? "small" : "regular",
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
    ]
    return columnFrame(
      "Trade-off scale",
      {
        box: originBox("{layout.region.body.w}", "{layout.region.tradeOff.h}"),
        sizing: { w: "fixed", h: "hug" },
        align: "top-center",
      },
      [
        columnFrame(
          "Choice and scale",
          {
            sizing: { w: "fill", h: "hug", maxW: "{layout.region.tradeOff.w}" },
            gap: compact ? "{space.200}" : "{gap.group}",
          },
          content,
        ),
      ],
    )
  },
  advice,
})
