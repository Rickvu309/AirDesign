import { advise, BlockPropertyError, filled, keysOf, picture, records, text, counts } from "../../../tree/index.js"
import { type LayoutFrame, columnFrame, gridFrame, noPadding, originBox, rowFrame } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
const rules = counts({ fewest: 2, most: 6, listed: 12, twoRows: 8, mostRows: 3, columns: 3, points: 2 })
const sample = [
  { caption: "Concrete armour breaks the storm tide" },
  { caption: "Next, the salt marsh soaks it up" },
  { caption: "The dunes stop what is left of it" },
  { caption: "Then the cliff gives sand back" },
]

const scenesProperty = records({ picture: picture(), caption: text("") }, sample, {
  min: 1,
  max: rules.listed,
})

export const storyboard = defineBlock({
  name: "storyboard",
  evidence: ["A clip or a sequence of scenes"],
  purpose: "Show one path through a scenario with up to six numbered scenes.",
  guidance:
    "Name the actor and situation in the title. Give two to six scenes in time order, one event per picture. Keep each caption to one short sentence or two short points on separate lines. Leave a picture empty to show a labelled placeholder in that step. For more scenes or a second path, use separate storyboard blocks.",
  layout: "grid",
  minimum: { w: "{sizing.storyboard.minimum.w}", h: "{sizing.storyboard.minimum.h}" },
  props: {
    title: filled("A storm tide meets the coast's four defences"),
    scenes: {
      ...scenesProperty,
      type: `${scenesProperty.type}. ${String(rules.fewest)} to ${String(rules.most)} scenes read best. Split longer sequences across storyboard blocks`,
    },
  },
  variants: [],
  build: ({ title, scenes }, kit) => {
    if (scenes.length < rules.fewest)
      advise("scenes", "block-count", "one scene shows no path. Give two or more, or use picture-with-caption.")
    if (scenes.length > rules.most)
      advise(
        "scenes",
        "block-count",
        `${String(scenes.length)} scenes are more than the ${String(rules.most)} one storyboard reads well with. Split the sequence across storyboard blocks.`,
      )
    const columns =
      scenes.length <= rules.columns
        ? scenes.length
        : Math.ceil(scenes.length / (scenes.length > rules.twoRows ? rules.mostRows : 2))
    const gutter =
      columns === rules.columns ? "{layout.region.storyboard.trioGap}" : "{layout.region.storyboard.pairGap}"
    const tracks = Array.from({ length: columns * 2 - 1 }, (_, at) => (at % 2 === 0 ? { fr: 1 } : ("hug" as const)))
    const gutters = Array.from({ length: columns - 1 }, (_, at): LayoutFrame => ({
      type: "frame",
      name: `Gutter ${String(at + 1)}`,
      props: {
        box: originBox(gutter, 0),
        sizing: { w: "fixed", h: "fixed" },
        cell: { row: 0, col: at * 2 + 1 },
      },
      children: [],
    }))
    const keys = keysOf(scenes.map(({ caption = "" }) => caption))
    const numbered = scenes.map(({ picture = "", caption = "" }, at) => {
      const name = `Scene: ${keys[at]!}`
      const points = caption
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
      if (points.length === 0)
        throw new BlockPropertyError("scenes", `Give scene ${String(at + 1)} a short caption or two short points.`)
      if (points.length > rules.points)
        advise(
          `scenes.${String(at)}.caption`,
          "block-words",
          `scene ${String(at + 1)} has ${String(points.length)} points, and a caption reads best with ${String(rules.points)} or fewer. Keep one event to a scene.`,
        )
      return { picture, caption: points.join("\n"), name, number: at + 1 }
    })
    const rows = Array.from({ length: Math.ceil(numbered.length / columns) }, (_, row): LayoutFrame => {
      const items = numbered.slice(row * columns, (row + 1) * columns)
      return gridFrame(
        `Scene row ${String(row + 1)}`,
        { sizing: { w: "fill", h: "fill" }, columns: tracks, rows: [{ fr: 1 }, "hug"] },
        [
          ...gutters,
          ...items.flatMap(({ picture, caption, name, number }, at) => {
            const col = at * 2
            return [
              kit.part(
                "tile",
                { name, emphasis: "muted" },
                {
                  cell: { row: 0, col },
                  sizing: { w: "fill", h: "fill" },
                  layout: { mode: "column", gap: 0, padding: noPadding, align: "center-center" },
                  children: [
                    picture === ""
                      ? kit.part("label", {
                          name: `${name} placeholder`,
                          text: "Artwork pending",
                          size: "small",
                          align: "center",
                        })
                      : kit.part("picture-mask", { name: `${name} picture`, picture }),
                  ],
                },
              ),
              rowFrame(
                `${name} caption row`,
                {
                  cell: { row: 1, col },
                  sizing: { w: "fill", h: "hug" },
                  gap: "{gap.related}",
                  padding: { ...noPadding, t: "{space.100}" },
                },
                [
                  kit.part("marker-number", { name: `${name} number`, number }),
                  kit.part("caption", { name: `${name} caption`, text: caption }),
                ],
              ) satisfies LayoutFrame,
            ]
          }),
        ],
      )
    })
    return columnFrame(
      "Storyboard",
      {
        box: originBox("{layout.region.storyboard.w}", "{layout.region.storyboard.h}"),
        sizing: { w: "fixed", h: "fixed" },
        gap: "{space.200}",
      },
      [kit.part("header", { name: "Scenario", text: title, size: "small" }), ...rows],
    )
  },
})
