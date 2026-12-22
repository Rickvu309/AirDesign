import {
  pastMost,
  advise,
  BlockPropertyError,
  counts,
  drawBlock,
  filled,
  items,
  keysOf,
  quote,
  text,
} from "../../../tree/index.js"
import { type Child, columnFrame, gridFrame, noPadding, originBox, rowFrame } from "../../../tree/index.js"
import { arrow, box, separator } from "./drawing.js"
import { defineBlock } from "../../../families/kit/index.js"
import { type Lane, type Mark, laneKinds, inkOf, markKinds, tints, marksKey } from "./marks.js"
import { words } from "./words.js"

const rules = counts({ fewest: 3, most: 6, lanes: 4 })
const advice =
  "Split a longer service into one zoomed-in blueprint per phase, or give an overview with one step per phase."
const lineNames = ["Line of interaction", "Line of visibility", "Line of internal interaction"] as const

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `service-blueprint: ${note}`)
}

const laneOf = (value: string | undefined, field: string): Lane | undefined => {
  const said = value?.trim().toLowerCase() ?? ""
  if (said === "") return undefined
  const lane = laneKinds.find((kind) => kind === said)
  return lane ?? refuse(field, `name a lane as customer, frontstage, backstage or support, not ${quote(value!)}`)
}

export const serviceBlueprint = defineBlock({
  name: "service-blueprint",
  evidence: ["Roles and handoffs in a workflow or experience"],
  purpose: "Show what staff and systems do behind each customer step.",
  guidance:
    "Name one persona and one scenario. Give three to six steps in time order, each with its phase and the customer action; steps of one phase sit together. Add per step what the customer meets (evidence), its duration (time), and the frontstage, backstage and support actions; leave a cell empty when nothing happens there. Handoffs go down the column by default. Set direction to up when a result goes back to the customer. Set exchange to frontstage, backstage or support when the link with the preceding action goes both ways. Mark an action with marks: step (the customer action), lane, and mark as truth, unsupported or assumption. Tie each improve note to its step. For your own steps, supply matching marks or an empty marks list.",
  layout: "grid",
  fills: "margins",
  minimum: { w: "{sizing.serviceBlueprint.minimum.w}", h: "{sizing.serviceBlueprint.minimum.h}" },
  fitWidth: true,
  fitHeight: true,
  advice,
  props: {
    title: text("Refunds stall in the test queue", "the finding this blueprint shows"),
    persona: filled("Online shopper", "one persona or segment in one line of text"),
    scenario: filled("returns a faulty kettle", "one scenario in one line of text"),
    lanes: items(
      ["lane"],
      [
        { lane: "Customer actions" },
        { lane: "Frontstage", owner: "Support team" },
        { lane: "Backstage", owner: "Operations" },
        { lane: "Support processes", owner: "IT and finance" },
      ],
      { min: rules.lanes, max: rules.lanes },
      ["owner"],
      "Customer, frontstage, backstage and support, in that order",
    ),
    steps: items(
      ["phase", "customer"],
      [
        {
          phase: "Ask",
          customer: "Reports the fault",
          evidence: "Order page",
          time: "5 min",
          frontstage: "Confirms the fault",
          backstage: "Checks the warranty",
          support: "Logs the claim",
          exchange: "frontstage",
        },
        {
          phase: "Send back",
          customer: "Drops the parcel",
          evidence: "Locker",
          time: "1 day",
          backstage: "Scans the parcel",
          support: "Tracks the parcel",
        },
        {
          phase: "Send back",
          customer: "Waits for news",
          evidence: "Tracking",
          time: "3 days",
          frontstage: "Sends the decision",
          backstage: "Tests the kettle",
          support: "Queues the test",
          direction: "up",
          improve: "Refund at scan",
        },
        {
          phase: "Get refund",
          customer: "Gets the refund",
          evidence: "Bank app",
          time: "5 days",
          frontstage: "Confirms the refund",
          backstage: "Closes the claim",
          support: "Transfers the funds",
          direction: "up",
        },
      ],
      { min: rules.fewest, max: rules.most, deferMax: true, least: 1 },
      ["evidence", "time", "frontstage", "backstage", "support", "direction", "exchange", "improve"],
      advice,
    ),
    marks: items(
      ["step", "lane", "mark"],
      [
        { step: "Waits for news", lane: "customer", mark: "unsupported" },
        { step: "Drops the parcel", lane: "customer", mark: "assumption" },
        { step: "Gets the refund", lane: "customer", mark: "truth" },
      ],
      { min: 0, max: rules.most * rules.lanes, deferMax: true },
      [],
      "Mark is truth, unsupported or assumption",
    ),
  },
  variants: [],
  build: ({ title, persona, scenario, lanes, steps, marks }, kit, _form, width, height) => {
    const laneNames = lanes.map(({ lane }) => lane.trim())
    if (laneNames.some((name) => name === "")) refuse("lanes", "name every lane")
    for (const { phase, customer } of steps) {
      if (phase.trim() === "") refuse("steps", "name the phase of every step")
      if (customer.trim() === "") refuse("steps", "name the customer action of every step with a verb and its object")
    }
    if (steps.length < rules.fewest)
      advise(
        "steps",
        "block-count",
        `a blueprint reads best with ${String(rules.fewest)} to ${String(rules.most)} steps; this gives ${String(steps.length)}. Add the customer steps before and after.`,
      )
    pastMost("steps", steps.length, rules.most, { things: "steps", reads: "a blueprint", fix: `${advice}` })
    const phases = steps.map(({ phase }) => phase.trim())
    const split = phases.find((phase, at) => at > 0 && phases[at - 1] !== phase && phases.slice(0, at).includes(phase))
    if (split !== undefined) refuse("steps", `keep the steps of ${quote(split)} together, in time order`)
    const keys = keysOf(steps.map(({ customer }) => customer.trim()))
    const keyOf = (step: string) => {
      const at = steps.findIndex(({ customer }) => customer.trim() === step.trim())
      if (at === -1) refuse("marks", `${quote(step)} is not a customer action; name the step by its action`)
      if (steps.findLastIndex(({ customer }) => customer.trim() === step.trim()) !== at)
        refuse("marks", `two steps are named ${quote(step)}; give each customer action its own words to mark one`)
      return at
    }
    const marked = new Map<string, Mark>()
    for (const { step, lane, mark } of marks) {
      const col = keyOf(step)
      const kind = laneOf(lane, "marks") ?? refuse("marks", "name the lane of every mark")
      const said = markKinds.find((each) => each === mark.trim().toLowerCase())
      if (said === undefined) refuse("marks", `give each mark as truth, unsupported or assumption, not ${quote(mark)}`)
      if (kind !== "customer" && !steps[col]![kind]?.trim())
        refuse("marks", `${quote(step)} has no ${kind} action to mark`)
      const spot = `${kind} ${String(col)}`
      if (marked.has(spot)) refuse("marks", `give the ${kind} action of ${quote(step)} one mark`)
      marked.set(spot, said!)
    }
    const given = steps.map((step, col) => ({
      key: keys[col]!,
      cells: {
        customer: step.customer.trim(),
        frontstage: step.frontstage?.trim() ?? "",
        backstage: step.backstage?.trim() ?? "",
        support: step.support?.trim() ?? "",
      } satisfies Readonly<Record<Lane, string>>,
      evidence: step.evidence?.trim() ?? "",
      time: step.time?.trim() ?? "",
      improve: step.improve?.trim() ?? "",
      direction: step.direction?.trim().toLowerCase() || "down",
      exchange: laneOf(step.exchange, "steps"),
    }))
    for (const { exchange, key, cells, direction } of given) {
      if (direction !== "up" && direction !== "down") refuse("steps", `set direction in ${quote(key)} to up or down`)
      if (exchange === "customer")
        refuse("steps", `set exchange in ${quote(key)} to the lower lane of the two-way link`)
      if (exchange !== undefined && cells[exchange] === "")
        refuse("steps", `${quote(key)} has no ${exchange} action for its exchange; add it or leave exchange empty`)
    }
    const hasEvidence = given.some(({ evidence }) => evidence !== "")
    const hasTime = given.some(({ time }) => time !== "")
    const hasImprove = given.some(({ improve }) => improve !== "")
    const least = kit.number("{sizing.serviceBlueprint.minimum.h}")
    const grow = height !== undefined && height > least
    const spare = (height ?? least) - least
    const cellHeight = kit.number("{sizing.serviceBlueprint.box}")
    const spacious = spare >= cellHeight
    const span = width ?? kit.number("{layout.region.body.w}")
    const wide = span > kit.number("{sizing.serviceBlueprint.minimum.w}")
    const across = wide && title.trim() === "" ? markKinds.length : 2
    const band = kit.number("{sizing.serviceBlueprint.band}")
    const roomy = span >= (band + kit.number("{space.400}")) * (given.length + 1)
    const large = roomy && spare >= 2 * cellHeight
    const narrow = span < band * given.length
    const gap = roomy ? "{space.500}" : narrow ? "{space.200}" : "{space.300}"
    const rowGap = spacious ? "{space.100}" : wide ? "{space.050}" : "{space.025}"
    const density = large ? "large" : narrow ? "compact" : "regular"
    const fill = { sizing: { w: "fill", h: "hug" } } as const
    const rowOf = (
      name: string,
      head: Child,
      cells: readonly (Child | undefined)[],
      align: "top-left" | "center-left" = "top-left",
      tall = false,
    ) =>
      rowFrame(name, { sizing: { w: "fill", h: tall ? "fill" : "hug" }, gap, align }, [
        head,
        ...cells.map(
          (cell, col) =>
            cell ??
            columnFrame(`${name} empty ${String(col + 1)}`, tall ? { sizing: { w: "fill", h: "fill" } } : fill, []),
        ),
      ])
    const bandLabel = (name: string, label: string, owner = "", lane: Lane = "customer") => {
      const color = inkOf(kit, lane)
      return columnFrame(`Band: ${name}`, { box: originBox(band, 0), sizing: { w: "fixed", h: "hug" } }, [
        words(name, label, { size: "{size.24}", caps: true, bold: true, color, align: "right" }),
        ...(owner === ""
          ? []
          : [words(`${name} owner`, owner, { size: "{size.24}", italic: true, caps: true, color, align: "right" })]),
      ])
    }
    const groups = phases.reduce<{ readonly phase: string; readonly from: number; readonly count: number }[]>(
      (found, phase, step) => {
        const last = found.at(-1)
        return last?.phase === phase
          ? [...found.slice(0, -1), { ...last, count: last.count + 1 }]
          : [...found, { phase, from: step, count: 1 }]
      },
      [],
    )
    const phaseKeys = keysOf(groups.map(({ phase }) => phase))
    const rows: Child[] = [
      gridFrame(
        "Phases",
        {
          sizing: { w: "fill", h: "hug" },
          columns: [{ px: band }, ...given.map(() => ({ fr: 1 }) as const)],
          rows: ["hug"],
          gap,
        },
        groups.map(({ phase, from, count }, group) =>
          drawBlock({
            type: "frame",
            name: `Phase: ${phaseKeys[group]!}`,
            props: {
              cell: { row: 0, col: from + 1, colSpan: count },
              sizing: { w: "fill", h: "hug" },
              layout: { mode: "column", gap: 0, padding: { ...noPadding, b: "{space.050}" }, align: "bottom-left" },
              strokes: [{ kind: "solid", color: { var: "text" } }],
              stroke: { weight: "{stroke.thin}", align: "inside", dash: "solid", sides: { b: "{stroke.thin}" } },
            },
            children: [
              words(`Phase name: ${phaseKeys[group]!}`, phase, { size: large ? "{size.28}" : "{size.24}", bold: true }),
            ],
          }),
        ),
      ),
    ]
    const together = wide && !spacious && hasTime && hasEvidence
    const detail = { size: "{size.24}", color: inkOf(kit, "customer") } as const
    const times = given.map(({ key, time }) =>
      time === ""
        ? undefined
        : words(`Time: ${key}`, time, { ...detail, hug: together, align: together ? "right" : "left" }),
    )
    if (hasTime && !together) rows.push(rowOf("Duration", bandLabel("Time", "Time"), times))
    if (hasEvidence) {
      const label = together ? "Evidence and time" : "Evidence"
      rows.push(
        rowOf(
          "Evidence",
          bandLabel(label, label),
          given.map(({ key, evidence }, col) => {
            const seen = evidence === "" ? undefined : words(`Seen: ${key}`, evidence, detail)
            const time = times[col]
            if (!together || !time) return seen
            return rowFrame(`Evidence: ${key}`, { ...fill, gap: "{space.100}" }, seen ? [seen, time] : [time])
          }),
        ),
      )
    }
    const name = (lane: Lane, key: string) => `${laneNames[laneKinds.indexOf(lane)]!}: ${key}`
    for (const [order, lane] of laneKinds.entries()) {
      if (order > 0) rows.push(separator(kit, lineNames[order - 1]!, order === 2, gap))
      rows.push(
        rowOf(
          `Lane: ${laneNames[order]!}`,
          bandLabel(`Lane: ${laneNames[order]!}`, laneNames[order]!, lanes[order]!.owner?.trim() ?? "", lane),
          given.map(({ key, cells }, col) =>
            cells[lane] === ""
              ? undefined
              : box(kit, name(lane, key), cells[lane], lane, marked.get(`${lane} ${String(col)}`), grow, density),
          ),
          "center-left",
          grow,
        ),
      )
    }
    if (hasImprove)
      rows.push(
        rowOf(
          "Improve",
          bandLabel("Improve", "Improve"),
          given.map(({ key, improve }) =>
            improve === "" ? undefined : words(`Improve: ${key}`, improve, { ...detail, bold: true }),
          ),
        ),
      )
    const arrows: Child[] = [
      ...given
        .slice(1)
        .map(({ key }, step) =>
          arrow(
            `Next: ${given[step]!.key} to ${key}`,
            name("customer", given[step]!.key),
            name("customer", key),
            "next",
            "customer",
          ),
        ),
      ...given.flatMap(({ key, cells, exchange, direction }) => {
        const actions = laneKinds.filter((lane) => cells[lane] !== "")
        return actions.slice(1).map((lane, step) => {
          const above = actions[step]!
          const way = exchange === lane ? "both" : direction === "up" ? "up" : "down"
          const [from, to] = way === "up" ? [lane, above] : [above, lane]
          return arrow(`Link: ${key} ${from} to ${to}`, name(from, key), name(to, key), way, from)
        })
      }),
    ]
    const used = markKinds.flatMap((kind) => {
      const spot = [...marked].find(([, each]) => each === kind)?.[0]
      return spot === undefined ? [] : [{ kind, tint: tints[spot.split(" ")[0] as Lane] }]
    })
    const legend: Child[] = used.length === 0 ? [] : [marksKey(kit, used, across)]
    return columnFrame(
      "Service blueprint",
      {
        box: originBox("{layout.region.body.w}", grow ? height : least),
        sizing: { w: "fixed", h: grow ? "fixed" : "hug" },
        gap: "{space.200}",
      },
      [
        rowFrame("Blueprint top", { sizing: { w: "fill", h: "hug" }, gap: "{space.300}" }, [
          columnFrame("Blueprint heading", { sizing: { w: "fill", h: "hug" }, gap: "{space.050}" }, [
            ...(title.trim() === "" ? [] : [words("Title", title, { size: spacious ? "{size.48}" : "{size.28}" })]),
            words("Persona and scenario", `${persona.trim()} ${scenario.trim()}`, {
              size: "{size.24}",
              italic: true,
            }),
          ]),
          ...legend,
        ]),
        columnFrame("Blueprint", { sizing: { w: "fill", h: grow ? "fill" : "hug" }, gap: rowGap }, rows),
        ...arrows,
      ],
    )
  },
})
