import { BlockPropertyError, choice, focusIn, type Item, items, keysOf, text, counts } from "../../../tree/index.js"
import {
  drawBlock,
  type Child,
  columnFrame,
  gridFrame,
  type LayoutFrame,
  originBox,
  rowFrame,
} from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ roomySteps: 4, rowSteps: 6, steps: 10, columns: 8, together: 4 })

type Step = Item<"name" | "how", "phase" | "parallel">

const refuse = (note: string): never => {
  throw new BlockPropertyError("steps", `process-flow: ${note}`)
}

const runs = (said: readonly string[]): readonly (readonly number[])[] =>
  said.reduce<number[][]>((all, word, at) => {
    const last = all.at(-1)
    if (last !== undefined && word !== "" && said[last[0]!] === word) last.push(at)
    else all.push([at])
    return all
  }, [])

function checkOnce(said: readonly string[], field: string) {
  const starts = runs(said).map((run) => said[run[0]!]!)
  const twice = starts.find((word, at) => word !== "" && starts.indexOf(word) !== at)
  if (twice !== undefined)
    refuse(`the steps with ${field} "${twice}" are apart; list the steps of one ${field} next to each other`)
}

function columnsOf(steps: readonly Step[]): readonly (readonly number[])[] {
  const phases = steps.map(({ phase }) => phase?.trim() ?? "")
  const together = steps.map(({ parallel }) => parallel?.trim() ?? "")
  if (phases.some((each) => each !== "") && phases.some((each) => each === ""))
    refuse("give every step its phase, or leave phase out of every step")
  checkOnce(phases, "phase")
  checkOnce(together, "parallel")
  const columns = runs(together)
  columns.forEach((column, at) => {
    if (column.length > rules.together)
      refuse(`${String(column.length)} steps run in parallel; keep ${String(rules.together)} at most side by side`)
    if (column.length > 1 && (columns[at + 1]?.length ?? 1) > 1)
      refuse("two parallel sets follow each other; put the step where they join between them")
    if (new Set(column.map((step) => phases[step])).size > 1)
      refuse(`the parallel steps "${together[column[0]!]!}" sit in two phases; keep a parallel set in one phase`)
  })
  if (columns.length > rules.columns)
    refuse(
      `the flow is ${String(columns.length)} steps long; keep ${String(rules.columns)} at most in one row, or split it across slides at a phase`,
    )
  if (columns.length < 2) refuse("give the flow at least two steps in a row")
  return columns
}

function branchedFlow(steps: readonly Step[], focus: string, kit: Kit): LayoutFrame {
  const columns = columnsOf(steps)
  const keys = keysOf(steps.map(({ name, how }) => (name.trim() === "" ? how : name)))
  const phases = steps.map(({ phase }) => phase?.trim() ?? "")
  const phased = phases[0] !== ""
  const gap = kit.number(columns.length > rules.rowSteps ? "{space.400}" : "{space.800}")
  const row = phased ? 2 : 0
  const headings = (phased ? runs(columns.map((column) => phases[column[0]!]!)) : []).map((run) => {
    const phase = phases[columns[run[0]!]![0]!]!
    return kit.part(
      "rule",
      { name: `Phase: ${phase}`, side: "bottom", emphasis: "muted" },
      {
        sizing: { w: "fill", h: "fill" },
        cell: { row: 0, col: run[0]! * 2, colSpan: run.length * 2 - 1 },
        layout: {
          mode: "column",
          gap: 0,
          padding: { t: 0, r: 0, b: "{space.100}", l: 0 },
          align: "bottom-left",
        },
        children: [kit.part("label", { name: `Phase name: ${phase}`, text: phase, size: "subheading" })],
      },
    )
  })
  const hows = columns.map((column) => [...new Set(column.map((step) => steps[step]!.how.trim()))])
  const inside = (at: number) => hows[at]!.length > 1
  const tracks = columns.flatMap((_, at) => [
    { fr: inside(at) ? kit.number("{layout.region.processFlow.describedShare}") : 1 },
    ...(at === columns.length - 1 ? [] : [{ px: gap }]),
  ])
  const crowded = columns.length > rules.rowSteps
  const boxes = columns.map((column, at) =>
    columnFrame(
      `Column ${String(at + 1)}`,
      { sizing: { w: "fill", h: "fill" }, gap: "{space.200}", align: "center-center", cell: { row, col: at * 2 } },
      column.map((step) =>
        kit.part(
          "node",
          {
            name: keys[step]!,
            text: steps[step]!.name.trim(),
            ...(inside(at) ? { does: steps[step]!.how, size: "detail" } : { textPart: "label", size: "small" }),
            align: "center",
            inset: crowded ? "compact" : "default",
            tone: keys[step] === focus ? "light" : "quiet",
            emphasis: keys[step] === focus ? "emphasised" : "default",
          },
          { sizing: { w: "fill", h: "hug" } },
        ),
      ),
    ),
  )
  const captions = columns.flatMap((column, at) =>
    inside(at) || hows[at]![0] === ""
      ? []
      : [
          kit.part(
            "caption",
            { name: `${keys[column[0]!]!} how`, text: hows[at]![0]!, size: crowded ? "compact" : "regular" },
            { sizing: { w: "fill", h: "hug" }, cell: { row: row + 2, col: at * 2 } },
          ),
        ],
  )
  const arrows = columns
    .slice(1)
    .flatMap((column, at) =>
      columns[at]!.flatMap((from) =>
        column.map((to) =>
          kit.part("flow-arrow", { name: `${keys[from]!} to ${keys[to]!}`, from: keys[from]!, to: keys[to]! }),
        ),
      ),
    )
  const apart = { px: kit.number("{space.300}") }
  return gridFrame(
    "Process flow",
    {
      box: originBox("{layout.region.body.w}", 0),
      sizing: { w: "fixed", h: "hug" },
      columns: tracks,
      rows: [...(phased ? ["hug" as const, apart] : []), "hug", apart, "hug"],
    },
    [...headings, ...boxes, ...captions, ...arrows],
  )
}

