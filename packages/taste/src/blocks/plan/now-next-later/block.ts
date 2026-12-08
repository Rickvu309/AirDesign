import {
  itemOrder,
  type ListMarker,
  BlockPropertyError,
  type Item,
  items,
  names,
  keysOf,
  counts,
} from "../../../block-props.js"
import { type Child, type LayoutFrame, columnFrame, originBox, rowFrame } from "../../../block-tree.js"
import type { Kit } from "../../../parts/define-part.js"
import { defineBlock } from "../../define-block.js"

type Priority = Item<"horizon" | "outcome" | "team" | "date">

const rules = counts({ mostPerHorizon: 5 })
const datePattern =
  /\b(19|20)\d{2}\b|\b[qh][1-4]\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\bweek\b|\bmonth\b/i
const quoted = (said: string) => JSON.stringify(said)

function itemFrame(
  { outcome, team, date }: Priority,
  key: string,
  number: number,
  kit: Kit,
  marker: ListMarker,
): LayoutFrame {
  return columnFrame(`Item: ${key}`, { sizing: { w: "fill", h: "hug" }, gap: "{space.100}" }, [
    kit.part("list-item", {
      name: "Outcome",
      text: outcome,
      marker,
      startAt: number,
      size: "small",
      lastWords: "together",
    }),
    rowFrame("Tags", { sizing: { w: "fill", h: "hug" }, gap: "{space.100}", align: "center-left", wrap: true }, [
      kit.part("tag", { name: "Team", text: team }),
      ...(date.trim() === "" ? [] : [kit.part("tag", { name: "Date", text: date, emphasis: "emphasised" })]),
    ]),
  ])
}

function columnsOf(horizons: readonly string[], given: readonly Priority[]) {
  const dated = horizons.find((horizon) => datePattern.test(horizon))
  if (dated !== undefined)
    throw new BlockPropertyError(
      "horizons",
      `now-next-later: ${quoted(dated)} reads as a date; name the columns for horizons, such as Now, Next and Later.`,
    )
  const empty = given.find(({ outcome }) => outcome.trim() === "")
  if (empty !== undefined)
    throw new BlockPropertyError("items", "now-next-later: write an outcome for every item, not an empty one.")
  const unowned = given.find(({ team }) => team.trim() === "")
  if (unowned !== undefined)
    throw new BlockPropertyError(
      "items",
      `now-next-later: ${quoted(unowned.outcome)} names no team; name the team that owns the outcome.`,
    )
  const promises = given.filter(({ date }) => date.trim() !== "").length
  if (promises * 2 > given.length)
    throw new BlockPropertyError(
      "items",
      `now-next-later: ${String(promises)} of ${String(given.length)} items carry a date, so this is a schedule, not a set of horizons; use the roadmap or milestones block, and keep a date here only where it is committed.`,
    )
  const stray = given.find(({ horizon }) => !horizons.includes(horizon))
  if (stray !== undefined)
    throw new BlockPropertyError(
      "items",
      `now-next-later: ${quoted(stray.outcome)} names the horizon ${quoted(stray.horizon)}; give one of ${horizons.map(quoted).join(", ")}`,
    )
  const columns = horizons.map((horizon) => ({
    horizon,
    priorities: given.filter((item) => item.horizon === horizon),
  }))
  const full = columns.find(({ priorities }) => priorities.length > rules.mostPerHorizon)
  if (full !== undefined)
    throw new BlockPropertyError(
      "items",
      `now-next-later: the horizon ${quoted(full.horizon)} holds ${String(full.priorities.length)} items; show at most five and group the rest into themes.`,
    )
  return columns
}

export const nowNextLater = defineBlock({
  name: "now-next-later",
  need: "plan",
  evidence: ["Near-term actions or relative horizons"],
  purpose: "Show priorities by time horizon.",
  guidance:
    "Name the columns for horizons, nearest first (Now, Next, Later), never for dates. Write each item as an outcome or a problem to solve, not a task, with the team that owns it, most important first. Keep Now the most specific and Later the broadest, at most five items a column, and split an item that runs past three lines. Give a date only where it is committed; it prints as a tag.",
  layout: "grid",
  minimum: { w: "{sizing.nowNextLater.minimum.w}" },
  props: {
    horizons: names(["Now", "Next", "Later"], { min: 2, max: 3 }, "different horizon names, the nearest first"),
    items: items(
      ["horizon", "outcome", "team", "date"],
      [
        { horizon: "Now", outcome: "40 Benelux stores opened", team: "Stores", date: "" },
        { horizon: "Now", outcome: "Nordic margin held at plan", team: "Commercial", date: "" },
        { horizon: "Now", outcome: "Staff covered every peak shift", team: "People", date: "" },
        { horizon: "Next", outcome: "German online sales started", team: "Commercial", date: "" },
        { horizon: "Next", outcome: "Online orders doubled in Benelux", team: "Digital", date: "" },
        { horizon: "Later", outcome: "Germany opened at Nordic margins", team: "Stores", date: "" },
      ],
      { min: 1, max: 15 },
    ),
    marker: itemOrder("number"),
  },
  variants: [],
  build: ({ horizons, items: given, marker }, kit) => {
    const horizonKeys = keysOf(horizons)
    const outcomeKeys = keysOf(given.map(({ outcome }) => outcome))
    const keyOf = new Map(given.map((item, at) => [item, outcomeKeys[at]!]))
    let number = 0
    const columns = columnsOf(horizons, given).map(({ horizon, priorities }, at): Child => {
      const inside: readonly Child[] =
        priorities.length === 0
          ? [kit.part("note", { name: "Empty", text: "Nothing planned yet", emphasis: "muted" })]
          : priorities.map((priority) => itemFrame(priority, keyOf.get(priority)!, (number += 1), kit, marker))
      return kit.part(
        "titled-box",
        { name: `Horizon: ${horizonKeys[at]!}`, title: horizon },
        {
          sizing: { w: "fill", h: "fill" },
          children: [columnFrame("Priorities", { sizing: { w: "fill", h: "hug" }, gap: "{gap.group}" }, inside)],
        },
      )
    })
    return rowFrame(
      "Now next later",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.section}" },
      columns,
    )
  },
  advice: "Group the fullest horizon's items into fewer outcomes.",
})
