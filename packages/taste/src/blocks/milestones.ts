import { BlockPropertyError, blockRules, type Emphasis, focusIn, type Item, items, text } from "../block-props.js"
import type { Child, LayoutFrame, LayoutProps } from "../block-tree.js"
import { reached } from "../parts/milestone.js"
import { defineBlock } from "./definition.js"

const rules = blockRules({ year: 12, quarter: 3, sideReach: 4, percent: 100, leastColumn: 0.01 })
const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const monthPattern = /^(\d{4})-(0[1-9]|1[0-2])$/
const quarterPattern = /^(\d{4})-Q([1-4])$/
const none = { t: 0, r: 0, b: 0, l: 0 } as const
const unknownDate = "Date to be confirmed"

type Milestone = Item<"date" | "label" | "state">
type Span = { readonly from: number; readonly to: number }
type Cell = (span: Span) => NonNullable<LayoutProps["cell"]>
type Mark = {
  readonly at: number
  readonly point: number
  readonly words: string
  readonly label: string
  readonly state: (typeof reached)[number]
}
type Room = { readonly at: number; readonly room: Span; readonly align: "left" | "center" | "right" }

const named = (words: string) => JSON.stringify(words)

function dateOf(date: string, label: string): { readonly at: number; readonly words: string } | undefined {
  const given = date.trim()
  if (given === "") return undefined
  const month = monthPattern.exec(given)
  if (month !== null) {
    const index = Number(month[2]) - 1
    return { at: Number(month[1]) * rules.year + index, words: `${monthNames[index]!} ${month[1]!}` }
  }
  const quarter = quarterPattern.exec(given)
  if (quarter !== null) {
    const middle = (Number(quarter[2]) - 1) * rules.quarter + 1
    return { at: Number(quarter[1]) * rules.year + middle, words: `Q${quarter[2]!} ${quarter[1]!}` }
  }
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
  return given.map((milestone, at) => ({
    at: at + 1,
    point: points[at]! - first.point,
    words: milestone.dated?.words ?? unknownDate,
    label: milestone.label,
    state: stateOf(milestone),
  }))
}

function roomsOf(marks: readonly Mark[], span: number): readonly Room[] {
  return marks.map((mark, index) => {
    const before = marks[index - 1]
    const after = marks[index + 1]
    const left = before === undefined ? mark.point : (mark.point - before.point) / 2
    const right = after === undefined ? span - mark.point : (after.point - mark.point) / 2
    if (left === 0) return { at: mark.at, room: { from: mark.point, to: mark.point + right }, align: "left" }
    if (right === 0) return { at: mark.at, room: { from: mark.point - left, to: mark.point }, align: "right" }
    const reach = Math.min(left, right)
    return { at: mark.at, room: { from: mark.point - reach, to: mark.point + reach }, align: "center" }
  })
}

function roomGrid(
  name: string,
  rooms: readonly Room[],
  span: number,
  fill: (cell: Cell) => readonly Child[],
): LayoutFrame {
  const edges = [...new Set([0, span, ...rooms.flatMap(({ room }) => [room.from, room.to])])].toSorted((a, b) => a - b)
  const cell: Cell = ({ from, to }) => ({
    row: 0,
    col: edges.indexOf(from),
    colSpan: edges.indexOf(to) - edges.indexOf(from),
  })
  return {
    type: "frame",
    name,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: {
        mode: "grid",
        columns: edges
          .slice(1)
          .map((edge, at) => ({ fr: Math.max(rules.leastColumn, ((edge - edges[at]!) / span) * rules.percent) })),
        rows: ["hug"],
        gap: 0,
        padding: none,
      },
    },
    children: fill(cell),
  }
}

const lightOf = (focus: string, label: string): Emphasis =>
  focus === "" ? "default" : label === focus ? "emphasised" : "muted"

const gutter = "{space.150}" as const

const insetOf = ({ align }: Room) => ({
  t: 0,
  r: align === "right" ? 0 : gutter,
  b: 0,
  l: align === "left" ? 0 : gutter,
})

