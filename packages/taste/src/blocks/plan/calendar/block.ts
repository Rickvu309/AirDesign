import { advise, BlockPropertyError, choice, items, keysOf, text, counts } from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { type Child, columnFrame, originBox } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { dateOf } from "../../../families/time/index.js"
import { monthOf } from "../../../families/time/index.js"
import { gridOf, headedGrid, none, shared, stacked } from "../../../families/tables/index.js"

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const
const monthName = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" })
const shortMonth = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" })
const rules = counts({ entries: 2, dates: 31, events: 84, abbreviation: 3, mostWeeks: 6 })
const advice =
  "Use a week view for a busy stretch, a dated list for longer names, or milestones for dates across months."
const keyOf = (day: Date) => day.toISOString().split("T")[0]!
const daysFrom = (day: Date, days: number) => {
  const result = new Date(day)
  result.setUTCDate(result.getUTCDate() + days)
  return result
}

function calendarDay(field: string, date: string, name: string) {
  dateOf("calendar", field, date, name)
  return new Date(`${date}T00:00:00Z`)
}

export const calendar = defineBlock({
  name: "calendar",
  evidence: ["Events or observations by day"],
  purpose: "Show scheduled events in the dates of one month or week.",
  layout: "grid",
  fitWidth: true,
  minimum: { w: "{sizing.calendar.minimum.w}", h: "{sizing.calendar.minimum.h}" },
  guidance:
    'Give month as YYYY-MM. Leave weekOf empty for the month or give a day in the week to show as YYYY-MM-DD. Set weekStarts to the first weekday. Each event needs a name and can have a date, inclusive end, time, or short display name. Use short to keep a long event name in the notes and show its short name on the day. Set focus to the name of the event the title calls out. Omit date for an event awaiting confirmation. If a time matters and is unknown, give time as "Time TBD".',
  advice,
  props: {
    title: text("Library opens on 22 September", "the date or event the reader should notice"),
    focus: text("Opening day", "the name of an event to emphasise, or empty for none"),
    month: text("2027-09", "one month as YYYY-MM"),
    weekOf: text("", "a date in the week as YYYY-MM-DD, or empty for the whole month"),
    weekStarts: choice(weekdays, "Monday"),
    events: items(
      ["name"],
      [
        { name: "Book drive", date: "2027-09-11", end: "2027-09-13" },
        { name: "Donor tour", date: "2027-09-15", time: "10 am" },
        { name: "Shelf setup", date: "2027-09-19" },
        { name: "Opening day", date: "2027-09-22" },
        { name: "Story hour", date: "2027-09-29" },
      ],
      { min: 0, max: rules.events },
      ["date", "end", "time", "short"],
      advice,
    ),
  },
  variants: [],
  build: ({ title, focus, month, weekOf, weekStarts, events }, kit, _form, width) => {
    const namedMonth = month.trim()
    monthOf("calendar", "month", namedMonth)
    const first = new Date(`${namedMonth}-01T00:00:00Z`)
    const week = weekOf.trim()
    const anchor = week === "" ? first : calendarDay("weekOf", week, "weekOf")
    const offset = weekdays.indexOf(weekStarts)
    const back = (anchor.getUTCDay() - offset + fixedFacts.daysPerWeek) % fixedFacts.daysPerWeek
    const start = daysFrom(anchor, -back)
    const nextMonth = daysFrom(first, rules.dates)
    nextMonth.setUTCDate(1)
    const scopeStart = week === "" ? first : start
    const scopeEnd = week === "" ? daysFrom(nextMonth, -1) : daysFrom(start, fixedFacts.daysPerWeek - 1)
    const count = week === "" ? Math.ceil((scopeEnd.getUTCDate() + back) / fixedFacts.daysPerWeek) : 1
    const refuse = (problem: string): never => {
      throw new BlockPropertyError("events", `calendar: ${problem} ${advice}`)
    }
    const notes: { copy: string; interval?: number }[] = []
    let intervals = 0
    const names = keysOf(events.map(({ name }) => name))
    const dated = events.flatMap(({ name, date, end, time, short }, at) => {
      const key = names[at]!
      const words = name.trim()
      if (words === "") refuse("Name every event.")
      const display = short?.trim() || words
      const when = time?.trim() ?? ""
      if (!date?.trim()) {
        if (end?.trim()) refuse(`Give a start date for ${words}.`)
        notes.push({ copy: `Date to confirm: ${words}${when === "" ? "" : `, ${when}`}` })
        return []
      }
      const from = calendarDay("events", date.trim(), words)
      const to = end?.trim() ? calendarDay("events", end.trim(), words) : from
      if (from < scopeStart || to > scopeEnd || to < from) refuse(`Give dates for ${words} inside this view, in order.`)
      const spans = to > from
      const interval = spans ? ++intervals : undefined
      if (spans || display !== words) {
        const firstDay = from.getUTCDate()
        const lastDay = to.getUTCDate()
        const firstMonth = shortMonth.format(from)
        const lastMonth = shortMonth.format(to)
        const range = !spans
          ? `${String(firstDay)} ${firstMonth}`
          : firstMonth === lastMonth
            ? `${String(firstDay)}–${String(lastDay)} ${lastMonth}`
            : `${String(firstDay)} ${firstMonth}–${String(lastDay)} ${lastMonth}`
        notes.push({
          copy: `${range}: ${display}${display === words ? "" : ` (${words})`}${spans && when !== "" ? `, ${when}` : ""}`,
          ...(interval === undefined ? {} : { interval }),
        })
      }
      return [{ key, display, from, to, interval, featured: words === focus.trim(), when: spans ? "" : when }]
    })
    const scope =
      week === ""
        ? monthName.format(first)
        : `${String(start.getUTCDate())} ${monthName.format(start)} to ${String(scopeEnd.getUTCDate())} ${monthName.format(scopeEnd)}`
    const columns = shared(weekdays.map(() => 1))
    const gap = "{space.025}"
    const roomy = (width ?? kit.number("{layout.region.body.w}")) >= kit.number("{layout.region.calendar.roomyWidth}")
    const dayInset = roomy ? "{space.150}" : "{space.050}"
    const dayTop = roomy && count < rules.mostWeeks ? "{space.100}" : "{space.025}"
    const timed = (when: string) => (when === "" ? "" : roomy ? ` (${when})` : `\n${when}`)
    const intervalMark = (interval: number) => (intervals === 1 ? "↔" : `↔ ${String(interval)}`)
    const heads = weekdays.map((_, col): Child => {
      const day = weekdays[(col + offset) % fixedFacts.daysPerWeek]!.slice(0, rules.abbreviation)
      return {
        type: "frame",
        name: `Weekday column: ${day}`,
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: { ...stacked, padding: { ...none, l: dayInset } },
        },
        children: [kit.part("label", { name: `Weekday: ${day}`, text: day, size: "caption", emphasis: "muted" })],
      }
    })
    const slots = Array.from({ length: count * fixedFacts.daysPerWeek }, (_, at) => {
      const day = daysFrom(start, at)
      const here = dated.filter(({ from, to }) => day >= from && day <= to)
      const lines = here.reduce((total, { when }) => total + (when === "" ? 1 : 2), 0)
      if (week === "" && lines > rules.entries)
        advise(
          "events",
          "block-count",
          `${keyOf(day)} takes ${String(lines)} lines, more than the ${String(rules.entries)} a day in the month reads well with. ${advice}`,
        )
      return { day, here, lines }
    })
    const denseWeeks = new Set(
      slots.flatMap(({ lines }, at) => (lines >= rules.entries ? [Math.floor(at / fixedFacts.daysPerWeek)] : [])),
    )
    const weekOfSlots = (row: number) => slots.slice(row * fixedFacts.daysPerWeek, (row + 1) * fixedFacts.daysPerWeek)
    const linesPast = (row: number) =>
      week === "" ? Math.max(0, ...weekOfSlots(row).map(({ lines }) => lines - rules.entries)) : 0
    const tight =
      count === rules.mostWeeks || slots.some((_, at) => linesPast(Math.floor(at / fixedFacts.daysPerWeek)) > 0)
    const datesIn = (row: number) =>
      weekOfSlots(row).map(({ day, here }, col): Child => {
        const key = keyOf(day)
        const open = day >= scopeStart && day <= scopeEnd
        const cell = { row, col }
        const pitch =
          week !== ""
            ? "{sizing.calendar.weekDay}"
            : tight
              ? denseWeeks.has(row)
                ? count < rules.mostWeeks && roomy
                  ? "{sizing.calendar.monthDay}"
                  : "{sizing.calendar.day}"
                : "{sizing.calendar.compactDay}"
              : roomy
                ? "{sizing.calendar.monthDay}"
                : "{sizing.calendar.day}"
        const past = linesPast(row)
        const height = past === 0 ? pitch : kit.number(pitch) + past * kit.labelSize("Ag").h
        const name = `Day slot: ${key}`
        const place = {
          cell,
          box: { x: 0, y: 0, w: 0, h: height, rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fill", h: "fixed" },
          layout: {
            mode: "column",
            gap: 0,
            padding: {
              ...none,
              t: dayTop,
              l: dayInset,
              r: dayInset,
            },
            align: "top-left",
          },
        } as const
        if (!open) return { type: "frame", name, props: place, children: [] }
        return kit.part(
          "cell",
          { name, role: "calendar" },
          {
            ...place,
            children: [
              kit.part("label", { name: `Date: ${key}`, text: `**${String(day.getUTCDate())}**`, size: "small" }),
              ...here.map(({ key: event, display, from, when, interval, featured }) =>
                kit.part("label", {
                  name: `${key}: ${event}`,
                  text:
                    interval === undefined
                      ? `${featured ? `**${display}**` : display}${timed(when)}`
                      : day.getTime() === from.getTime()
                        ? `${intervalMark(interval)} ${display}`
                        : intervalMark(interval),
                  emphasis: featured ? "emphasised" : interval === undefined ? "default" : "muted",
                  size: "caption",
                }),
              ),
            ],
          },
        )
      })
    const finding = title.trim()
    const heading = kit.part("label", {
      name: "Title",
      text: `**${finding || scope}**`,
      size: count === rules.mostWeeks ? "small" : "regular",
    })
    const dateScope = kit.part("label", { name: "Calendar dates", text: scope, size: "caption", emphasis: "muted" })
    const legend =
      notes.length === 0
        ? []
        : [
            kit.part("label", {
              name: "Event notes",
              text: notes
                .map(({ copy, interval }) =>
                  interval === undefined || intervals === 1 ? copy : `${intervalMark(interval)}, ${copy}`,
                )
                .join("   /   "),
              size: "caption",
              emphasis: "muted",
              align: count === rules.mostWeeks ? "right" : "left",
            }),
          ]
    const notesAbove = count === rules.mostWeeks && legend.length > 0
    const titleBlock: Child = {
      type: "frame",
      name: "Calendar heading",
      props: { sizing: { w: "fill", h: "hug" }, layout: stacked },
      children: [heading, ...(finding === "" ? [] : [dateScope])],
    }
    return columnFrame(
      "Calendar",
      {
        box: originBox("{layout.region.body.w}", "{sizing.calendar.minimum.h}"),
        sizing: { w: "fixed", h: "hug" },
        gap: "{space.050}",
        padding: none,
      },
      [
        notesAbove
          ? {
              type: "frame",
              name: "Title and event notes",
              props: gridOf(
                [{ fr: "{layout.region.calendar.titleShare}" }, { fr: "{layout.region.calendar.noteShare}" }],
                "{space.200}",
                () => none,
              )("head"),
              children: [titleBlock, ...legend],
            }
          : titleBlock,
        ...headedGrid(kit, {
          columns,
          gap,
          header: { name: "Weekday header", cells: heads },
          body: {
            name: "Dates",
            rows: Array.from({ length: count }, () => "hug"),
            cells: datesIn,
          },
        }),
        ...(notesAbove ? [] : legend),
      ],
    )
  },
})
