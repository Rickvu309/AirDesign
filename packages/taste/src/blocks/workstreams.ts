import { BlockPropertyError, choice, type Emphasis, focusIn, items, keysOf, text, counts } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import { defineBlock } from "./define-block.js"
import { monthOf, periodGrid, periodName, periods, periodsOf, rowsOf, timeGrid, wordsOf } from "./month-periods.js"
import type { Places, Span } from "./time-columns.js"

const rules = counts({ fewestTeams: 2, mostTeams: 6 })
const none = { t: 0, r: 0, b: 0, l: 0 } as const
const forms = ["regular", "compact"] as const
const looks = {
  regular: { band: "wide", corner: "{part.swimlane.band.wide}", gap: "{part.time-axis.calendarInset}" },
  compact: { band: "regular", corner: "{part.swimlane.band}", gap: 0 },
} as const
const inset = "{part.swimlane.inset}"
const wordsPadding = { t: "{space.050}", r: "{space.150}", b: "{space.050}", l: "{space.150}" } as const

const named = (words: string) => JSON.stringify(words)
const listed = (words: readonly string[]) => words.map(named).join(", ")

type Bar = {
  readonly kind: "bar"
  readonly key: string
  readonly team: string
  readonly work: string
  readonly span: Span
  readonly place: Span
  readonly align: "left" | "right"
  readonly light: Emphasis
  readonly room: Span
}
type Handoff = {
  readonly kind: "handoff"
  readonly key: string
  readonly team: string
  readonly handoff: string
  readonly mark: Span
  readonly edge: "center-left" | "center-center" | "center-right"
  readonly note: Span
  readonly side: "after" | "before"
  readonly light: Emphasis
  readonly room: Span
}
type Entry = Bar | Handoff

