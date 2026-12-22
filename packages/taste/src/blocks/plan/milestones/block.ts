import {
  advise,
  BlockPropertyError,
  counts,
  type Emphasis,
  focusIn,
  type Item,
  items,
  text,
  keysOf,
} from "../../../tree/index.js"
import { type LayoutFrame, columnFrame, originBox, rowFrame } from "../../../tree/index.js"
import { reached } from "../../../parts/index.js"
import { titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { insetOf, monthOrQuarter, roomGrid, roomsOf } from "../../../families/time/index.js"
const milestoneRules = counts({ most: 12, listed: 20 })
const unknownDate = "Date to be confirmed"

type Milestone = Item<"date" | "label" | "state">
type Mark = {
  readonly key: string
  readonly point: number
  readonly words: string
  readonly label: string
  readonly state: (typeof reached)[number]
}

const named = (words: string) => JSON.stringify(words)

function dateOf(date: string, label: string): { readonly at: number; readonly words: string } | undefined {
  const given = date.trim()
  if (given === "") return undefined
  const dated = monthOrQuarter(given)
  if (dated !== undefined) return dated
  throw new BlockPropertyError(
    "milestones",
    `milestones: ${named(label)} is dated ${named(date)}; give a month such as 2027-03, a quarter such as 2027-Q3, or "" while the date is still to be confirmed`,
  )
}

function stateOf({ label, state }: Milestone): (typeof reached)[number] {
  const found = reached.find((each) => each === state)
  if (found === undefined)
    throw new BlockPropertyError(
      "milestones",
      `milestones: ${named(label)} has the state ${named(state)}; give done or planned`,
    )
  return found
}

function marksOf(milestones: readonly Milestone[]): readonly Mark[] {
  const given = milestones.map((milestone) => ({ ...milestone, dated: dateOf(milestone.date, milestone.label) }))
  const anchors = given.flatMap((milestone, at) =>
    milestone.dated === undefined ? [] : [{ at, point: milestone.dated.at }],
  )
  if (anchors.length < 2)
    throw new BlockPropertyError(
      "milestones",
      "milestones: give a date to at least two dated milestones, so the markers can sit in proportion to time; work whose dates are all open reads better as now next later",
    )
  for (const [index, anchor] of anchors.entries()) {
    const before = anchors[index - 1]
    if (before !== undefined && anchor.point <= before.point)
      throw new BlockPropertyError(
        "milestones",
        `milestones: ${named(given[anchor.at]!.label)} is dated ${named(given[anchor.at]!.date)}, which is not after ${named(given[before.at]!.date)}; list the milestones in date order, earliest first, with one milestone per date`,
      )
  }
  const first = anchors[0]!
  const last = anchors.at(-1)!
  const open = given.findIndex((milestone, at) => milestone.dated === undefined && (at < first.at || at > last.at))
  if (open !== -1)
    throw new BlockPropertyError(
      "milestones",
      `milestones: ${named(given[open]!.label)} has no date and no dated milestone on both sides of it; give it a quarter such as 2027-Q3, or list it between two dated milestones`,
    )
  const points: number[] = []
  for (const [index, anchor] of anchors.entries()) {
    points[anchor.at] = anchor.point
    const next = anchors[index + 1]
    if (next === undefined) continue
    const steps = next.at - anchor.at
    for (let step = 1; step < steps; step += 1)
      points[anchor.at + step] = anchor.point + ((next.point - anchor.point) * step) / steps
  }
  const keys = keysOf(given.map(({ label }) => label))
  return given.map((milestone, at) => ({
    key: keys[at]!,
    point: points[at]! - first.point,
    words: milestone.dated?.words ?? unknownDate,
    label: milestone.label,
    state: stateOf(milestone),
  }))
}

const lightOf = (focus: string, label: string): Emphasis =>
  focus === "" ? "default" : label === focus ? "emphasised" : "muted"

export const milestones = defineBlock({
  name: "milestones",
  evidence: ["Key dates, decisions or past events"],
  purpose: "Show the key dates of a plan on one track.",
  guidance:
    "Name up to twelve dates the audience must know, in date order; the rest belong on a roadmap or a backup slide. Date each one by month as YYYY-MM or by quarter as YYYY-QN, and leave the date empty while it is still open. Mark the milestones already met as done, so the planned ones stand apart. Set focus to the milestone the title is about.",
  layout: "sequence",
  minimum: { w: "{sizing.milestones.minimum.w}" },
  props: {
    title: text("", titleMeaning),
    milestones: items(
      ["date", "label", "state"],
      [
        { date: "2026-11", label: "Plan approved", state: "done" },
        { date: "2027-03", label: "First Nordic store opens", state: "planned" },
        { date: "2027-06", label: "Pilot review", state: "planned" },
        { date: "2027-09", label: "40 stores open in Benelux", state: "planned" },
        { date: "2027-12", label: "Board decides on Germany", state: "planned" },
        { date: "2028-06", label: "First German store opens", state: "planned" },
      ],
      { min: 2, max: milestoneRules.listed },
    ),
    focus: text("", 'text matching the milestone the title is about, or "" to light every milestone'),
  },
  variants: [],
  build: ({ title, milestones: given, focus }, kit) => {
    focusIn(
      "milestones",
      focus,
      given.map(({ label }) => label),
    )
    if (given.length > milestoneRules.most)
      advise(
        "milestones",
        "block-count",
        `${String(given.length)} milestones are more than the ${String(milestoneRules.most)} one track reads well with. Keep the dates the audience must know and move the rest to a roadmap or a backup slide.`,
      )
    const marks = marksOf(given)
    const span = marks.at(-1)!.point
    const narrowest = Math.min(...marks.slice(1).map((mark, at) => mark.point - marks[at]!.point))
    const twoSided = narrowest * kit.number("{layout.region.milestones.sideReachFactor}") < span
    const mixed = reached.every((state) => marks.some((mark) => mark.state === state))
    const below = (index: number) => twoSided && index % 2 === 1

    const wordsRow = (side: "above" | "below"): readonly LayoutFrame[] => {
      const under = side === "below"
      const own = marks.filter((_, index) => below(index) === under)
      if (own.length === 0) return []
      const rooms = roomsOf(own, span)
      return [
        roomGrid(under ? "Below" : "Above", rooms, span, kit, (cell) =>
          rooms.map((room, index): LayoutFrame => {
            const mark = own[index]!
            const light = lightOf(focus, mark.label)
            const words = [
              kit.part("label", {
                name: `Name: ${mark.key}`,
                text: mark.label,
                size: "body2",
                weight: "bold",
                align: room.align,
                emphasis: light,
              }),
              kit.part("caption", {
                name: `Date: ${mark.key}`,
                text: mark.words,
                align: room.align,
                emphasis: light === "default" ? "muted" : light,
              }),
            ]
            return columnFrame(
              `Words: ${mark.key}`,
              {
                cell: cell(room.room),
                sizing: { w: "fill", h: under ? "hug" : "fill" },
                gap: "{space.050}",
                padding: insetOf(room),
                align: under ? "top-left" : "bottom-left",
              },
              under ? words.toReversed() : words,
            )
          }),
        ),
      ]
    }

    const places = roomsOf(marks, span)
    const markers = roomGrid("Markers", places, span, kit, (cell) => [
      columnFrame(
        "Rail",
        { cell: cell({ from: 0, to: span }), sizing: { w: "fill", h: "fill" }, align: "center-left" },
        [kit.part("track")],
      ),
      ...places.map((place, index): LayoutFrame => {
        const mark = marks[index]!
        return rowFrame(
          `Point: ${mark.key}`,
          { cell: cell(place.room), sizing: { w: "fill", h: "fill" }, align: `center-${place.align}` },
          [
            kit.part("milestone", {
              name: `Marker: ${mark.key}`,
              state: mixed ? mark.state : reached[0],
              emphasis: lightOf(focus, mark.label),
            }),
          ],
        )
      }),
    ])

    return columnFrame(
      "Milestones",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{space.500}" },
      [
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title.trim() })]),
        columnFrame("Timeline", { sizing: { w: "fill", h: "hug" }, gap: "{space.250}" }, [
          ...wordsRow("above"),
          markers,
          ...wordsRow("below"),
        ]),
      ],
    )
  },
})
