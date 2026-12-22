import {
  pastMost,
  advise,
  BlockPropertyError,
  type Item,
  items,
  keysOf,
  text,
  counts,
  quote,
} from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { type Child, type LayoutFrame, columnFrame, originBox, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import {
  calendar,
  type Dated,
  insetOf,
  monthOrQuarter,
  type Room,
  roomGrid,
  roomsOf,
} from "../../../families/time/index.js"

const rules = counts({ fewest: 3, most: 12 })
const yearPattern = /^(\d{4})$/
const decadePattern = /^(\d{3}0)s$/
const formats = "a year such as 2018, a quarter such as 2018-Q2, a month such as 2018-03, or a decade such as 1990s"

type Event = Item<"date" | "event" | "change">
type Mark = {
  readonly key: string
  readonly point: number
  readonly date: string
  readonly event?: string
  readonly change?: string
}

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `history-timeline: ${note}`)
}

function periodOf(given: string): Dated | undefined {
  const year = yearPattern.exec(given)
  if (year !== null) return { at: Number(year[1]) * calendar.year + fixedFacts.monthsPerHalfYear, words: year[1]! }
  const decade = decadePattern.exec(given)
  if (decade !== null) return { at: Number(decade[1]) * calendar.year + fixedFacts.monthsPerHalfDecade, words: given }
  return monthOrQuarter(given)
}

function dateOf(field: string, date: string, what: string): Dated {
  const given = date.trim()
  return (
    periodOf(given) ??
    refuse(
      field,
      `${what} is dated ${quote(date)}; give ${formats}. When the exact date is not known, give the period it falls in`,
    )
  )
}

function marksOf(events: readonly Event[], today: string): readonly Mark[] {
  if (events.length < rules.fewest)
    advise(
      "events",
      "block-count",
      `${events.length === 1 ? "one event is" : "two events are"} thin for a history, which reads best with ${String(rules.fewest)} to ${String(rules.most)}. Add the events between, or use a before and after or a statement that names the change.`,
    )
  pastMost("events", events.length, rules.most, {
    things: "events",
    reads: "a history",
    fix: "Keep the ones that explain the present, or group them into eras such as 1990s.",
  })
  const present = dateOf("today", today, "today")
  const dated = events.map(({ date, event, change }, at) => {
    if (event.trim() === "") refuse("events", `name event ${String(at + 1)}`)
    if (change.trim() === "") refuse("events", `say what changed or was gained at ${quote(event)}`)
    return { ...dateOf("events", date, quote(event)), event, change }
  })
  for (const [at, each] of dated.entries()) {
    const before = dated[at - 1]
    if (before !== undefined && each.at <= before.at)
      refuse(
        "events",
        `${quote(each.event)} is dated ${quote(each.words)}, which is not after ${quote(before.words)}; list the events in date order, earliest first, one event per date`,
      )
  }
  const last = dated.at(-1)!
  if (last.at >= present.at)
    refuse(
      "events",
      `${quote(last.event)} is dated ${quote(last.words)}, which is not before today, ${quote(present.words)}; a history shows past events only, so use a timeline for past and planned events, or milestones for planned ones`,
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
  evidence: ["Key dates, decisions or past events"],
  purpose: "Show how we got here: past events on one line of dates that ends today.",
  guidance:
    "List three to twelve past events in date order, earliest first, each named in the same form, with what changed or was gained there. Date each one by year (2018), quarter (2018-Q2), month (2018-03) or decade (1990s); when the exact date is not known, give the period it falls in. Set today to the present year, quarter or month: the line runs to it, the events sit in proportion to elapsed time, and every event must come before it. Use a timeline for a mix of past and planned events, milestones for planned key dates, and a roadmap for work that overlaps in time.",
  layout: "sequence",
  minimum: { w: "{sizing.historyTimeline.minimum.w}" },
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
      { min: rules.fewest, max: rules.most, deferMax: true, least: 1 },
    ),
    today: text("2026", "the present year, quarter or month, where the line ends"),
  },
  variants: [],
  build: ({ events, today }, kit) => {
    const marks = marksOf(events, today)
    const happened = marks.slice(0, -1)
    const span = marks.at(-1)!.point
    const narrowest = Math.min(...marks.slice(1).map((mark, at) => mark.point - marks[at]!.point))
    const twoSided = narrowest * kit.number("{layout.region.historyTimeline.sideReach}") < span
    const below = (index: number) => twoSided && index % 2 === 1

    const wordsRow = (side: "above" | "below"): readonly LayoutFrame[] => {
      const under = side === "below"
      const own = marks.filter((_, index) => below(index) === under)
      if (own.length === 0) return []
      const rooms = roomsOf(own, span)
      return [
        roomGrid(under ? "Below" : "Above", rooms, span, kit, (cell) =>
          rooms.map((room, index): LayoutFrame =>
            columnFrame(
              `Words: ${own[index]!.key}`,
              {
                cell: cell(room.room),
                sizing: { w: "fill", h: under ? "hug" : "fill" },
                gap: "{space.050}",
                padding: insetOf(room),
                align: under ? "top-left" : "bottom-left",
              },
              wordsOf(kit, own[index]!, room, under),
            ),
          ),
        ),
      ]
    }

    const places = roomsOf(happened, span)
    const now = roomsOf(marks, span).at(-1)!
    const markers = roomGrid("Markers", [...places, now], span, kit, (cell) => [
      columnFrame(
        "Rail",
        { cell: cell({ from: 0, to: span }), sizing: { w: "fill", h: "fill" }, align: "center-left" },
        [kit.part("time-axis", { name: "Axis" })],
      ),
      ...places.map((place, index): LayoutFrame =>
        rowFrame(
          `Point: ${happened[index]!.key}`,
          { cell: cell(place.room), sizing: { w: "fill", h: "fill" }, align: `center-${place.align}` },
          [kit.part("milestone", { name: `Marker: ${happened[index]!.key}` })],
        ),
      ),
      rowFrame(
        "Point: Today",
        { cell: cell(now.room), sizing: { w: "fill", h: "fill" }, align: `center-${now.align}` },
        [kit.part("milestone", { name: "Marker: Today" })],
      ),
    ])

    return columnFrame(
      "History timeline",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{space.200}" },
      [...wordsRow("above"), markers, ...wordsRow("below")],
    )
  },
})
