import { numberVariable, type Resolved } from "@airdesign/doom"
import { itemOrder, type ListMarker, BlockPropertyError, focusIn, items, text, keysOf, counts } from "../block-props.js"
import { type Child, drawBlock, type LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock, type Laid } from "./define-block.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const band = { mode: "row", gap: "{gap.related}", padding: flat, align: "top-left" } as const
const under = { mode: "column", gap: "{gap.related}", padding: flat, align: "top-left" } as const

const rules = counts({ nameLines: 2 })

const toBeDefined = "To be defined"
const toBeConfirmed = "To be confirmed"
const grouping =
  "Group the phases into three to five stages with the detail as activities, or show the plan as a timeline or roadmap."

const wordsIn = (node: Resolved): string =>
  (node.text?.lines ?? []).map((line) => line.runs.map((run) => run.text).join("")).join(" ")

function fitPhases({ drawn, variables }: Laid) {
  const chevrons = drawn.children[0]?.children ?? []
  const first = chevrons[0]
  const minAspect = numberVariable(variables, "layout.region.phases.minChevronAspect")
  if (first !== undefined && first.box.w < first.box.h * minAspect)
    throw new BlockPropertyError(
      "phases",
      `phases: ${String(chevrons.length)} phases leave each chevron ${String(Math.round(first.box.w))} px wide and ${String(Math.round(first.box.h))} px tall, and a chevron reads as an arrow only while it is at least twice as wide as it is tall. ${grouping}`,
    )
  for (const chevron of chevrons) {
    const lines = chevron.text?.lines.length ?? 0
    if (lines > rules.nameLines)
      throw new BlockPropertyError(
        "phases",
        `phases: "${wordsIn(chevron)}" takes ${String(lines)} lines inside its chevron, which holds ${String(rules.nameLines)}. Name the phase with a verb and its object. ${grouping}`,
      )
  }
}

const rowOf = (name: string, children: readonly Child[]): LayoutFrame => ({
  type: "frame",
  name,
  props: { sizing: { w: "fill", h: "hug" }, layout: band },
  children,
})

export const stateOf = (at: number, now: number) => (now < 0 ? "" : at < now ? "Done" : at === now ? "Now" : "Later")

const standing = (dates: string, dated: boolean, state: string) =>
  [state, dated ? (dates.trim() === "" ? toBeConfirmed : dates) : ""].filter((each) => each !== "").join(" · ")

const detail = (
  { dates, activities }: { readonly dates: string; readonly activities: string },
  key: string,
  { dated, state, marker }: { readonly dated: boolean; readonly state: string; readonly marker: ListMarker },
  kit: Kit,
): Child => {
  const line = standing(dates, dated, state)
  return {
    type: "frame",
    name: `Detail: ${key}`,
    props: { sizing: { w: "fill", h: "hug" }, layout: under },
    children: [
      ...(line === "" ? [] : [kit.part("caption", { name: `Standing: ${key}`, text: line, size: "label" })]),
      kit.part("list-item", {
        name: `Activities: ${key}`,
        text: activities.trim() === "" ? toBeDefined : activities,
        size: "caption",
        marker,
      }),
    ],
  }
}

export const phases = defineBlock({
  name: "phases",
  need: "plan",
  purpose: "Stage a programme over time.",
  guidance:
    "Name each phase with a verb and its object, three to five phases in time order. Set focus to the phase the programme is in now: it is marked Now, the phases before it Done and the rest Later. Write each phase's activities as imperative verb phrases in the same form, one per line, and give each phase its dates. Activities are numbered as steps in order; set marker to bullet when their order does not matter.",
  layout: "sequence",
  minimum: { w: "{sizing.phases.minimum.w}" },
  props: {
    phases: items(
      ["name", "dates", "activities"],
      [
        {
          name: "Pilot in the Nordics",
          dates: "Q1–Q2 2027",
          activities:
            "Open 40 stores in two regions\nRead margin and visits monthly\nWrite the playbook with the store teams",
        },
        {
          name: "Open in Benelux",
          dates: "Q3 2027",
          activities: "Sign the two staffing agencies\nPrice the first ten leases\nOpen 40 stores for $14M",
        },
        {
          name: "Enter Germany",
          dates: "Q4 2027–Q2 2028",
          activities: "Take the Germany decision to the board\nHire 120 roles in two hubs\nOpen the first 30 stores",
        },
      ],
      { min: 3, max: 10 },
    ),
    focus: text("Open in Benelux"),
    marker: itemOrder("number"),
  },
  variants: [],
  build: ({ phases, focus, marker }, kit) => {
    const names = phases.map(({ name }) => name)
    const twice = names.find((name, at) => names.indexOf(name) !== at)
    if (twice !== undefined)
      throw new BlockPropertyError("phases", `phases: two phases are named "${twice}"; give each phase its own name`)
    const now = names.indexOf(focusIn("phases", focus, names))
    const dated = phases.some(({ dates }) => dates.trim() !== "")
    const keys = keysOf(names)
    return {
      type: "frame",
      name: "Phases",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "top-left" },
      },
      children: [
        rowOf(
          "Band",
          phases.map(({ name }, at) => {
            const first = at === 0
            const chevron = kit.part("chevron", {
              name: `Phase: ${keys[at]!}`,
              text: name,
              tail: first ? "flat" : "notched",
              tone: now >= 0 && at <= now ? "light" : "quiet",
              emphasis: at === now ? "emphasised" : "default",
            })
            return drawBlock({
              ...chevron,
              props: { ...chevron.props, geometry: { kind: "preset", name: first ? "homePlate" : "chevron" } },
            })
          }),
        ),
        rowOf(
          "Details",
          phases.map((phase, at) => detail(phase, keys[at]!, { dated, state: stateOf(at, now), marker }, kit)),
        ),
      ],
    }
  },
  fit: fitPhases,
})
