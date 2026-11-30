import {
  BlockPropertyError,
  blockRules,
  choice,
  type Emphasis,
  focusIn,
  items,
  names,
  text,
  keysOf,
} from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"
import { monthOf, periodGrid, periodName, periods, periodsOf, rowsOf, timeGrid, wordsOf } from "./month-periods.js"

const none = { t: 0, r: 0, b: 0, l: 0 } as const
const sides = { t: 0, r: "{space.200}", b: 0, l: "{space.200}" } as const
const nameColumn = {
  x: 0,
  y: 0,
  w: "{layout.region.roadmapNames.w}",
  h: 0,
  rotation: 0,
  flipH: false,
  flipV: false,
} as const

const lightOf = (focus: string, label: string): Emphasis =>
  focus === "" ? "default" : label === focus ? "emphasised" : "muted"

function nameOf(kit: Kit, column: string, name: string, words: string, top: "{space.150}" | 0): LayoutFrame {
  return {
    type: "frame",
    name: column,
    props: {
      box: nameColumn,
      sizing: { w: "fixed", h: "hug" },
      layout: { mode: "column", gap: 0, padding: { ...none, t: top }, align: "top-left" },
    },
    children: [kit.part("label", { name, text: words, size: "small", align: "right" })],
  }
}

function row(name: string, top: "{space.200}" | 0, bottom: "{space.100}" | 0, children: readonly Child[]): LayoutFrame {
  return {
    type: "frame",
    name,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "row", gap: "{gap.group}", padding: { ...sides, t: top, b: bottom }, align: "top-left" },
    },
    children,
  }
}

