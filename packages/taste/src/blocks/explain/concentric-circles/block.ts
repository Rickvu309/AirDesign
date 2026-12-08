import { BlockPropertyError, type Item, items, keysOf, text, counts } from "../../../block-props.js"
import { type Child, columnFrame, noPadding, originBox } from "../../../block-tree.js"
import type { Kit } from "../../../parts/define-part.js"
import { defineBlock } from "../../../families/kit/define-block.js"

const rules = counts({ fewest: 2, most: 4 })

const sizes = ["{sizing.ring.1}", "{sizing.ring.2}", "{sizing.ring.3}", "{sizing.ring.4}"] as const
const notEstimated = "Not estimated"
const notToScale = "Circles not to scale"

type Ring = Item<"name", "value">

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `concentric-circles: ${note}`)
}

function ring(
  kit: Kit,
  rings: readonly Ring[],
  keys: readonly string[],
  at: number,
  focus: string,
  valued: boolean,
): Child {
  const { name, value = "" } = rings[at]!
  const lit = name.trim() === focus
  const words = [`**${name.trim()}**`, ...(valued ? [value.trim() === "" ? notEstimated : value.trim()] : [])]
  const core = at === rings.length - 1
  return kit.part(
    "set",
    { name: `Ring: ${keys[at]!}`, emphasis: lit ? "emphasised" : "default" },
    {
      box: originBox(sizes[at]!, sizes[at]!),
      sizing: { w: "fixed", h: "fixed" },
      layout: {
        mode: "column",
        gap: "{space.200}",
        padding: noPadding,
        align: core ? "center-center" : "bottom-center",
      },
      children: [
        kit.part("label", {
          name: `Name: ${keys[at]!}`,
          text: [...words, ...(lit ? ["Our focus"] : [])].join("\n"),
          size: "caption",
          align: "center",
          fit: "hug",
        }),
        ...(core ? [] : [ring(kit, rings, keys, at + 1, focus, valued)]),
      ],
    },
  )
}

export const concentricCircles = defineBlock({
  name: "concentric-circles",
  evidence: ["Nested, stacked or ranked levels"],
  purpose: "Show levels that sit inside one another.",
  guidance:
    "List the rings from the outermost to the core, each a level that holds the ones inside it: a market inside a larger market, a team inside an organisation. Give two to four rings, each a short name and, if the rings are sizes, its value; set focus to the ring the slide is about. The circles are not drawn to scale: for sizes the reader must compare, use a bar chart. Use a Venn when groups only partly overlap.",
  layout: "graph",
  minimum: { w: "{sizing.concentricCircles.minimum.w}" },
  partBindings: {
    "part.set.tint": "opacity.200",
    "part.set.tint.emphasised": "opacity.300",
    "part.set.weight": "stroke.thin",
    "part.set.weight.emphasised": "stroke.heavy",
  },
  props: {
    rings: items(
      ["name"],
      [
        { name: "UK van market", value: "£9.6bn" },
        { name: "Fleet leasing", value: "£3.1bn" },
        { name: "Small fleets", value: "£0.9bn" },
      ],
      { min: rules.fewest, max: rules.most },
      ["value"],
      "One ring holds nothing inside it: show the figure as a KPI or a statement. Past four rings, merge neighbouring levels or use a pyramid or layers",
    ),
    focus: text("Small fleets"),
  },
  variants: [],
  build: ({ rings, focus }, kit) => {
    const named = rings.map(({ name }: Ring) => name.trim())
    named.forEach((name, at) => {
      if (name === "") refuse("rings", "name every ring")
      if (named.indexOf(name) !== at) refuse("rings", `two rings are named "${name}"; name each ring once`)
    })
    const lit = focus.trim()
    if (lit !== "" && !named.includes(lit))
      throw new BlockPropertyError("focus", `concentric-circles: focus must be "" or one of the ring names`)
    const valued = rings.some(({ value = "" }: Ring) => value.trim() !== "")
    const keys = keysOf(named)
    return columnFrame(
      "Concentric circles",
      {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        gap: "{gap.related}",
        align: "top-center",
      },
      [
        ring(kit, rings, keys, 0, lit, valued),
        ...(valued
          ? [
              kit.part("caption", {
                name: "Scale",
                text: notToScale,
                size: "compact",
                align: "center",
                emphasis: "muted",
              }),
            ]
          : []),
      ],
    )
  },
})