export const milestones = defineBlock({
  name: "milestones",
  need: "plan",
  purpose: "Show the key dates of a plan on one track.",
  guidance:
    "Name up to twelve dates the audience must know, in date order; the rest belong on a roadmap or a backup slide. Date each one by month as YYYY-MM or by quarter as YYYY-QN, and leave the date empty while it is still open. Mark the milestones already met as done, so the planned ones stand apart. Set focus to the milestone the title is about.",
  layout: "sequence",
  minimum: blockRules({ w: 1168 }),
  props: {
    milestones: items(
      ["date", "label", "state"],
      [
        { date: "2026-11", label: "Board approves the plan", state: "done" },
        { date: "2027-03", label: "First Nordic store opens", state: "planned" },
        { date: "2027-06", label: "Pilot review", state: "planned" },
        { date: "2027-09", label: "40 stores open in Benelux", state: "planned" },
        { date: "2027-12", label: "Board decides on Germany", state: "planned" },
        { date: "2028-06", label: "First German store opens", state: "planned" },
      ],
      { min: 2, max: 12 },
    ),
    focus: text("", 'text matching the milestone the title is about, or "" to light every milestone'),
  },
  variants: [],
  build: ({ milestones: given, focus }, kit) => {
    focusIn(
      "milestones",
      focus,
      given.map(({ label }) => label),
    )
    const marks = marksOf(given)
    const span = marks.at(-1)!.point
    const narrowest = Math.min(...marks.slice(1).map((mark, at) => mark.point - marks[at]!.point))
    const twoSided = narrowest * rules.sideReach < span
    const mixed = reached.every((state) => marks.some((mark) => mark.state === state))
    const below = (index: number) => twoSided && index % 2 === 1

    const wordsRow = (name: string, own: readonly Mark[], under: boolean): readonly LayoutFrame[] => {
      if (own.length === 0) return []
      const rooms = roomsOf(own, span)
      return [
        roomGrid(name, rooms, span, (cell) =>
          rooms.map((room): LayoutFrame => {
            const mark = own.find(({ at }) => at === room.at)!
            const light = lightOf(focus, mark.label)
            const words = [
              kit.part("label", {
                name: `Name ${String(mark.at)}`,
                text: mark.label,
                align: room.align,
                emphasis: light,
              }),
              kit.part("label", {
                name: `Date ${String(mark.at)}`,
                text: mark.words,
                size: "caption",
                align: room.align,
                emphasis: light === "default" ? "muted" : light,
              }),
            ]
            return {
              type: "frame",
              name: `Words ${String(mark.at)}`,
              props: {
                cell: cell(room.room),
                sizing: { w: "fill", h: under ? "hug" : "fill" },
                layout: {
                  mode: "column",
                  gap: "{space.050}",
                  padding: insetOf(room),
                  align: under ? "top-left" : "bottom-left",
                },
              },
              children: under ? words.toReversed() : words,
            }
          }),
        ),
      ]
    }

    const places = roomsOf(marks, span)
    const markers = roomGrid("Markers", places, span, (cell) => [
      {
        type: "frame",
        name: "Rail",
        props: {
          cell: cell({ from: 0, to: span }),
          sizing: { w: "fill", h: "fill" },
          layout: { mode: "column", gap: 0, padding: none, align: "center-left" },
        },
        children: [kit.part("track")],
      },
      ...places.map((place): LayoutFrame => {
        const mark = marks[place.at - 1]!
        return {
          type: "frame",
          name: `Point ${String(mark.at)}`,
          props: {
            cell: cell(place.room),
            sizing: { w: "fill", h: "fill" },
            layout: { mode: "row", gap: 0, padding: none, align: `center-${place.align}` },
          },
          children: [
            kit.part("milestone", {
              name: `Marker ${String(mark.at)}`,
              state: mixed ? mark.state : reached[0],
              emphasis: lightOf(focus, mark.label),
            }),
          ],
        }
      }),
    ])

    return {
      type: "frame",
      name: "Milestones",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{space.200}", padding: none, align: "top-left" },
      },
      children: [
        ...wordsRow(
          "Above",
          marks.filter((_, index) => !below(index)),
          false,
        ),
        markers,
        ...wordsRow(
          "Below",
          marks.filter((_, index) => below(index)),
          true,
        ),
      ],
    }
  },
})
