import {
  itemOrder,
  type ListMarker,
  advise,
  BlockPropertyError,
  type Item,
  items,
  keysOf,
  counts,
  text,
} from "../../../tree/index.js"
import { type Child, type Place, columnFrame, noPadding, originBox } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

type Window = Item<"focus" | "actions" | "result", "marker">

const windowRules = counts({ windows: 3, fewest: 2, most: 5 })
const actionOrder = itemOrder()
const spans = ["Days 1–30", "Days 31–60", "Days 61–90"] as const

const linesOf = (said: string) =>
  said
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")

function windowFrame(
  window: Window,
  at: number,
  kit: Kit,
  { key, planMarker, cell }: { readonly key: string; readonly planMarker: ListMarker; readonly cell?: Place["cell"] },
): Child {
  const span = spans[at]!
  const focus = window.focus.trim()
  if (focus === "")
    throw new BlockPropertyError(
      "windows",
      `30-60-90: give ${span} its focus, one verb such as Learn, Decide or Deliver.`,
    )
  const actions = linesOf(window.actions)
  if (actions.length === 0) throw new BlockPropertyError("windows", `30-60-90: give ${span} its actions, one a line.`)
  if (actions.length < windowRules.fewest)
    advise(
      "windows",
      "block-count",
      `${span} has one action, which reads as a milestone. Add the actions that lead to it.`,
    )
  if (actions.length > windowRules.most)
    advise(
      "windows",
      "block-count",
      `${span} has ${String(actions.length)} actions, more than the ${String(windowRules.most)} that read well in a window. Move the detail to a plan table.`,
    )
  const result = window.result.trim()
  const keys = keysOf(actions)
  const marker = window.marker ?? planMarker
  if (!actionOrder.accepts(marker))
    throw new BlockPropertyError("windows", `30-60-90: set the marker for ${span} to ${actionOrder.type}.`)
  return kit.part(
    "titled-box",
    { name: `Window: ${key}`, title: `${span}: ${focus}` },
    {
      sizing: { w: "fill", h: "fill" },
      ...(cell === undefined ? {} : { cell }),
      children: [
        columnFrame(
          "Actions",
          { sizing: { w: "fill", h: "hug" } },
          actions.map((action, index) =>
            kit.part("list-item", {
              name: `Action: ${keys[index]!}`,
              text: action,
              size: "small",
              marker,
              startAt: index + 1,
            }),
          ),
        ),
        ...(result === ""
          ? []
          : [
              kit.part(
                "rule",
                { name: "Result", emphasis: "muted" },
                {
                  sizing: { w: "fill", h: "hug" },
                  layout: {
                    mode: "column",
                    gap: "{space.050}",
                    padding: { ...noPadding, t: "{space.200}" },
                    align: "top-left",
                  },
                  children: [
                    kit.part("label", { name: "Result name", text: "Result", size: "small", emphasis: "muted" }),
                    kit.part("note", { name: `Result words: ${key}`, text: result, emphasis: "emphasised" }),
                  ],
                },
              ),
            ]),
      ],
    },
  )
}

export const thirtySixtyNinety = defineBlock({
  name: "30-60-90",
  evidence: ["Near-term actions or relative horizons"],
  purpose: "Promise what the first 90 days deliver.",
  guidance:
    "Exactly three windows, days 1–30, 31–60 and 61–90, in that order; the block prints the days. Give each window one focus, a verb that differs from the others (Learn, Decide, Deliver), two to five actions, one a line and each starting with a verb, and the result that closes it: a decision, a deliverable or a milestone. Leave a result empty while it is not known: the window then ends with its actions. For stages of their own lengths use phases, and for horizons without dates use now next later.",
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
      advise(
        "windows",
        "block-form",
        "two windows share a focus, so the plan reads as standing still. Give each window its own, such as Learn, Decide and Deliver.",
      )
    const windowKeys = keysOf(windows.map(({ focus }) => focus))
    const heading = title.trim()
    const titled = heading !== ""
    return {
      type: "frame",
      name: "First 90 days",
      props: {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        layout: titled
          ? {
              mode: "grid",
              columns: windows.map(() => ({ fr: 1 })),
              rows: ["hug", "hug"],
              gap: "{gap.group}",
              padding: noPadding,
            }
          : { mode: "row", gap: "{gap.group}", padding: noPadding, align: "top-left" },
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
          windowFrame(window, at, kit, {
            key: windowKeys[at]!,
            planMarker: marker,
            cell: titled ? { row: 1, col: at } : undefined,
          }),
        ),
      ],
    }
  },
  advice: "Keep the actions that close each window and move the detail to a plan table.",
})
