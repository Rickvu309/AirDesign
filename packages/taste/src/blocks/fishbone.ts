import {
  itemOrder,
  type ListMarker,
  BlockPropertyError,
  type Item,
  items,
  keysOf,
  text,
  counts,
} from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ fewest: 3, most: 6, causes: 4 })

type Category = Item<"name" | "causes">

const none = { t: 0, r: 0, b: 0, l: 0 } as const
const noneFound = "None found"
const rows = counts({ boxesAbove: 0, causesAbove: 1, spine: 2, causesBelow: 3, boxesBelow: 4 })

const refuse = (note: string): never => {
  throw new BlockPropertyError("categories", `fishbone: ${note}`)
}

const causesOf = ({ causes }: Category) =>
  causes
    .split("\n")
    .map((each) => each.trim())
    .filter((each) => each !== "")

function checked(categories: readonly Category[]) {
  const named = categories.map(({ name }) => name.trim())
  named.forEach((name, at) => {
    if (name === "") refuse("name every category")
    if (named.indexOf(name) !== at) refuse(`two categories are named "${name}"; give each bone its own category`)
  })
  for (const category of categories)
    if (causesOf(category).length > rules.causes)
      refuse(
        `"${category.name}" holds ${String(causesOf(category).length)} causes; keep the ${String(rules.causes)} that matter most and move the rest to a note or a table under the diagram`,
      )
  return categories
}

const holder = (
  name: string,
  cell: LayoutFrame["props"],
  children: readonly Child[],
  h: "fill" | "hug" = "fill",
): LayoutFrame => ({
  type: "frame",
  name,
  props: { sizing: { w: "fill", h }, ...cell },
  children,
})

const anchor = (name: string): LayoutFrame => ({
  type: "frame",
  name,
  props: { sizing: { w: "hug", h: "hug" } },
  children: [],
})

function bone(
  kit: Kit,
  category: Category,
  key: string,
  column: number,
  above: boolean,
  marker: ListMarker,
): readonly Child[] {
  const said = causesOf(category)
  const causes = said.length === 0 ? [noneFound] : said
  const causeKeys = keysOf(causes)
  const box = kit.part(
    "node",
    { name: `Category: ${key}`, text: category.name, size: "detail" },
    { sizing: { w: "fill", h: "hug" }, cell: { row: above ? rows.boxesAbove : rows.boxesBelow, col: column * 2 } },
  )
  const listed = holder(
    `Causes: ${key}`,
    {
      cell: { row: above ? rows.causesAbove : rows.causesBelow, col: column * 2 + 1 },
      layout: { mode: "column", gap: "{space.100}", padding: none, align: "top-left" },
    },
    causes.map((cause, at) =>
      said.length === 0
        ? kit.part("label", {
            name: `Cause: ${key}: ${causeKeys[at]!}`,
            text: cause,
            size: "caption",
            emphasis: "muted",
          })
        : kit.part("list-item", {
            name: `Cause: ${key}: ${causeKeys[at]!}`,
            text: cause,
            size: "caption",
            marker,
            startAt: at + 1,
          }),
    ),
    "hug",
  )
  const line = kit.part("branch", {
    route: "straight",
    name: `Bone: ${key}`,
    from: `Category: ${key}`,
    to: `Joint ${String(column + 1)}`,
    fromSite: above ? "b" : "t",
    toSite: "c",
  })
  return [box, listed, line]
}

export const fishbone = defineBlock({
  name: "fishbone",
  need: "explain",
  purpose: "Sort the possible causes of a problem.",
  guidance:
    "State the effect with its number in the head. Give three to six categories, each with up to four possible causes, one per line; a category with no cause found says so. Say whether the causes are still to be tested in note. To argue which causes produced a result, use cause and effect.",
  layout: "graph",
  minimum: { w: "{sizing.fishbone.minimum.w}" },
  props: {
    effect: text("Why did 18% of online orders ship late in Q3?"),
    categories: items(
      ["name", "causes"],
      [
        { name: "People", causes: "Too few night-shift pickers\nUntrained new starters" },
        { name: "Process", causes: "Next-day wait after 6 pm\nManual checks on large orders" },
        { name: "Systems", causes: "Four-hour lag in stock counts\nLabel printer outages" },
        { name: "Carriers", causes: "Missed collection slots\nFull rural routes" },
      ],
      { min: rules.fewest, max: rules.most },
      [],
      "With two categories, argue from the causes to the result with a cause and effect block; past six, merge neighbouring categories or split the effect into two diagrams",
    ),
    note: text("Possible causes, untested"),
    marker: itemOrder(),
  },
  variants: [],
  build: ({ effect, categories, note, marker }, kit) => {
    if (effect.trim() === "")
      throw new BlockPropertyError("effect", "fishbone: state the effect in the head, with its number")
    const given = checked(categories)
    const keys = keysOf(given.map(({ name }) => name))
    const across = Math.ceil(given.length / 2)
    const head = across * 2
    const joints = Array.from({ length: across }, (_, column) =>
      holder(
        `Spine ${String(column + 1)}`,
        {
          cell: { row: rows.spine, col: column * 2 },
          layout: { mode: "row", gap: 0, padding: none, align: "center-right" },
        },
        [
          ...(column === 0 ? [anchor("Tail"), holder("Spine start", {}, [])] : []),
          anchor(`Joint ${String(column + 1)}`),
        ],
      ),
    )
    return {
      type: "frame",
      name: "Fishbone",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: {
          mode: "grid",
          columns: [
            ...Array.from(
              { length: across },
              () =>
                [{ fr: "{layout.region.fishbone.boneShare}" }, { fr: "{layout.region.fishbone.causeShare}" }] as const,
            ).flat(),
            { fr: "{layout.region.fishbone.headShare}" },
          ],
          rows: ["hug", "hug", "hug", "hug", "hug"],
          gap: "{gap.related}",
          padding: none,
        },
      },
      children: [
        ...joints,
        ...given.flatMap((category, at) =>
          bone(kit, category, keys[at]!, at < across ? at : at - across, at < across, marker),
        ),
        kit.part(
          "node",
          { name: "Effect", text: effect, size: "detail", emphasis: "emphasised" },
          { sizing: { w: "fill", h: "hug" }, cell: { row: rows.spine, col: head } },
        ),
        ...(note.trim() === ""
          ? []
          : [
              holder(
                "Note",
                {
                  cell: { row: rows.causesBelow, col: head },
                  layout: { mode: "column", gap: 0, padding: none, align: "top-left" },
                },
                [kit.part("label", { name: "Note words", text: note, size: "caption", emphasis: "muted" })],
              ),
            ]),
        kit.part("arrow", { name: "Spine", from: "Tail", to: "Effect" }),
      ],
    }
  },
})