function stackedFlow(steps: readonly Step[], focus: string, kit: Kit): LayoutFrame {
  const slots = columnsOf(steps)
  const keys = keysOf(steps.map(({ name, how }) => (name.trim() === "" ? how : name)))
  const phases = steps.map(({ phase }) => phase?.trim() ?? "")
  const groups = runs(slots.map((slot) => phases[slot[0]!]!))
  const gap = kit.number("{space.300}")
  const fewest = kit.number("{layout.region.processFlow.wordChars}")
  const widest = (step: number) =>
    Math.max(fewest, ...`${steps[step]!.name} ${steps[step]!.how}`.split(/\s+/u).map((word) => word.length))
  const columns = groups.flatMap((group, at) => [
    { fr: Math.max(...group.map((slot) => slots[slot]!.reduce((sum, step) => sum + widest(step), 0))) },
    ...(at === groups.length - 1 ? [] : [{ px: gap }]),
  ])
  const nodeOf = (step: number) => {
    const { name, how } = steps[step]!
    const said = [name.trim() === "" ? "" : `**${name.trim()}**`, how.trim()].filter((each) => each !== "").join(" ")
    return kit.part(
      "node",
      {
        name: keys[step]!,
        text: said,
        size: "detail",
        inset: "compact",
        weight: "regular",
        tone: keys[step] === focus ? "light" : "quiet",
        emphasis: keys[step] === focus ? "emphasised" : "default",
      },
      { sizing: { w: "fill", h: "hug" } },
    )
  }
  const phaseOf = (group: readonly number[]) => phases[slots[group[0]!]![0]!]!
  const headings = groups.map((group, at) =>
    kit.part(
      "rule",
      { name: `Phase: ${phaseOf(group)}`, side: "bottom", emphasis: "muted" },
      {
        sizing: { w: "fill", h: "fill" },
        cell: { row: 0, col: at * 2 },
        layout: { mode: "column", gap: 0, padding: { t: 0, r: 0, b: "{space.100}", l: 0 }, align: "bottom-left" },
        children: [
          kit.part("label", { name: `Phase name: ${phaseOf(group)}`, text: phaseOf(group), size: "heading-compact" }),
        ],
      },
    ),
  )
  const phaseColumns = groups.map((group, at) =>
    columnFrame(
      `Phase column: ${phaseOf(group)}`,
      { sizing: { w: "fill", h: "hug" }, gap: "{space.300}", align: "top-left", cell: { row: 2, col: at * 2 } },
      group.map((slot) =>
        rowFrame(
          `Slot ${String(slot + 1)}`,
          { sizing: { w: "fill", h: "hug" }, gap: "{space.200}", align: "top-left" },
          slots[slot]!.map(nodeOf),
        ),
      ),
    ),
  )
  const link = (from: number, to: number, direction: "down" | "right") =>
    kit.part("flow-arrow", { name: `${keys[from]!} to ${keys[to]!}`, from: keys[from]!, to: keys[to]!, direction })
  const arrows = slots.slice(1).flatMap((slot, at) => {
    const down = phases[slot[0]!] === phases[slots[at]![0]!]
    return slots[at]!.flatMap((from) => slot.map((to) => link(from, to, down ? "down" : "right")))
  })
  return gridFrame(
    "Process flow",
    {
      box: originBox("{layout.region.body.w}", 0),
      sizing: { w: "fixed", h: "hug" },
      columns,
      rows: ["hug", { px: kit.number("{space.200}") }, "hug"],
    },
    [...headings, ...phaseColumns, ...arrows],
  )
}

function focusedKey(steps: readonly Step[], focus: string): string {
  if (focus === "") return ""
  const names = steps.map(({ name }) => name.trim())
  const found = names.filter((name) => name === focus.trim()).length
  if (found > 1)
    throw new BlockPropertyError(
      "focus",
      `process-flow: ${String(found)} steps are named "${focus}"; give the step you mean its own name`,
    )
  focusIn("process-flow", focus.trim(), names)
  return keysOf(steps.map(({ name, how }) => (name.trim() === "" ? how : name)))[names.indexOf(focus.trim())]!
}

