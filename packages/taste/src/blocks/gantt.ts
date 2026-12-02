import { BlockPropertyError, type Emphasis, focusIn, type Item, items, keysOf, text } from "../block-props.js"
import type { Child, LayoutFrame, LayoutProps } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"
import { calendarOf, type Day, dayOf, periodName, yearsOf } from "./gantt-calendar.js"
import type { Column } from "./table.js"
import { type Places, type Span, timeColumns } from "./time-columns.js"

const estimate = "~"
const none = { t: 0, r: 0, b: 0, l: 0 } as const
const noOwner = "Owner to be agreed"
const openEnd = "End to be confirmed"
const forms = ["regular", "dense"] as const
type Form = (typeof forms)[number]

const pitches = {
  regular: { row: "{sizing.row}", slot: "{space.100}", name: "{space.050}", heading: "{space.300}" },
  dense: { row: "{sizing.row.dense}", slot: "{space.050}", name: 0, heading: "{space.100}" },
} as const
type Pitch = (typeof pitches)[Form]

type Cell = NonNullable<LayoutProps["cell"]>
type Task = Item<"group" | "task" | "start" | "end", "owner">
type Milestone = Item<"group" | "milestone" | "date">

const named = (words: string) => JSON.stringify(words)
const lightOf = (focus: string, label: string): Emphasis =>
  focus === "" ? "default" : label === focus ? "emphasised" : "muted"

const inside = (edge: number, rooms: readonly Span[]) => rooms.some(({ from, to }) => from < edge && edge < to)

function columnsOf(owned: boolean): readonly Column[] {
  return [
    { fr: "{layout.region.gantt.namesShare}" },
    { fr: "{layout.region.gantt.calendarShare}" },
    ...(owned ? [{ fr: "{layout.region.gantt.ownersShare}" } as const] : []),
  ]
}

function rowPlace(owned: boolean, cell: Cell) {
  return {
    cell,
    sizing: { w: "fill", h: "hug" },
    layout: { mode: "grid", columns: columnsOf(owned), rows: ["hug"], gap: 0, padding: none },
  } as const
}

function rowOf(kit: Kit, name: string, owned: boolean, cell: Cell, children: readonly Child[]): Child {
  return kit.part("row", { name, rule: "none" }, { ...rowPlace(owned, cell), children })
}

function laneOf(
  name: string,
  spans: readonly Span[],
  total: number,
  ticks: readonly number[],
  fill: (places: Places) => readonly Child[],
  cell: Cell = { row: 0, col: 1 },
): LayoutFrame {
  const { columns, places } = timeColumns(spans, total, ticks)
  return {
    type: "frame",
    name,
    props: {
      cell,
      sizing: { w: "fill", h: "fill" },
      layout: { mode: "grid", columns, rows: [{ fr: 1 }], gap: 0, padding: none },
    },
    children: fill(places),
  }
}