export const roadmap = defineBlock({
  name: "roadmap",
  need: "plan",
  purpose: "Show what is delivered in each period.",
  guidance:
    "Group the items into a few themes and name each theme by its outcome. Give each item a start and an end month as YYYY-MM, the end month included; work that overlaps in time gets its own row in its theme. Choose the period so the plan spans 4 to 12 periods. Milestones are single months on their own track. Set focus to the item or milestone the title is about.",
  layout: "sequence",
  minimum: blockRules({ w: 960 }),
  props: {
    themes: names(["Open new markets", "Grow online sales", "Cut delivery times", "Lower store costs"], {
      min: 1,
      max: 8,
    }),
    items: items(
      ["theme", "label", "start", "end"],
      [
        { theme: "Open new markets", label: "Pilot in the Nordics", start: "2027-01", end: "2027-06" },
        { theme: "Open new markets", label: "Open in Benelux", start: "2027-07", end: "2027-12" },
        { theme: "Open new markets", label: "Open in Germany", start: "2028-01", end: "2028-06" },
        { theme: "Grow online sales", label: "Rebuild the app", start: "2027-01", end: "2027-09" },
        { theme: "Grow online sales", label: "Click and collect", start: "2027-07", end: "2028-03" },
        { theme: "Grow online sales", label: "Loyalty programme", start: "2027-10", end: "2028-06" },
        { theme: "Cut delivery times", label: "Map new routes", start: "2027-01", end: "2027-04" },
        { theme: "Cut delivery times", label: "Open two hubs", start: "2027-05", end: "2027-12" },
        { theme: "Cut delivery times", label: "Same-day delivery", start: "2028-01", end: "2028-06" },
        { theme: "Lower store costs", label: "Energy retrofit", start: "2027-04", end: "2027-12" },
        { theme: "Lower store costs", label: "Self-checkout", start: "2027-10", end: "2028-06" },
      ],
      { min: 1, max: 30 },
    ),
    milestones: items(
      ["label", "date"],
      [
        { label: "Pilot review", date: "2027-06" },
        { label: "Board decides on Germany", date: "2027-12" },
        { label: "First German store", date: "2028-06" },
      ],
      { min: 0, max: 8 },
    ),
    period: choice(periods, "quarter"),
    focus: text("", 'text matching the item or milestone the title is about, or "" to light every item'),
    milestonesName: text("Milestones", "the name of the milestones track"),
  },
  variants: [],
  build: ({ themes, items: given, milestones, period, focus, milestonesName }, kit) => {
    focusIn("roadmap", focus, [...given.map(({ label }) => label), ...milestones.map(({ label }) => label)])
    const stray = given.find(({ theme }) => !themes.includes(theme))
    if (stray !== undefined)
      throw new BlockPropertyError(
        "items",
        `roadmap: ${JSON.stringify(stray.label)} names the theme ${JSON.stringify(stray.theme)}; give one of ${themes.map((each) => JSON.stringify(each)).join(", ")}`,
      )
    const empty = themes.find((theme) => !given.some((item) => item.theme === theme))
    if (empty !== undefined)
      throw new BlockPropertyError(
        "themes",
        `roadmap: the theme ${JSON.stringify(empty)} has no items; give it an item or leave it out`,
      )
    const itemKeys = keysOf(given.map(({ label }) => label))
    const dated = given.map((item, at) => {
      const start = monthOf("roadmap", "items", item.start)
      const end = monthOf("roadmap", "items", item.end) + 1
      if (end <= start)
        throw new BlockPropertyError("items", `roadmap: ${JSON.stringify(item.label)} ends before it starts`)
      return { ...item, key: itemKeys[at]!, start, end, light: lightOf(focus, item.label) }
    })
    const milestoneKeys = keysOf(milestones.map(({ label }) => label))
    const dates = milestones.map((milestone, at) => ({
      ...milestone,
      key: milestoneKeys[at]!,
      month: monthOf("roadmap", "milestones", milestone.date),
      light: lightOf(focus, milestone.label),
    }))
    const earliest = Math.min(...dated.map(({ start }) => start), ...dates.map(({ month }) => month))
    const latest = Math.max(...dated.map(({ end }) => end), ...dates.map(({ month }) => month + 1))
    const { months, first, count, total } = periodsOf("roadmap", period, earliest, latest)
    const placed = dated.map((item) => {
      const span = { from: item.start - first, to: item.end - first }
      const words = wordsOf(span, months, total)
      return {
        ...item,
        span,
        ...words,
        room: { from: Math.min(span.from, words.place.from), to: Math.max(span.to, words.place.to) },
      }
    })

    const header = row("Header", 0, "{space.100}", [
      { type: "frame", name: "Corner", props: { box: nameColumn, sizing: { w: "fixed", h: "fixed" } }, children: [] },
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
    ])

    const boundaries = Array.from({ length: count - 1 }, (_, at) => (at + 1) * months)
    const laneOf = (lane: readonly (typeof placed)[number][], at: number) => {
      const open = boundaries.filter((edge) => lane.every(({ room }) => !(room.from < edge && edge < room.to)))
      return timeGrid(
        `Lane ${String(at + 1)}`,
        lane.flatMap(({ span, place }) => [span, place]),
        total,
        ({ cell, tick }) => [
          ...open.map((edge) =>
            kit.part(
              "gridline",
              { name: `Gridline ${String(edge / months)}`, orientation: "vertical", tone: "gap" },
              { cell: tick(edge) },
            ),
          ),
          ...lane.map(({ key, span, light }) =>
            kit.part("range-bar", { name: `Bar: ${key}`, emphasis: light }, { cell: cell(span) }),
          ),
          ...lane.map(({ key, place, label, align }): LayoutFrame => ({
            type: "frame",
            name: `Item: ${key}`,
            props: {
              cell: cell(place),
              sizing: { w: "fill", h: "hug" },
              layout: {
                mode: "column",
                gap: 0,
                padding: { t: "{space.150}", r: "{space.150}", b: "{space.150}", l: "{space.150}" },
                align: "top-left",
              },
            },
            children: [kit.part("label", { name: `Label: ${key}`, text: label, size: "caption", align })],
          })),
        ],
        0,
        open,
      )
    }

    const themeKeys = keysOf(themes)
    const bandOf = (theme: string, at: number): Child =>
      kit.part(
        "card",
        { name: `Band: ${themeKeys[at]!}` },
        {
          sizing: { w: "fill", h: "hug" },
          layout: {
            mode: "row",
            gap: "{gap.group}",
            padding: sides,
            align: "top-left",
          },
          children: [
            nameOf(kit, `Name column: ${themeKeys[at]!}`, `Name: ${themeKeys[at]!}`, theme, "{space.150}"),
            {
              type: "frame",
              name: "Lanes",
              props: {
                sizing: { w: "fill", h: "hug" },
                layout: { mode: "column", gap: 0, padding: none, align: "top-left" },
              },
              children: rowsOf(placed.filter((item) => item.theme === theme)).map(laneOf),
            },
          ],
        },
      )

    const reach = months * 2
    const notes = dates.map((point) => {
      const span = { from: point.month - first, to: point.month - first + 1 }
      const centre = (span.from + span.to) / 2
      const room = { from: centre - reach / 2, to: centre + reach / 2 }
      const align = room.from < 0 ? "left" : room.to > total ? "right" : "center"
      return { ...point, span, room, align, shown: { from: Math.max(0, room.from), to: Math.min(total, room.to) } }
    })
    const track =
      notes.length === 0
        ? []
        : [
            row("Milestones", "{space.200}", 0, [
              nameOf(kit, "Milestones name column", "Milestones name", milestonesName, 0),
              {
                type: "frame",
                name: "Dates",
                props: {
                  sizing: { w: "fill", h: "hug" },
                  layout: { mode: "column", gap: 0, padding: none, align: "top-left" },
                },
                children: [
                  timeGrid(
                    "Track",
                    notes.map(({ span }) => span),
                    total,
                    ({ cell }) => [
                      kit.part("time-axis", { name: "Axis" }, { cell: cell({ from: 0, to: total }) }),
                      ...notes.map(({ key, span, light }): LayoutFrame => ({
                        type: "frame",
                        name: `Point: ${key}`,
                        props: {
                          cell: cell(span),
                          sizing: { w: "fill", h: "fill" },
                          layout: { mode: "row", gap: 0, padding: none, align: "center-center" },
                        },
                        children: [kit.part("milestone", { name: `Marker: ${key}`, emphasis: light })],
                      })),
                    ],
                  ),
                  ...rowsOf(notes).map((lane, index) =>
                    timeGrid(
                      `Notes ${String(index + 1)}`,
                      lane.map(({ shown }) => shown),
                      total,
                      ({ cell }) =>
                        lane.map(({ key, shown, label, light, align }) =>
                          kit.part(
                            "label",
                            { name: `Note: ${key}`, text: label, size: "caption", emphasis: light, align },
                            { cell: cell(shown) },
                          ),
                        ),
                      "{space.100}",
                    ),
                  ),
                ],
              },
            ]),
          ]

    return {
      type: "frame",
      name: "Roadmap",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{space.050}", padding: none, align: "top-left" },
      },
      children: [header, ...themes.map(bandOf), ...track],
    }
  },
  advice: "Group the activities into a few delivery themes, or split the themes across slides with the same period.",
})