export const processFlow = defineBlock({
  name: "process-flow",
  evidence: ["Steps in order or repeated in a loop"],
  purpose: "Connect process steps, in phases, with parallel steps that join again.",
  guidance:
    "Name each step with a verb and its object, or with its kind, such as Step or Thought, when how says what it does. Focus marks one step. Give phase to group steps under headings. Give steps next to each other the same parallel word when they run at once: the step before fans out to them and they join at the step after. Choose chevron for a continuous row of steps.",
  layout: "sequence",
  minimum: { w: "{sizing.processFlow.minimum.w}" },
  props: {
    steps: items(
      ["name", "how"],
      [
        { name: "Take the order", how: "Stores, web and app feed one queue" },
        { name: "Pick and pack", how: "Warehouse team, within two hours" },
        { name: "Hand to carrier", how: "Two carriers, one daily pickup" },
        { name: "Deliver", how: "Next day for 94% of parcels" },
      ],
      { min: 3, max: rules.steps },
      ["phase", "parallel"],
    ),
    focus: text("Pick and pack"),
    variant: choice(["arrows", "chevron"], "arrows"),
  },
  variants: ["chevron"],
  forms: ["row", "stacked"],
  build: ({ steps, focus, variant }, kit, form) => {
    const branched =
      steps.length > rules.rowSteps ||
      steps.some(({ phase, parallel }) => (phase?.trim() ?? "") !== "" || (parallel?.trim() ?? "") !== "")
    const key = focusedKey(steps, focus)
    if (branched && variant === "chevron")
      refuse("chevrons draw one row of up to six steps; set variant to arrows for phases or parallel steps")
    if (branched && form === "stacked" && steps.every(({ phase }) => (phase?.trim() ?? "") !== ""))
      return stackedFlow(steps, key, kit)
    if (branched) return branchedFlow(steps, key, kit)
    const names = steps.map(({ name }) => name)
    const twice = names.find((name, at) => names.indexOf(name) !== at)
    if (twice !== undefined)
      refuse(`two steps are named "${twice}"; give each step its own name, or a phase to show them as kinds`)
    const current = names.indexOf(focusIn("process-flow", focus, names))
    const roomy = steps.length <= rules.roomySteps
    const chevrons = variant === "chevron"
    const showStatus = !chevrons && current >= 0
    const gap = chevrons ? "{space.050}" : roomy ? "{space.800}" : "{space.900}"
    const along = { sizing: { w: "fill", h: "hug" }, gap } as const
    const keys = keysOf(names)
    return columnFrame(
      "Process flow",
      {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        gap: showStatus ? "{space.200}" : "{gap.group}",
      },
      [
        ...(showStatus
          ? [
              rowFrame(
                "Step status",
                along,
                keys.map((key, at) =>
                  kit.part("caption", {
                    name: `${key} status`,
                    text: at < current ? "Done" : at === current ? "Current" : "Upcoming",
                    size: "compact",
                    weight: "bold",
                    emphasis: at === current ? "emphasised" : "default",
                  }),
                ),
              ),
            ]
          : []),
        rowFrame("Steps", along, [
          ...steps.map(({ name }, at) => {
            const step = {
              name: keys[at]!,
              text: name,
              tone: at <= current ? "light" : "quiet",
              emphasis: at === current ? "emphasised" : "default",
            }
            if (chevrons) {
              const first = at === 0
              const chevron = kit.part("chevron", { ...step, tail: first ? "flat" : "notched" })
              return drawBlock({
                ...chevron,
                props: { ...chevron.props, geometry: { kind: "preset", name: first ? "homePlate" : "chevron" } },
              })
            }
            const tone = at < current ? "soft" : step.tone
            return kit.part(
              "node",
              { ...step, tone, textPart: "label", size: roomy ? "regular" : "small" },
              {
                sizing: { w: "fill", h: "fill", minH: roomy && !showStatus ? "{sizing.step}" : "{sizing.step.small}" },
              },
            )
          }),
          ...(chevrons
            ? []
            : keys
                .slice(1)
                .map((key, at) =>
                  kit.part("flow-arrow", { name: `${keys[at]!} to ${key}`, from: keys[at]!, to: key }),
                )),
        ]),
        rowFrame(
          "Hows",
          along,
          steps.map(({ how }, at): Child => {
            const caption = kit.part("caption", { name: `${keys[at]!} how`, text: how })
            return chevrons
              ? columnFrame(
                  `${keys[at]!} detail`,
                  { sizing: { w: "fill", h: "hug" }, padding: { t: 0, r: "{space.200}", b: 0, l: 0 } },
                  [caption],
                )
              : caption
          }),
        ),
      ],
    )
  },
})
