import {
  itemOrder,
  type ListMarker,
  BlockPropertyError,
  type Item,
  items,
  keysOf,
  counts,
  text,
} from "../block-props.js"
import type { Child, Place } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"

type Window = Item<"focus" | "actions" | "result", "marker">

const windowRules = counts({ windows: 3, fewest: 2, most: 5 })
const actionOrder = itemOrder()
const spans = ["Days 1–30", "Days 31–60", "Days 61–90"] as const
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const noResult = "Result to be agreed"

const linesOf = (said: string) =>
  said
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")

function windowFrame(
  window: Window,
  at: number,
  kit: Kit,
  { planMarker, cell }: { readonly planMarker: ListMarker; readonly cell?: Place["cell"] },
): Child {
  const span = spans[at]!
  const focus = window.focus.trim()
  if (focus === "")
    throw new BlockPropertyError(
      "windows",
      `30-60-90: give ${span} its focus, one verb such as Learn, Decide or Deliver.`,
    )
  const actions = linesOf(window.actions)
  if (actions.length < windowRules.fewest || actions.length > windowRules.most)
    throw new BlockPropertyError(
      "windows",
      `30-60-90: give ${span} two to five actions, one a line, not ${String(actions.length)}. ${actions.length > windowRules.most ? "Move the detail to a plan table." : "A window with one action is a milestone."}`,
    )
  const result = window.result.trim()
  const keys = keysOf(actions)
  const marker = window.marker ?? planMarker
  if (!actionOrder.accepts(marker))
    throw new BlockPropertyError("windows", `30-60-90: set the marker for ${span} to ${actionOrder.type}.`)
  return kit.part(
    "titled-box",
    { name: `Window: ${focus}`, title: `${span}: ${focus}` },
    {
      sizing: { w: "fill", h: "fill" },
      ...(cell === undefined ? {} : { cell }),
      children: [
        {
          type: "frame",
          name: "Actions",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
          },
          children: actions.map((action, index) =>
            kit.part("list-item", {
              name: `Action: ${keys[index]!}`,
              text: action,
              size: "small",
              marker,
              startAt: index + 1,
            }),
          ),
        },
        kit.part(
          "rule",
          { name: "Result", emphasis: "muted" },
          {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "column", gap: "{space.050}", padding: { ...flat, t: "{space.200}" }, align: "top-left" },
            children: [
              kit.part("label", { name: "Result name", text: "Result", size: "small", emphasis: "muted" }),
              result === ""
                ? kit.part("note", { name: `Result words: ${focus}`, text: noResult, emphasis: "muted" })
                : kit.part("note", { name: `Result words: ${focus}`, text: result, emphasis: "emphasised" }),
            ],
          },
        ),
      ],
    },
  )
}

export const thirtySixtyNinety = defineBlock({
  name: "30-60-90",
  need: "plan",
  purpose: "Promise what the first 90 days deliver.",
  guidance:
    "Exactly three windows, days 1–30, 31–60 and 61–90, in that order; the block prints the days. Give each window one focus, a verb that differs from the others (Learn, Decide, Deliver), two to five actions, one a line and each starting with a verb, and the result that closes it: a decision, a deliverable or a milestone. An empty result reads Result to be agreed. For stages of their own lengths use phases, and for horizons without dates use now next later.",
  layout: "grid",
  minimum: { w: "{sizing.thirtySixtyNinety.minimum.w}" },
  props: {
    title: text("", 'the outcome to reach by day 90, or "" if the slide title already states it'),
    windows: items(
      ["focus", "actions", "result"],
      [
        {
          focus: "Learn",
          actions: "Meet every store manager\nReview costs per store\nRide along on deliveries\nMap the order flow",
          result: "Cost and delivery baseline agreed",
        },
        {
          focus: "Decide",
          actions: "Choose three pilot stores\nSet the delivery promise\nAgree the pilot budget\nHire the pilot crews",
          result: "Pilot plan approved by the board",
        },
        {
          focus: "Deliver",
          actions:
            "Train the store crews\nLaunch two-day delivery\nTrack delivery times weekly\nReport first results to the board",
          result: "Two-day delivery live in three stores",
        },
      ],
      { min: 1, max: 6 },
      ["marker"],
      `Set a window's marker to ${actionOrder.type}. Omit it to use the plan's marker.`,
    ),
    marker: actionOrder,
  },
  variants: [],
  build: ({ title, windows, marker }, kit) => {
    if (windows.length !== windowRules.windows)
      throw new BlockPropertyError(
        "windows",
        `30-60-90: give exactly three windows, for days 1–30, 31–60 and 61–90, not ${String(windows.length)}. Stages of other lengths are phases.`,
      )
    const focuses = windows.map(({ focus }) => focus.trim().toLowerCase())
    if (new Set(focuses).size !== focuses.length)
      throw new BlockPropertyError(
        "windows",
        "30-60-90: give each window its own focus, such as Learn, Decide and Deliver.",
      )
    const heading = title.trim()
    const titled = heading !== ""
    return {
      type: "frame",
      name: "First 90 days",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: titled
          ? {
              mode: "grid",
              columns: windows.map(() => ({ fr: 1 })),
              rows: ["hug", "hug"],
              gap: "{gap.group}",
              padding: flat,
            }
          : { mode: "row", gap: "{gap.group}", padding: flat, align: "top-left" },
      },
      children: [
        ...(titled
          ? [
              kit.part(
                "header",
                { name: "Title", text: heading, size: "small" },
                { cell: { row: 0, col: 0, colSpan: windows.length } },
              ),
            ]
          : []),
        ...windows.map((window, at) =>
          windowFrame(window, at, kit, { planMarker: marker, cell: titled ? { row: 1, col: at } : undefined }),
        ),
      ],
    }
  },
  advice: "Keep the actions that close each window and move the detail to a plan table.",
})
