import { BlockPropertyError, type Item, items, keysOf, list, text, counts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { type CardRow, cardColumns } from "./card-columns.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ fewest: 2, most: 3, aspects: 5 })
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const none = "None"
const quoted = (said: string) => JSON.stringify(said)

type Generation = Item<"name" | "date" | "change">

function headOf(kit: Kit, { name, date }: Generation, now: boolean): readonly Child[] {
  return [
    {
      type: "frame",
      name: "Title",
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "row", gap: "{space.150}", padding: flat, align: "center-left", wrap: true },
      },
      children: [
        kit.part("header", { name: "Name", text: name, size: "small" }, { sizing: { w: "hug", h: "hug" } }),
        ...(now ? [kit.part("tag", { name: "Now", text: "Current", emphasis: "emphasised" })] : []),
      ],
    },
    kit.part("label", { name: "Date", text: date, size: "small", emphasis: "muted" }),
  ]
}

export const thenAndNow = defineBlock({
  name: "then-and-now",
  need: "compare",
  purpose: "Show how one subject evolved to today.",
  guidance:
    "Two or three generations of the same subject, the earliest first and today's last, each with its name and its date or period. Give each aspect a row with one text per generation, in the generations' order, so every point has its counterpart; an empty text reads None. Give each later generation its change, what changed since the one before, in one line; the block writes it under that generation, with an arrow between neighbours. A planned future state goes to before and after; dated eras beyond three go to the timeline.",
  layout: "grid",
  minimum: { w: "{sizing.thenAndNow.minimum.w}" },
  props: {
    generations: items(
      ["name", "date", "change"],
      [
        { name: "Sensor 1", date: "Launched 2015", change: "" },
        { name: "Sensor 2", date: "Launched 2019", change: "Finger pricks ended" },
        { name: "Sensor 3", date: "Launched 2024", change: "Days of wear rose by half" },
      ],
      { min: rules.fewest, max: rules.most },
    ),
    aspects: list(
      list(text(""), [], rules.most),
      [
        ["7 days of wear", "10 days of wear", "15 days of wear"],
        ["Finger-prick calibration", "Factory calibration", "Factory calibration"],
        ["Handheld reader", "Phone app", "Phone app or watch"],
        ["12-hour warm-up", "1-hour warm-up", "30-minute warm-up"],
      ],
      rules.aspects,
      "a list of up to five aspects, each a list with one text per generation in order",
    ),
  },
  variants: [],
  build: ({ generations, aspects }, kit) => {
    const short = aspects.findIndex((aspect) => aspect.length !== generations.length)
    if (short >= 0)
      throw new BlockPropertyError(
        "aspects",
        `then-and-now: aspect ${String(short + 1)} gives ${String(aspects[short]!.length)} texts for ${String(generations.length)} generations. Give one text per generation, in order, and write None where a generation lacks it.`,
      )
    const undated = generations.find(({ date }) => date.trim() === "")
    if (undated !== undefined)
      throw new BlockPropertyError(
        "generations",
        `then-and-now: ${quoted(undated.name)} has no date. Date every generation, such as "Launched 2019".`,
      )
    const keys = keysOf(
      generations.map(({ name }) => name),
      (at) => `Generation ${String(at + 1)}`,
    )
    const aspectKeys = keysOf(
      aspects.map((aspect) => aspect[0] ?? ""),
      (at) => `Aspect ${String(at + 1)}`,
    )
    const rows: readonly CardRow[] = [
      {
        name: "Head",
        cells: generations.map((generation, at) => headOf(kit, generation, at === generations.length - 1)),
      },
      ...aspects.map((aspect, row) => ({
        name: `Aspect: ${aspectKeys[row]!}`,
        close: row > 0,
        cells: aspect.map((words) => [kit.part("cell", { name: "Words", text: words.trim() === "" ? none : words })]),
      })),
      ...(generations.every(({ change }) => change.trim() === "")
        ? []
        : [
            {
              name: "Change",
              cells: generations.map(({ change }) =>
                change.trim() === ""
                  ? []
                  : [
                      kit.part("label", { name: "Changed", text: "What changed", size: "small", emphasis: "muted" }),
                      kit.part("cell", { name: "Words", text: change, weight: "bold" }),
                    ],
              ),
            },
          ]),
    ]
    return cardColumns(kit, {
      name: "Then and now",
      keys,
      rows,
      gutter: kit.number("{layout.region.thenAndNow.gutterShare}"),
      joined: true,
    })
  },
  advice: "Keep the aspects that changed, or set them as shared rows across the generations on a table.",
})