function slotOf(
  name: string,
  pitch: Pitch,
  place: Cell,
  children: readonly Child[],
  align: "center-left" | "center-center" | "center-right" = "center-center",
) {
  return {
    type: "frame",
    name,
    props: {
      cell: place,
      box: { x: 0, y: 0, w: 0, h: pitch.row, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fill", h: "fixed" },
      layout: { mode: "row", gap: 0, padding: { ...none, t: pitch.slot, b: pitch.slot }, align },
    },
    children,
  } satisfies LayoutFrame
}

export const gantt = defineBlock({
  name: "gantt",
  need: "plan",
  purpose: "Show each task's dates on a shared calendar.",
  guidance:
    'One task per row, named as an action, verb first, worded the same way across rows, with its start and end day as YYYY-MM-DD, the end day included. Split more than seven tasks into groups, such as phases, and name each group; give every task a group, or none. Prefix an end with ~ while it is only an estimate, such as ~2027-05-14. Milestones are single days named for an event, such as "Pilot plan approved", each in the group it closes. Set today to the status date to draw a line at it when the plan reports progress, or "" for none. Give owner on tasks to add a Responsible column. Fifteen tasks is the most: split a longer plan by group across slides, or roll it up into a roadmap. Set focus to the task or milestone the title is about.',
  layout: "plot",
  minimum: { w: "{sizing.gantt.minimum.w}" },
  forms,
  props: {
    tasks: items(
      ["group", "task", "start", "end"],
      [
        { group: "Prepare the pilot", task: "Map current order flow", start: "2027-01-04", end: "2027-02-12" },
        { group: "Prepare the pilot", task: "Choose pilot stores", start: "2027-01-25", end: "2027-03-05" },
        { group: "Prepare the pilot", task: "Hire store crews", start: "2027-02-15", end: "2027-04-02" },
        { group: "Prepare the pilot", task: "Fit store shelving", start: "2027-03-01", end: "2027-04-16" },
        { group: "Run the pilot", task: "Train store crews", start: "2027-04-05", end: "2027-04-30" },
        { group: "Run the pilot", task: "Launch two-day delivery", start: "2027-05-03", end: "2027-05-14" },
        { group: "Run the pilot", task: "Measure delivery times", start: "2027-05-03", end: "2027-06-25" },
      ],
      { min: 1, max: 15 },
      ["owner"],
      "Fifteen tasks is the most: split the plan by group across slides on the same calendar, or roll the tasks up into a roadmap",
    ),
    milestones: items(
      ["group", "milestone", "date"],
      [
        { group: "Prepare the pilot", milestone: "Pilot plan approved", date: "2027-03-15" },
        { group: "Run the pilot", milestone: "Go/no-go decision made", date: "2027-06-30" },
      ],
      { min: 0, max: 8 },
    ),
    today: text("2027-04-14", 'the status date as YYYY-MM-DD, or "" when the plan reports no progress'),
    focus: text("", 'text matching the task or milestone the title is about, or "" to light every task'),
  },
  variants: [],
  build: ({ tasks, milestones, today, focus }, kit, form) => {
    const noteReach = kit.number("{layout.region.gantt.noteReachPeriods}")
    const pitch = pitches[form]
    focusIn("gantt", focus, [...tasks.map(({ task }) => task), ...milestones.map(({ milestone }) => milestone)])
    const groups = [...new Set(tasks.map(({ group }) => group.trim()))]
    const grouped = groups.some((group) => group !== "")
    const loose = tasks.find(({ group }) => grouped && group.trim() === "")
    if (loose !== undefined)
      throw new BlockPropertyError(
        "tasks",
        `gantt: ${named(loose.task)} has no group while other tasks do; give every task a group, or none`,
      )
    const stray = milestones.find(({ group }) => group.trim() !== "" && !groups.includes(group.trim()))
    if (stray !== undefined)
      throw new BlockPropertyError(
        "milestones",
        `gantt: ${named(stray.milestone)} names the group ${named(stray.group)}; give one of the tasks' groups, or ""`,
      )

    const dated = tasks.map((task: Task) => {
      const start = dayOf("tasks", task.start, task.task).start
      const estimated = task.end.trim().startsWith(estimate)
      const end = dayOf("tasks", task.end.trim().replace(estimate, ""), task.task).end
      if (end.at <= start.at) throw new BlockPropertyError("tasks", `gantt: ${named(task.task)} ends before it starts`)
      return { ...task, from: start.at, to: end.at, estimated }
    })
    const points = milestones.map((milestone: Milestone) => ({
      ...milestone,
      ...dayOf("milestones", milestone.date, milestone.milestone),
    }))
    const status = today.trim() === "" ? undefined : dayOf("today", today, "today")
    const earliest = Math.min(
      ...dated.map(({ from }) => from),
      ...points.map(({ start }) => start.at),
      ...(status === undefined ? [] : [status.start.at]),
    )
    const latest = Math.max(
      ...dated.map(({ to }) => to),
      ...points.map(({ end }) => end.at),
      ...(status === undefined ? [] : [status.end.at]),
    )
    const calendar = calendarOf(earliest, latest)
    const { first, total, months, count } = calendar
    const boundaries = Array.from({ length: count - 1 }, (_, at) => (at + 1) * months)
    const now = status === undefined ? undefined : (status.start.at + status.end.at) / 2 - first
    const owned = tasks.some(({ owner }) => owner !== undefined)

    const gridlines = (key: string, rooms: readonly Span[], { tick }: Places) =>
      boundaries
        .filter((edge) => !inside(edge, rooms))
        .map((edge) =>
          kit.part(
            "gridline",
            { name: `Gridline ${String(edge / months)}: ${key}`, orientation: "vertical" },
            { cell: tick(edge) },
          ),
        )
    const open = (rooms: readonly Span[]) => boundaries.filter((edge) => !inside(edge, rooms))

    const nameCell = (key: string, children: readonly Child[], top: Pitch["name"] | Pitch["heading"] = pitch.name) =>
      ({
        type: "frame",
        name: `Name cell: ${key}`,
        props: {
          cell: { row: 0, col: 0 },
          sizing: { w: "fill", h: "fill", minH: pitch.row },
          layout: {
            mode: "column",
            gap: 0,
            padding: { t: top, r: "{space.200}", b: pitch.name, l: 0 },
            align: top === pitch.name ? "center-right" : "bottom-left",
          },
        },
        children,
      }) satisfies LayoutFrame

    const taskKeys = keysOf(dated.map(({ task }) => task))
    const milestoneKeys = keysOf(
      points.map(({ milestone }) => milestone),
      (at) => `Milestone ${String(at + 1)}`,
      taskKeys,
    )
    const groupKeys = keysOf(groups, (at) => `Group ${String(at + 1)}`, [...taskKeys, ...milestoneKeys])

    const taskRow = (task: (typeof dated)[number], at: number) => (cell: Cell) => {
      const key = taskKeys[at]!
      const span = { from: task.from - first, to: task.to - first }
      return rowOf(kit, `Task: ${key}`, owned, cell, [
        nameCell(key, [
          kit.part("label", { name: `Name: ${key}`, text: task.task, size: "caption", align: "right" }),
          ...(task.estimated
            ? [
                kit.part("label", {
                  name: `Estimate: ${key}`,
                  text: openEnd,
                  size: "caption",
                  emphasis: "muted",
                  align: "right",
                }),
              ]
            : []),
        ]),
        laneOf(`Lane: ${key}`, [span], total, open([]), (places) => [
          ...gridlines(key, [], places),
          slotOf(`Slot: ${key}`, pitch, places.cell(span), [
            kit.part("range-bar", {
              name: `Bar: ${key}`,
              emphasis: lightOf(focus, task.task),
              end: task.estimated ? "open" : "firm",
            }),
          ]),
        ]),
        ...(owned
          ? [
              {
                type: "frame",
                name: `Owner cell: ${key}`,
                props: {
                  cell: { row: 0, col: 2 },
                  sizing: { w: "fill", h: "fill" },
                  layout: { mode: "column", gap: 0, padding: { ...none, l: "{space.200}" }, align: "center-left" },
                },
                children: [
                  kit.part("label", {
                    name: `Owner: ${key}`,
                    text: task.owner?.trim() || noOwner,
                    size: "caption",
                    emphasis: task.owner?.trim() ? "default" : "muted",
                  }),
                ],
              } satisfies LayoutFrame,
            ]
          : []),
      ])
    }

    const milestoneRow = (point: (typeof points)[number], at: number) => (cell: Cell) => {
      const key = milestoneKeys[at]!
      const day = (point.start.at + point.end.at) / 2 - first
      const reach = months / kit.number("{layout.region.gantt.markReachDivisor}")
      const mark = { from: Math.max(0, day - reach), to: Math.min(total, day + reach) }
      const edge = day - reach < 0 ? "center-left" : day + reach > total ? "center-right" : "center-center"
      const free = (room: Span) =>
        room.from >= 0 && room.to <= total && (now === undefined || !(room.from <= now && now <= room.to))
      const after = { from: day, to: day + months * noteReach }
      const before = { from: day - months * noteReach, to: day }
      const note = free(after)
        ? { room: after, side: "left" }
        : free(before)
          ? { room: before, side: "right" }
          : undefined
      const rooms = [mark, ...(note === undefined ? [] : [note.room])]
      return rowOf(kit, `Milestone: ${key}`, owned, cell, [
        nameCell(key, [
          kit.part("label", { name: `Name: ${key}`, text: point.milestone, size: "caption", align: "right" }),
        ]),
        laneOf(`Lane: ${key}`, rooms, total, open(rooms), (places) => [
          ...gridlines(key, rooms, places),
          slotOf(
            `Point: ${key}`,
            pitch,
            places.cell(mark),
            [
              kit.part("milestone", {
                name: `Marker: ${key}`,
                shape: "diamond",
                emphasis: lightOf(focus, point.milestone),
              }),
            ],
            edge,
          ),
          ...(note === undefined
            ? []
            : [
                {
                  type: "frame",
                  name: `Note: ${key}`,
                  props: {
                    cell: places.cell(note.room),
                    box: { x: 0, y: 0, w: 0, h: pitch.row, rotation: 0, flipH: false, flipV: false },
                    sizing: { w: "fill", h: "fixed" },
                    layout: {
                      mode: "column",
                      gap: 0,
                      padding: { ...none, [note.side === "left" ? "l" : "r"]: "{space.250}" },
                      align: note.side === "left" ? "center-left" : "center-right",
                    },
                  },
                  children: [
                    kit.part("label", {
                      name: `Date: ${key}`,
                      text: point.start.words,
                      size: "caption",
                      emphasis: "muted",
                      align: note.side === "left" ? "left" : "right",
                    }),
                  ],
                } satisfies LayoutFrame,
              ]),
        ]),
      ])
    }

    const headingRow = (group: string, at: number) => (cell: Cell) => {
      const key = groupKeys[at]!
      const children = [
        nameCell(key, [kit.part("label", { name: `Heading: ${key}`, text: group, size: "small" })], pitch.heading),
        laneOf(`Lane: ${key}`, [], total, open([]), (places) => [...gridlines(key, [], places)]),
      ]
      return kit.part("rule", { name: `Group: ${key}` }, { ...rowPlace(owned, cell), children })
    }

    const years = yearsOf(calendar)
    const yearColumns = timeColumns(
      years.map(({ span }) => span),
      total,
    )
    const header = (cell: Cell) =>
      rowOf(kit, "Header", owned, cell, [
        kit.part(
          "time-axis",
          { name: "Calendar", mode: "schedule" },
          {
            cell: { row: 0, col: 1 },
            sizing: { w: "fill", h: "hug" },
            children: [
              {
                type: "frame",
                name: "Years",
                props: {
                  sizing: { w: "fill", h: "hug" },
                  layout: { mode: "grid", columns: yearColumns.columns, rows: ["hug"], gap: 0, padding: none },
                },
                children: years.map(({ year, span }) =>
                  kit.part(
                    "label",
                    { name: `Year: ${year}`, text: year, size: "small" },
                    { cell: yearColumns.places.cell(span) },
                  ),
                ),
              },
              {
                type: "frame",
                name: "Periods",
                props: {
                  sizing: { w: "fill", h: "hug" },
                  layout: {
                    mode: "grid",
                    columns: Array.from({ length: count }, () => ({ fr: 1 })),
                    rows: ["hug"],
                    gap: 0,
                    padding: none,
                  },
                },
                children: Array.from({ length: count }, (_, at) =>
                  kit.part("label", {
                    name: `Period ${String(at + 1)}`,
                    text: periodName(calendar, at),
                    size: "caption",
                    emphasis: "muted",
                    align: "center",
                  }),
                ),
              },
            ],
          },
        ),
        ...(owned
          ? [
              {
                type: "frame",
                name: "Responsible column",
                props: {
                  cell: { row: 0, col: 2 },
                  sizing: { w: "fill", h: "fill" },
                  layout: {
                    mode: "column",
                    gap: 0,
                    padding: { ...none, b: "{space.100}", l: "{space.200}" },
                    align: "bottom-left",
                  },
                },
                children: [
                  kit.part("label", { name: "Responsible", text: "Responsible", size: "caption", emphasis: "muted" }),
                ],
              } satisfies LayoutFrame,
            ]
          : []),
      ])

    const statusRow = (day: Day, at: number) => (cell: Cell) => {
      const room = { from: at - months * noteReach, to: at + months * noteReach }
      const align = room.from < 0 ? "left" : room.to > total ? "right" : "center"
      const shown = { from: Math.max(0, room.from), to: Math.min(total, room.to) }
      return rowOf(kit, "Today", owned, cell, [
        laneOf("Lane: Today", [shown], total, [], ({ cell }) => [
          {
            type: "frame",
            name: "Today note",
            props: {
              cell: cell(shown),
              sizing: { w: "fill", h: "hug" },
              layout: { mode: "column", gap: 0, padding: { ...none, b: "{space.100}" }, align: "top-left" },
            },
            children: [
              kit.part("label", {
                name: "Today label",
                text: `Today, ${day.words}`,
                size: "caption",
                emphasis: "emphasised",
                align,
              }),
            ],
          },
        ]),
      ])
    }

    const sections = (grouped ? groups : [""]).flatMap((group, at) => [
      ...(grouped ? [headingRow(group, at)] : []),
      ...dated.flatMap((task, index) => (task.group.trim() === group ? [taskRow(task, index)] : [])),
      ...points.flatMap((point, index) => (point.group.trim() === group ? [milestoneRow(point, index)] : [])),
    ])
    const ungrouped = grouped
      ? points.flatMap((point, index) => (point.group.trim() === "" ? [milestoneRow(point, index)] : []))
      : []

    const columns = columnsOf(owned)
    const top = [header, ...(status === undefined || now === undefined ? [] : [statusRow(status.start, now)])]
    const rows = [...top, ...sections, ...ungrouped].map((row, at) => row({ row: at, col: 0, colSpan: columns.length }))
    const line =
      now === undefined
        ? []
        : [
            laneOf(
              "Today line",
              [],
              total,
              [now],
              ({ tick }) => [
                kit.part(
                  "reference-line",
                  { name: "Today rule", orientation: "vertical", emphasis: "emphasised" },
                  { cell: tick(now) },
                ),
              ],
              { row: top.length, col: 1, rowSpan: rows.length - top.length },
            ),
          ]

    return {
      type: "frame",
      name: "Gantt",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "grid", columns, rows: ["hug"], gap: 0, padding: none },
      },
      children: [...rows, ...line],
    }
  },
  advice: "Split the plan by group across slides on the same calendar, or roll the tasks up into a roadmap.",
})
