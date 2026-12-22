import { advise, BlockPropertyError, filled, gridMost, items, keysOf, counts, text } from "../../../tree/index.js"
import { type Child, columnFrame, originBox, rowFrame } from "../../../tree/index.js"
import { titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { gridOf, ruledRows, underRule } from "../../../families/tables/index.js"

const rules = counts({ fewest: 3 })
const band = "{space.150}"
const gutter = "{space.200}"
const columns = ["Rank", "Name", "Value", "Change"] as const
const moved = /^([+\-−])?\s*(\d+)$/u
const fresh = /^new$/iu
const marks = { up: "▲", down: "▼", flat: "▶" } as const
const figure = /-?\d[\d,]*(?:\.\d+)?/u

const amountOf = (value: string) => {
  const found = figure.exec(value.replace("−", "-"))?.[0]
  return found === undefined ? undefined : Number(found.replaceAll(",", ""))
}

function ranksOf(values: readonly (number | undefined)[]): readonly number[] {
  return values.map((value, at) => {
    const first = values.findIndex((other) => other !== undefined && other === value)
    return (first >= 0 && first < at ? first : at) + 1
  })
}

function ordered(values: readonly (number | undefined)[]): boolean {
  const known = values.filter((value) => value !== undefined)
  return (
    known.every((value, at) => at === 0 || value <= known[at - 1]!) ||
    known.every((value, at) => at === 0 || value >= known[at - 1]!)
  )
}

export const rankingTable = defineBlock({
  name: "ranking-table",
  evidence: ["One measure for named groups"],
  purpose: "Show a league table and who moved.",
  guidance:
    "Items in rank order, first place first, each with the value its rank rests on and its change in places since the previous edition: +3 for up three, −2 for down two, 0 for no change, new for an item not ranked before. Name the measure with its unit in measure and the edition the change counts from in change. Equal values share a rank and skip the next (3, 3, 5). A missing value reads as a dash and keeps its row. With no earlier edition use the ranked list; for ranks over three or more periods use the bump chart.",
  layout: "grid",
  minimum: {
    regular: { w: "{sizing.rankingTable.minimum.regular.w}" },
    compact: { w: "{sizing.rankingTable.minimum.w}" },
  },
  forms: ["regular", "compact"],
  props: {
    title: text("", titleMeaning),
    name: filled("Store", "the heading of the names column"),
    measure: filled("Net sales 2025, £M", "the measure the rank rests on, with its unit"),
    change: filled("Places since 2024", "the heading of the change column, naming the edition it counts from"),
    items: items(
      ["name", "value", "change"],
      [
        { name: "Leeds Briggate", value: "48.2", change: "+2" },
        { name: "Manchester Arndale", value: "45.9", change: "0" },
        { name: "Birmingham Bullring", value: "41.3", change: "−2" },
        { name: "Glasgow Buchanan", value: "38.7", change: "+1" },
        { name: "Bristol Cabot", value: "36.0", change: "new" },
        { name: "Liverpool One", value: "33.4", change: "−2" },
        { name: "Cardiff Queen Street", value: "29.8", change: "0" },
        { name: "Edinburgh Princes", value: "27.1", change: "+1" },
      ],
      { min: 1, max: gridMost.rows, best: "3 to 10" },
    ),
  },
  variants: [],
  build: ({ title, name, measure, change: since, items: ranked }, kit, form) => {
    const block = "ranking-table"
    const bare = ranked.findIndex(({ name: item, value }) => item.trim() === "" || value.trim() === "")
    if (bare >= 0)
      throw new BlockPropertyError(
        "items",
        `${block}: give item ${String(bare + 1)} its name and its ${measure}; a ranking places only items it can compare.`,
      )
    const values = ranked.map(({ value }) => amountOf(value))
    if (!ordered(values))
      throw new BlockPropertyError(
        "items",
        `${block}: list the items in rank order by ${measure}, first place first, so the values run one way.`,
      )
    const odd = ranked.find(({ change }) => !moved.test(change.trim()) && !fresh.test(change.trim()))
    if (odd !== undefined)
      throw new BlockPropertyError(
        "items",
        `${block}: ${JSON.stringify(odd.name)} gives the change ${JSON.stringify(odd.change)}. Write places moved as +3, −2 or 0, or new for an item not ranked before.`,
      )
    if (ranked.length < rules.fewest)
      advise(
        "items",
        "block-count",
        `${String(ranked.length)} ranked ${ranked.length === 1 ? "item makes" : "items make"} a thin league table; it reads best with three or more. Add the items they are ranked among.`,
      )
    const ranks = ranksOf(values)
    const keys = keysOf(
      ranked.map(({ name: item }) => item),
      (at) => `Row ${String(at + 1)}`,
      ["Header"],
    )
    const aligns = { Rank: "left", Name: "left", Value: "right", Change: "left" } as const
    const holder = (column: (typeof columns)[number], kind: "head" | "body", children: readonly Child[]) =>
      rowFrame(
        column,
        {
          cell: { row: 0, col: columns.indexOf(column) },
          ...(column === "Rank"
            ? { box: originBox("{sizing.rank}", 0), sizing: { w: "fixed", h: "fill" } }
            : { sizing: { w: "fill", h: "fill" } }),
          padding: { t: kind === "head" ? gutter : band, r: gutter, b: band, l: column === "Change" ? gutter : 0 },
          align: `${kind === "head" ? "bottom" : "top"}-${aligns[column]}`,
        },
        children,
      )
    const heading = (column: (typeof columns)[number], said: string) =>
      holder(column, "head", [
        kit.part("label", { name: "Name", text: said, size: "small", align: aligns[column], emphasis: "muted" }),
      ])
    const changeOf = (said: string): Child => {
      const words = said.trim()
      if (fresh.test(words))
        return kit.part("delta", { name: "Moved", wording: "New", emphasis: "emphasised", treatment: "table" })
      const [, sign = "", places = "0"] = moved.exec(words) ?? []
      const mark = places === "0" ? marks.flat : sign === "+" ? marks.up : marks.down
      return kit.part("delta", { name: "Moved", wording: `${mark} ${places}`, treatment: "table" })
    }
    const row = ({ name: item, value, change }: (typeof ranked)[number], at: number): readonly Child[] => [
      holder("Rank", "body", [kit.part("marker-number", { name: "Rank", number: ranks[at], treatment: "rank" })]),
      holder("Name", "body", [kit.part("cell", { name: "Name", text: item })]),
      holder("Value", "body", [kit.part("value-label", { name: "Value", text: value, align: "right", table: "body" })]),
      holder("Change", "body", [changeOf(change)]),
    ]
    const compact = form === "compact"
    const grid = gridOf(
      [
        "hug",
        { fr: compact ? "{layout.region.rankingTable.compact.nameShare}" : "{layout.region.rankingTable.nameShare}" },
        { fr: 1 },
        {
          fr: compact ? "{layout.region.rankingTable.compact.changeShare}" : "{layout.region.rankingTable.changeShare}",
        },
      ],
      0,
      underRule,
    )
    const rows = ruledRows(kit, {
      header: [heading("Rank", "Rank"), heading("Name", name), heading("Value", measure), heading("Change", since)],
      body: ranked.map(row),
      rowNames: keys.map((key) => `Item: ${key}`),
      total: false,
      grid,
    })
    return columnFrame(
      "Ranking table",
      {
        box: originBox(compact ? "{layout.region.body.w}" : "{layout.region.rankingTable.w}", 0),
        sizing: { w: "fixed", h: "hug" },
      },
      [
        ...(title.trim() === ""
          ? []
          : [
              columnFrame(
                "Heading",
                { sizing: { w: "fill", h: "hug" }, padding: { t: 0, r: 0, b: "{gap.group}", l: 0 } },
                [kit.part("header", { name: "Title", text: title, size: "small" })],
              ),
            ]),
        ...rows,
      ],
    )
  },
  advice: "Show a stated top ten and give the field's size in the measure, such as Top 10 of 48 stores.",
})
