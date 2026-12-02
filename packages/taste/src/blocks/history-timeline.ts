import { BlockPropertyError, blockRules, type Item, items, keysOf, text, counts } from "../block-props.js"
import { fixedFacts } from "../fixed-facts.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"
import { calendar, type Dated, insetOf, monthOrQuarter, type Room, roomGrid, roomsOf } from "./time-rooms.js"

const rules = blockRules({
  ...counts({ fewest: 3, most: 12 }),
  sideReach: 4,
  midYear: fixedFacts.monthsPerHalfYear,
  midDecade: fixedFacts.monthsPerHalfDecade,
})
const yearPattern = /^(\d{4})$/
const decadePattern = /^(\d{3}0)s$/
const none = { t: 0, r: 0, b: 0, l: 0 } as const
const formats = "a year such as 2018, a quarter such as 2018-Q2, a month such as 2018-03, or a decade such as 1990s"

type Event = Item<"date" | "event" | "change">
type Mark = {
  readonly key: string
  readonly point: number
  readonly date: string
  readonly event?: string
  readonly change?: string
}

const named = (words: string) => JSON.stringify(words)

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `history-timeline: ${note}`)
}

function periodOf(given: string): Dated | undefined {
  const year = yearPattern.exec(given)
  if (year !== null) return { at: Number(year[1]) * calendar.year + rules.midYear, words: year[1]! }
  const decade = decadePattern.exec(given)
  if (decade !== null) return { at: Number(decade[1]) * calendar.year + rules.midDecade, words: given }
  return monthOrQuarter(given)
}

function dateOf(field: string, date: string, what: string): Dated {
  const given = date.trim()
  return (
    periodOf(given) ??
    refuse(
      field,
      `${what} is dated ${named(date)}; give ${formats}. When the exact date is not known, give the period it falls in`,
    )
  )
}

function marksOf(events: readonly Event[], today: string): readonly Mark[] {
  if (events.length < rules.fewest)
    refuse("events", "two events make a before and after, or a statement that names the change, not a history")
  if (events.length > rules.most)
    refuse(
      "events",
      "twelve events is the cap; keep the twelve that explain the present and drop the rest, or group them into eras such as 1990s",
    )
  const present = dateOf("today", today, "today")
  const dated = events.map(({ date, event, change }, at) => {
    if (event.trim() === "") refuse("events", `name event ${String(at + 1)}`)
    if (change.trim() === "") refuse("events", `say what changed or was gained at ${named(event)}`)
    return { ...dateOf("events", date, named(event)), event, change }
  })
  for (const [at, each] of dated.entries()) {
    const before = dated[at - 1]
    if (before !== undefined && each.at <= before.at)
      refuse(
        "events",
        `${named(each.event)} is dated ${named(each.words)}, which is not after ${named(before.words)}; list the events in date order, earliest first, one event per date`,
      )
  }
  const last = dated.at(-1)!
  if (last.at >= present.at)
    refuse(
      "events",
      `${named(last.event)} is dated ${named(last.words)}, which is not before today, ${named(present.words)}; a history shows past events only, so use a timeline for past and planned events, or milestones for planned ones`,
    )
  const first = dated[0]!.at
  const keys = keysOf(dated.map(({ event }) => event))
  return [
    ...dated.map(({ at, words, event, change }, index) => ({
      key: keys[index]!,
      point: at - first,
      date: words,
      event,
      change,
    })),
    { key: "Today", point: present.at - first, date: present.words },
  ]
}

function wordsOf(kit: Kit, mark: Mark, room: Room, under: boolean): readonly Child[] {
  const date = kit.part("label", { name: `Date: ${mark.key}`, text: mark.date, size: "small", align: room.align })
  if (mark.event === undefined || mark.change === undefined) {
    const now = kit.part("header", { name: "Now: Today", text: "Today", size: "smaller", align: room.align })
    return under ? [date, now] : [now, date]
  }
  const said = [
    kit.part("header", { name: `Event: ${mark.key}`, text: mark.event, size: "smaller", align: room.align }),
    kit.part("caption", { name: `Change: ${mark.key}`, text: mark.change, align: room.align }),
  ]
  return under ? [date, ...said] : [...said, date]
}

export const historyTimeline = defineBlock({
  name: "history-timeline",
  need: "explain",
  purpose: "Show how we got here: past events on one line of dates that ends today.",
  guidance:
    "List three to twelve past events in date order, earliest first, each named in the same form, with what changed or was gained there. Date each one by year (2018), quarter (2018-Q2), month (2018-03) or decade (1990s); when the exact date is not known, give the period it falls in. Set today to the present year, quarter or month: the line runs to it, the events sit in proportion to elapsed time, and every event must come before it. Use a timeline for a mix of past and planned events, milestones for planned key dates, and a roadmap for work that overlaps in time.",
  layout: "sequence",
  minimum: blockRules({ w: 1120 }),
  props: {
    events: items(
      ["date", "event", "change"],
      [
        { date: "2012", event: "First store opens in Oslo", change: "Yearly sales reach $4M" },
        { date: "2015", event: "Online orders launch", change: "Online share reaches 6%" },
        { date: "2018", event: "Swedish stores open", change: "Store count reaches 40" },
        { date: "2020", event: "Home delivery starts in 20 cities", change: "Online share reaches 31%" },
        { date: "2023", event: "Loyalty app launches", change: "Members reach 1.2 million" },
      ],
      { min: 2, max: 13 },
    ),
    today: text("2026", "the present year, quarter or month, where the line ends"),
  },
  variants: [],
  build: ({ events, today }, kit) => {
    const marks = marksOf(events, today)
    const happened = marks.slice(0, -1)
    const span = marks.at(-1)!.point
    const narrowest = Math.min(...marks.slice(1).map((mark, at) => mark.point - marks[at]!.point))
    const twoSided = narrowest * rules.sideReach < span
    const below = (index: number) => twoSided && index % 2 === 1

    const wordsRow = (side: "above" | "below"): readonly LayoutFrame[] => {
      const under = side === "below"
      const own = marks.filter((_, index) => below(index) === under)
      if (own.length === 0) return []
      const rooms = roomsOf(own, span)
      return [
        roomGrid(under ? "Below" : "Above", rooms, span, (cell) =>
          rooms.map((room, index): LayoutFrame => ({
            type: "frame",
            name: `Words: ${own[index]!.key}`,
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
            children: wordsOf(kit, own[index]!, room, under),
          })),
        ),
      ]
    }

    const places = roomsOf(happened, span)
    const markers = roomGrid("Markers", places, span, (cell) => [
      {
        type: "frame",
        name: "Rail",
        props: {
          cell: cell({ from: 0, to: span }),
          sizing: { w: "fill", h: "fill" },
          layout: { mode: "column", gap: 0, padding: none, align: "center-left" },
        },
        children: [kit.part("time-axis", { name: "Axis" })],
      },
      ...places.map((place, index): LayoutFrame => ({
        type: "frame",
        name: `Point: ${happened[index]!.key}`,
        props: {
          cell: cell(place.room),
          sizing: { w: "fill", h: "fill" },
          layout: { mode: "row", gap: 0, padding: none, align: `center-${place.align}` },
        },
        children: [kit.part("milestone", { name: `Marker: ${happened[index]!.key}` })],
      })),
    ])

    return {
      type: "frame",
      name: "History timeline",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{space.200}", padding: none, align: "top-left" },
      },
      children: [...wordsRow("above"), markers, ...wordsRow("below")],
    }
  },
})
