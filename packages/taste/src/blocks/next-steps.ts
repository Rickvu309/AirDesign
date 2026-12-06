import type { Resolved } from "@airdesign/doom"

import {
  itemOrder,
  type ListMarker,
  BlockPropertyError,
  type Item,
  items,
  keysOf,
  text,
  counts,
} from "../block-props.js"
import { type Child, type LayoutFrame, columnFrame, gridFrame, originBox } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock, type Laid } from "./define-block.js"
import { none, ruledHeading, stacked } from "./table.js"

type Step = Item<"step" | "owner" | "date" | "party">

const stepRules = counts({ most: 7, lines: 3 })
const noOwner = "Owner to be agreed"
const noDate = "Date to be agreed"

const linesOf = (words: string) =>
  words
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")

function partiesOf(steps: readonly Step[]) {
  const parties: { readonly name: string; readonly steps: Step[] }[] = []
  for (const step of steps) {
    const name = step.party.trim()
    const last = parties.at(-1)
    if (last !== undefined && last.name === name) last.steps.push(step)
    else parties.push({ name, steps: [step] })
  }
  const names = parties.map(({ name }) => name)
  const repeated = names.find((name, at) => names.indexOf(name) !== at)
  if (repeated !== undefined)
    throw new BlockPropertyError(
      "steps",
      `next-steps: list the steps of ${JSON.stringify(repeated)} together, one party after another, in the same order on every slide.`,
    )
  if (names.length > 1 && names.includes(""))
    throw new BlockPropertyError("steps", "next-steps: name the party of every step, or leave every party empty.")
  return parties
}

const columnGap = "{space.300}"

type StepGrid = (name: string, children: readonly Child[], ruled?: boolean) => Child
type MetaGrid = (children: readonly Child[]) => LayoutFrame

function columnHeadings(kit: Kit, grid: StepGrid): Child {
  const headings = [
    { name: "Step header", text: "Step" },
    { name: "Owner header", text: "Owner" },
    { name: "Date header", text: "Due date" },
  ]
  return ruledHeading(
    kit,
    "Column headings",
    [
      grid(
        "Labels",
        headings.map((props, at) => kit.part("cell", { ...props, role: "head" }, { cell: { row: 0, col: at + 1 } })),
      ),
    ],
    { sizing: { w: "fill", h: "hug" }, layout: { ...stacked, padding: { ...none, b: "{space.100}" } } },
  )
}

const dateOf = (step: Step) => step.date.trim() || noDate

function stepFrame(
  step: Step,
  key: string,
  at: number,
  kit: Kit,
  marker: ListMarker,
  grid: StepGrid,
  meta: MetaGrid,
  ruled: boolean,
): Child {
  const [action, ...points] = linesOf(step.step)
  if (action === undefined)
    throw new BlockPropertyError(
      "steps",
      `next-steps: write step ${String(at)} as an action, verb first, with its sub-points on the lines below it.`,
    )
  return grid(
    `Step: ${key}`,
    [
      kit.part("marker-number", { name: "Marker", number: at }, { cell: { row: 0, col: 0 } }),
      columnFrame("Words", { sizing: { w: "fill", h: "hug" }, gap: "{gap.related}", cell: { row: 0, col: 1 } }, [
        kit.part("label", { name: "Action", text: action, size: "body2" }),
        ...keysOf(points).map((point, index) =>
          kit.part("list-item", {
            name: `Point: ${point}`,
            text: points[index]!,
            emphasis: "muted",
            size: "small",
            marker,
            startAt: index + 1,
          }),
        ),
      ]),
      meta([
        kit.part("label", { name: "Owner", text: step.owner.trim() || noOwner, size: "body2" }),
        kit.part("label", { name: "Date", text: dateOf(step), emphasis: "muted", size: "body2" }),
      ]),
    ],
    ruled,
  )
}

const wrappedLines = (node: Resolved): readonly number[] => [
  ...(node.text === null ? [] : [node.text.lines.length]),
  ...node.children.flatMap(wrappedLines),
]

function fitSteps({ drawn }: Laid) {
  const longest = Math.max(0, ...wrappedLines(drawn))
  if (longest > stepRules.lines)
    throw new BlockPropertyError(
      "steps",
      `next-steps: a step wraps to ${String(longest)} lines at ${String(Math.floor(drawn.box.w))} px and a step reads in at most ${String(stepRules.lines)}. Shorten it, or split it into two steps.`,
    )
}