export const workstreams = defineBlock({
  name: "workstreams",
  need: "plan",
  purpose: "Show which team works on what at the same time.",
  guidance:
    'One lane per team, unit, role or system that does the work, two to six lanes, in the order the work first names them. Give each piece of work its team, a name worded as an action, and a start and end month as YYYY-MM, the end month included; work a team does at the same time gets a second row in its lane. Draw work shared by two teams in the lane of the team that owns it. When one team waits for another\'s work, add a hand-off named for the event, such as "Order app ready", in the lane of the team that waits, due by the end of its month. Choose the period so the plan spans 4 to 12 periods. For one task per row with its own dates use a Gantt; for the themes and what is delivered each period use a roadmap; for the stages of one programme use phases. Set focus to the team, piece of work or hand-off the title is about.',
  layout: "grid",
  minimum: {
    regular: { w: "{sizing.workstreams.minimum.w}" },
    compact: { w: "{sizing.workstreams.minimum.compactW}" },
  },
  forms,
  props: {
    work: items(
      ["team", "work", "start", "end"],
      [
        { team: "Store team", work: "Hire crews", start: "2027-01", end: "2027-03" },
        { team: "Store team", work: "Train crews", start: "2027-04", end: "2027-06" },
        { team: "Store team", work: "Run pilot stores", start: "2027-07", end: "2027-12" },
        { team: "Logistics team", work: "Lease vans", start: "2027-01", end: "2027-03" },
        { team: "Logistics team", work: "Plan routes", start: "2027-04", end: "2027-06" },
        { team: "Logistics team", work: "Run van fleet", start: "2027-07", end: "2027-12" },
        { team: "Tech team", work: "Build order app", start: "2027-01", end: "2027-06" },
        { team: "Tech team", work: "Set up help desk", start: "2027-04", end: "2027-09" },
        { team: "Finance team", work: "Set budget", start: "2027-01", end: "2027-03" },
        { team: "Finance team", work: "Track pilot costs", start: "2027-04", end: "2027-12" },
      ],
      { min: 2, max: 30 },
    ),
    handoffs: items(
      ["team", "handoff", "date"],
      [{ team: "Store team", handoff: "Order app ready", date: "2027-06" }],
      { min: 0, max: 8 },
    ),
    period: choice(periods, "quarter"),
    focus: text("", 'text matching the team, piece of work or hand-off the title is about, or "" to light every lane'),
  },
  variants: [],
  build: ({ work, handoffs, period, focus }, kit, form) => {
    const look = looks[form]
    const nameless = work.find(({ team }) => team.trim() === "")
    if (nameless !== undefined)
      throw new BlockPropertyError(
        "work",
        `workstreams: ${named(nameless.work)} has no team; give every piece of work the team that does it`,
      )
    const teams = [...new Set(work.map(({ team }) => team.trim()))]
    if (teams.length < rules.fewestTeams)
      throw new BlockPropertyError(
        "work",
        `workstreams: all the work is done by ${named(teams[0]!)}, and workstreams show two to six teams working at the same time. For one team's tasks with their own dates use a Gantt; for what it delivers each period use a roadmap`,
      )
    if (teams.length > rules.mostTeams)
      throw new BlockPropertyError(
        "work",
        `workstreams: the work names ${String(teams.length)} teams and the block holds at most ${String(rules.mostTeams)} lanes; group the teams into families, or split them across slides with the same period`,
      )
    const stray = handoffs.find(({ team }) => !teams.includes(team.trim()))
    if (stray !== undefined)
      throw new BlockPropertyError(
        "handoffs",
        `workstreams: the hand-off ${named(stray.handoff)} names the team ${named(stray.team)}; give the team that waits for it, one of ${listed(teams)}`,
      )
    focusIn("workstreams", focus, [
      ...teams,
      ...work.map((each) => each.work),
      ...handoffs.map(({ handoff }) => handoff),
    ])
    const lightOf = (team: string, label: string): Emphasis =>
      focus === "" ? "default" : focus === label || focus === team ? "emphasised" : "muted"

    const dated = work.map((each) => {
      const start = monthOf("workstreams", "work", each.start)
      const end = monthOf("workstreams", "work", each.end) + 1
      if (end <= start) throw new BlockPropertyError("work", `workstreams: ${named(each.work)} ends before it starts`)
      return { ...each, team: each.team.trim(), start, end }
    })
    const due = handoffs.map((each) => ({
      ...each,
      team: each.team.trim(),
      at: monthOf("workstreams", "handoffs", each.date) + 1,
    }))
    const earliest = Math.min(...dated.map(({ start }) => start), ...due.map(({ at }) => at))
    const latest = Math.max(...dated.map(({ end }) => end), ...due.map(({ at }) => at))
    const { months, first, count, total } = periodsOf("workstreams", period, earliest, latest)
    const noteReach = kit.number("{layout.region.workstreams.noteReachPeriods}")
    const reach = months / kit.number("{layout.region.workstreams.markReachDivisor}")

    const workKeys = keysOf(dated.map((each) => each.work))
    const bars = dated.map((each, at): Bar => {
      const span = { from: each.start - first, to: each.end - first }
      const words = wordsOf(span, months, total)
      return {
        kind: "bar",
        key: workKeys[at]!,
        team: each.team,
        work: each.work,
        span,
        ...words,
        light: lightOf(each.team, each.work),
        room: { from: Math.min(span.from, words.place.from), to: Math.max(span.to, words.place.to) },
      }
    })
    const handoffKeys = keysOf(due.map(({ handoff }) => handoff))
    const marks = due.map((each, at): Handoff => {
      const day = each.at - first
      const mark = { from: Math.max(0, day - reach), to: Math.min(total, day + reach) }
      const edge = day - reach < 0 ? "center-left" : day + reach > total ? "center-right" : "center-center"
      const after = day + months <= total || (day - months < 0 && day < total)
      const note = after
        ? { from: day, to: Math.min(total, day + months * noteReach) }
        : { from: Math.max(0, day - months * noteReach), to: day }
      return {
        kind: "handoff",
        key: handoffKeys[at]!,
        team: each.team,
        handoff: each.handoff,
        mark,
        edge,
        note,
        side: after ? "after" : "before",
        light: lightOf(each.team, each.handoff),
        room: { from: Math.min(mark.from, note.from), to: Math.max(mark.to, note.to) },
      }
    })

    const drawn = (entry: Entry, { cell }: Places): readonly Child[] =>
      entry.kind === "bar"
        ? [
            kit.part("range-bar", { name: `Bar: ${entry.key}`, emphasis: entry.light }, { cell: cell(entry.span) }),
            {
              type: "frame",
              name: `Item: ${entry.key}`,
              props: {
                cell: cell(entry.place),
                sizing: { w: "fill", h: "hug" },
                layout: { mode: "column", gap: 0, padding: wordsPadding, align: "top-left" },
              },
              children: [
                kit.part("label", {
                  name: `Label: ${entry.key}`,
                  text: entry.work,
                  size: "caption",
                  align: entry.align,
                }),
              ],
            } satisfies LayoutFrame,
          ]
        : [
            {
              type: "frame",
              name: `Point: ${entry.key}`,
              props: {
                cell: cell(entry.mark),
                sizing: { w: "fill", h: "fill" },
                layout: { mode: "row", gap: 0, padding: none, align: entry.edge },
              },
              children: [
                kit.part("milestone", { name: `Marker: ${entry.key}`, shape: "diamond", emphasis: entry.light }),
              ],
            } satisfies LayoutFrame,
            {
              type: "frame",
              name: `Hand-off: ${entry.key}`,
              props: {
                cell: cell(entry.note),
                sizing: { w: "fill", h: "hug" },
                layout: {
                  mode: "column",
                  gap: 0,
                  padding: { ...wordsPadding, [entry.side === "after" ? "l" : "r"]: "{space.250}" },
                  align: "top-left",
                },
              },
              children: [
                kit.part("label", {
                  name: `Note: ${entry.key}`,
                  text: entry.handoff,
                  size: "caption",
                  emphasis: entry.light,
                  align: entry.side === "after" ? "left" : "right",
                }),
              ],
            } satisfies LayoutFrame,
          ]

    const cellsOf = (entry: Entry): readonly Span[] =>
      entry.kind === "bar" ? [entry.span, entry.place] : [entry.mark, entry.note]

    const rowOf = (key: string) => (row: readonly Entry[], at: number) =>
      timeGrid(`Row ${String(at + 1)}: ${key}`, row.flatMap(cellsOf), total, (places) =>
        row.flatMap((entry) => drawn(entry, places)),
      )

    const teamKeys = keysOf(teams)
    const lanes = teams.map((team, at) => {
      const key = teamKeys[at]!
      const rows = rowsOf<Entry>(
        marks.filter((each) => each.team === team),
        rowsOf<Entry>(bars.filter((each) => each.team === team)),
      )
      return kit.part(
        "swimlane",
        { name: `Lane: ${key}`, owner: team, band: look.band, emphasis: focus === team ? "emphasised" : "default" },
        {
          children: [
            {
              type: "frame",
              name: `Rows: ${key}`,
              props: {
                sizing: { w: "fill", h: "hug" },
                layout: { mode: "column", gap: 0, padding: { ...none, l: look.gap }, align: "top-left" },
              },
              children: rows.map(rowOf(key)),
            },
          ],
        },
      )
    })

    const header: LayoutFrame = {
      type: "frame",
      name: "Header",
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "row", gap: 0, padding: { ...none, b: "{space.100}" }, align: "top-left" },
      },
      children: [
        {
          type: "frame",
          name: "Corner",
          props: {
            box: { x: 0, y: 0, w: look.corner, h: 0, rotation: 0, flipH: false, flipV: false },
            sizing: { w: "fixed", h: "fixed" },
          },
          children: [],
        },
        {
          type: "frame",
          name: "Calendar",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "column", gap: 0, padding: { ...none, r: inset, l: inset }, align: "top-left" },
          },
          children: [
            kit.part(
              "time-axis",
              { name: "Axis", mode: form === "regular" ? "inset-calendar" : "calendar" },
              {
                sizing: { w: "fill", h: "hug" },
                children: [
                  periodGrid(
                    "Periods",
                    count,
                    Array.from({ length: count }, (_, at) =>
                      kit.part("label", {
                        name: `Period ${String(at + 1)}`,
                        text: periodName(period, first + at * months, at === 0),
                        size: "caption",
                        emphasis: "muted",
                        align: "center",
                      }),
                    ),
                  ),
                ],
              },
            ),
          ],
        },
      ],
    }

    return {
      type: "frame",
      name: "Workstreams",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: 0, padding: none, align: "top-left" },
      },
      children: [header, ...lanes],
    }
  },
  advice:
    "Group the teams into families, or split them across slides with the same period; when every task needs its own row and dates, use a Gantt.",
})
