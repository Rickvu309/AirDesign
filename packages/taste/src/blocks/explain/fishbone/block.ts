import {
  pastMost,
  advise,
  itemOrder,
  type ListMarker,
  BlockPropertyError,
  type Item,
  items,
  keysOf,
  text,
  counts,
  quote,
} from "../../../tree/index.js"
import { type Child, columnFrame, gridFrame, noPadding, originBox, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ fewest: 3, most: 6, causes: 4 })
const minimumWidth = "{sizing.fishbone.minimum.w}"

type Category = Item<"name" | "causes">
const noneFound = "None found"
const rows = counts({ above: 0, spine: 2, note: 3, below: 4 })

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
    if (named.indexOf(name) !== at) refuse(`two categories are named ${quote(name)}; give each bone its own category`)
  })
  if (categories.length < rules.fewest)
    advise(
      "categories",
      "block-count",
      `${String(categories.length)} categories make a thin fishbone; it reads best with ${String(rules.fewest)} to ${String(rules.most)}. Add a category, or argue from the causes to the result with a cause and effect block.`,
    )
  pastMost("categories", categories.length, rules.most, {
    things: "categories",
    reads: "a fishbone",
    fix: "Merge neighbouring categories, or split the effect into two diagrams.",
  })
  for (const category of categories)
    pastMost("categories", causesOf(category).length, rules.causes, {
      things: `causes in ${quote(category.name)}`,
      reads: "a category",
      fix: "Keep the ones that matter most and move the rest to a note or a table.",
    })
  return categories
}

const anchor = (name: string) => rowFrame(name, { sizing: { w: "hug", h: "hug" } }, [])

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
  const group = `Group: ${key}`
  const listed = columnFrame(
    `Causes: ${key}`,
    {
      sizing: { w: "fill", h: "hug" },
      gap: said.length >= rules.causes ? "{space.050}" : "{space.100}",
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
  )
  const box = columnFrame(
    group,
    {
      cell: { row: above ? rows.above : rows.below, col: column * 2 },
      sizing: { w: "fill", h: "fill" },
      gap: "{gap.related}",
      align: above ? "bottom-left" : "top-left",
    },
    [
      kit.part(
        "node",
        { name: `Category: ${key}`, text: category.name, size: "detail" },
        { sizing: { w: "fill", h: "hug" } },
      ),
      rowFrame(
        `Cause inset: ${key}`,
        { sizing: { w: "fill", h: "hug" }, padding: { ...noPadding, l: "{part.node.inset.detail}" } },
        [listed],
      ),
    ],
  )
  const line = kit.part("branch", {
    route: "straight",
    name: `Bone: ${key}`,
    from: group,
    to: `Joint ${String(column + 1)}`,
    fromSite: above ? "b" : "t",
    toSite: "c",
  })
  return [box, line]
}

export const fishbone = defineBlock({
  name: "fishbone",
  evidence: ["A result and its measured or possible drivers"],
  purpose: "Sort the possible causes of a problem.",
  guidance:
    "State the effect with its number in the head. Give three to six categories, each with up to four possible causes, one per line; a category with no cause found says so. Say whether the causes are still to be tested in note. To argue which causes produced a result, use cause and effect.",
  layout: "graph",
  minimum: { w: minimumWidth },
  fitWidth: true,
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
      { min: rules.fewest, max: rules.most, deferMax: true, least: 2 },
      [],
      "With two categories, argue from the causes to the result with a cause and effect block; past six, merge neighbouring categories or split the effect into two diagrams",
    ),
    note: text("Possible causes, untested"),
    marker: itemOrder(),
  },
  variants: [],
  build: ({ effect, categories, note, marker }, kit, _form, width) => {
    if (effect.trim() === "")
      throw new BlockPropertyError("effect", "fishbone: state the effect in the head, with its number")
    const given = checked(categories)
    const keys = keysOf(given.map(({ name }) => name))
    const across = Math.ceil(given.length / 2)
    const head = across * 2
    const room = width ?? kit.number("{layout.region.body.w}")
    const compact =
      room < kit.number("{layout.region.fishbone.compactBelow}") ||
      given.some((category) => causesOf(category).length >= rules.causes)
    const ribRoom = compact ? 0 : kit.number("{layout.region.fishbone.ribRoom}")
    const joints = Array.from({ length: across }, (_, column) =>
      rowFrame(
        `Spine ${String(column + 1)}`,
        {
          sizing: { w: "fill", h: "fill" },
          cell: { row: rows.spine, col: column * 2 },
          align: "center-right",
        },
        [
          ...(column === 0 ? [anchor("Tail"), rowFrame("Spine start", { sizing: { w: "fill", h: "fill" } }, [])] : []),
          anchor(`Joint ${String(column + 1)}`),
        ],
      ),
    )
    return gridFrame(
      "Fishbone",
      {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        columns: [
          ...Array.from(
            { length: across },
            () =>
              [{ fr: "{layout.region.fishbone.boneShare}" }, { fr: "{layout.region.fishbone.causeShare}" }] as const,
          ).flat(),
          { fr: "{layout.region.fishbone.headShare}" },
        ],
        rows: ["hug", { px: ribRoom }, "hug", "hug", "hug"],
        gap: compact ? "{space.050}" : "{gap.related}",
      },
      [
        ...joints,
        ...given.flatMap((category, at) =>
          bone(kit, category, keys[at]!, at < across ? at : at - across, at < across, marker),
        ),
        kit.part(
          "node",
          { name: "Effect", text: effect, size: "detail", tone: "soft" },
          { sizing: { w: "fill", h: "hug" }, cell: { row: rows.spine, col: head } },
        ),
        columnFrame(
          "Note",
          {
            cell: { row: rows.note, col: head },
            sizing: { w: "fill", h: "hug", minH: ribRoom },
          },
          note.trim() === ""
            ? []
            : [kit.part("label", { name: "Note words", text: note, size: "caption", emphasis: "muted" })],
        ),
        kit.part("arrow", { name: "Spine", from: "Tail", to: "Effect" }),
      ],
    )
  },
})