export const nextSteps = defineBlock({
  name: "next-steps",
  need: "plan",
  purpose: "End with the actions that start the work.",
  guidance:
    "Lead with a heading that says what the steps add up to. Write each step as an action, verb first, worded the same way across steps, and give it the owner and the date. Leave an owner or date empty while it is still to be agreed and the block says so. Extra lines in a step are its sub-points, one level deep. To group the steps by organisation, such as the client and the project team, name the party on every step and keep each party's steps together. Seven steps is the most: a full schedule belongs in a plan table or a roadmap.",
  layout: "sequence",
  minimum: { w: "{sizing.nextSteps.minimum.w}" },
  props: {
    heading: text("Five steps set up the Benelux launch by March"),
    steps: items(
      ["step", "owner", "date", "party"],
      [
        { step: "Sign the two Benelux staffing agencies", owner: "Jonas", date: "15 Jan 2027", party: "" },
        {
          step: "Size demand by city and income band\nUse the Nordic pilot's basket data",
          owner: "Ana",
          date: "29 Jan 2027",
          party: "",
        },
        { step: "Price the first ten store leases", owner: "Lea", date: "12 Feb 2027", party: "" },
        { step: "Bring the launch plan to the board", owner: "Ana", date: "26 Feb 2027", party: "" },
        { step: "Appoint the Benelux country manager", owner: "", date: "12 Mar 2027", party: "" },
      ],
      { min: 1, max: 12 },
    ),
    marker: itemOrder(),
  },
  variants: [],
  build: ({ heading, steps, marker }, kit) => {
    if (steps.length > stepRules.most)
      throw new BlockPropertyError(
        "steps",
        `next-steps: show at most ${String(stepRules.most)} steps. Keep the ones that start the work and give the rest a plan table with owners and dates, or a roadmap.`,
      )
    const parties = partiesOf(steps)
    const dateWidth = Math.min(
      kit.number("{layout.region.steps.dateMax}"),
      Math.ceil(
        Math.max(kit.labelSize("Due date", "label").w, ...steps.map((step) => kit.labelSize(dateOf(step), "body2").w)),
      ),
    )
    const grid: StepGrid = (name, children, ruled = false) =>
      kit.part(
        "row",
        { name, rule: ruled ? "bottom" : "none" },
        {
          sizing: { w: "fill", h: "hug" },
          layout: {
            mode: "grid",
            columns: [{ px: kit.number("{part.marker-number.size}") }, { fr: 2 }, { fr: 1 }, { px: dateWidth }],
            rows: ["hug"],
            gap: columnGap,
            padding: { ...none, b: ruled ? "{space.100}" : 0 },
          },
          children,
        },
      )
    const meta: MetaGrid = (children) =>
      gridFrame(
        "Meta",
        {
          sizing: { w: "fill", h: "hug" },
          cell: { row: 0, col: 2, colSpan: 2 },
          columns: [{ fr: 1 }, { px: dateWidth }],
          rows: ["hug"],
          gap: columnGap,
        },
        children,
      )
    const stepKeys = new Map(
      keysOf(steps.map(({ step }) => linesOf(step)[0] ?? "")).map((key, at) => [steps[at]!, key]),
    )
    let at = 0
    const stacked = (name: string, children: readonly Child[]): LayoutFrame =>
      columnFrame(name, { sizing: { w: "fill", h: "hug" }, gap: "{space.200}" }, children)
    const framed = (party: (typeof parties)[number]) =>
      party.steps.map((step, index) =>
        stepFrame(step, stepKeys.get(step)!, (at += 1), kit, marker, grid, meta, index + 1 < party.steps.length),
      )
    const listed: readonly Child[] =
      parties.length === 1 && parties[0]!.name === ""
        ? [stacked("Steps", framed(parties[0]!))]
        : keysOf(parties.map(({ name }) => name)).map((key, index) =>
            stacked(`Party: ${key}`, [
              kit.part("header", { name: "Name", text: parties[index]!.name, size: "small" }),
              ...framed(parties[index]!),
            ]),
          )
    return columnFrame(
      "Next steps",
      { box: originBox("{layout.region.steps.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.group}" },
      [
        ...(heading.trim() === ""
          ? []
          : [kit.part("header", { name: "Heading", text: heading.trim(), lastWords: "together" })]),
        columnHeadings(kit, grid),
        ...listed,
      ],
    )
  },
  advice: "Keep the steps that start the work and give the rest a plan table with owners and dates.",
  fit: fitSteps,
})
