import { BlockPropertyError, counts, drawBlock, filled, items, keysOf, quote, text } from "../../../tree/index.js"
import {
  type Child,
  type TemplateNode,
  columnFrame,
  gridFrame,
  noPadding,
  originBox,
  rowFrame,
} from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ fewest: 3, most: 6, lanes: 4 })
const advice =
  "Split a longer service into one zoomed-in blueprint per phase, or give an overview with one step per phase."
const laneKinds = ["customer", "frontstage", "backstage", "support"] as const
type Lane = (typeof laneKinds)[number]
const markKinds = ["truth", "unsupported", "assumption"] as const
type Mark = (typeof markKinds)[number]
const markWords: Readonly<Record<Mark, string>> = {
  truth: "Moment of truth",
  unsupported: "Unsupported moment",
  assumption: "Assumption",
}
const lineNames = ["Line of interaction", "Line of visibility", "Line of internal interaction"] as const

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `service-blueprint: ${note}`)
}

const tints: Readonly<
  Record<Lane, { readonly color: "accent1" | "text2"; readonly full: `{${string}}`; readonly pale: `{${string}}` }>
> = {
  customer: {
    color: "accent1",
    full: "{layout.region.serviceBlueprint.customerTint}",
    pale: "{layout.region.serviceBlueprint.customerPale}",
  },
  frontstage: {
    color: "text2",
    full: "{layout.region.serviceBlueprint.staffTint}",
    pale: "{layout.region.serviceBlueprint.staffPale}",
  },
  backstage: {
    color: "text2",
    full: "{layout.region.serviceBlueprint.staffTint}",
    pale: "{layout.region.serviceBlueprint.staffPale}",
  },
  support: {
    color: "text2",
    full: "{layout.region.serviceBlueprint.supportTint}",
    pale: "{layout.region.serviceBlueprint.supportPale}",
  },
}

const ringOf = (mark: Mark | undefined): Pick<NonNullable<TemplateNode["props"]>, "strokes" | "stroke"> =>
  mark === "truth"
    ? {
        strokes: [{ kind: "solid", color: { var: "accent1" } }],
        stroke: { weight: "{stroke.heavy}", align: "inside", dash: "solid" },
      }
    : mark === "unsupported"
      ? {
          strokes: [{ kind: "solid", color: { var: "text2" } }],
          stroke: { weight: "{stroke.thin}", align: "inside", dash: "dash" },
        }
      : {}

function box(kit: Kit, name: string, words: string, lane: Lane, mark: Mark | undefined): Child {
  const tint = tints[lane]
  return drawBlock({
    type: "frame",
    name,
    props: {
      box: originBox(0, "{sizing.serviceBlueprint.box}"),
      sizing: { w: "fill", h: "fixed" },
      layout: {
        mode: "column",
        gap: 0,
        padding: { t: "{space.025}", r: "{space.100}", b: "{space.025}", l: "{space.100}" },
        align: "center-left",
      },
      fills: [
        {
          kind: "solid",
          color: { var: tint.color },
          opacity: kit.number(mark === "assumption" ? tint.pale : tint.full),
        },
      ],
      ...ringOf(mark),
    },
    children: [
      kit.part(
        "label",
        { name: `${name} words`, text: words, size: "caption" },
        { sizing: { w: "fill", h: "hug" } },
      ) as TemplateNode,
    ],
  })
}

function separator(kit: Kit, name: string, heavy: boolean): Child {
  return rowFrame(`${name} band`, { sizing: { w: "fill", h: "hug" }, gap: "{space.300}", align: "center-left" }, [
    kit.part(
      "label",
      { name: `${name} name`, text: name, size: "caption", emphasis: "muted" },
      { box: originBox(kit.number("{sizing.serviceBlueprint.band}"), 0), sizing: { w: "fixed", h: "hug" } },
    ),
    drawBlock({
      type: "shape",
      name,
      props: {
        box: originBox(0, 0),
        sizing: { w: "fill", h: "fixed" },
        geometry: { kind: "path", d: "M0 0H1" },
        fills: [],
        strokes: [{ kind: "solid", color: { var: "text2" } }],
        stroke: { weight: heavy ? "{stroke.heavy}" : "{stroke.thin}", align: "center", dash: heavy ? "solid" : "dash" },
      },
    }),
  ])
}

function arrow(name: string, from: string, to: string, down: boolean, both: boolean): Child {
  return drawBlock({
    type: "shape",
    name,
    props: {
      strokes: [{ kind: "solid", color: { var: "text2" } }],
      stroke: { weight: "{stroke.thin}", align: "center", dash: "solid" },
      geometry: {
        kind: "line",
        start: { node: from as never, site: down ? "b" : "r" },
        end: { node: to as never, site: down ? "t" : "l" },
        route: "straight",
        arrows: [both ? "triangle" : "none", "triangle"],
      },
    },
  })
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
    "Name one persona and one scenario. Give three to six steps in time order, each with its phase and the customer action; steps of one phase sit together. Add per step what the customer meets (evidence), its duration (time), and the frontstage, backstage and support actions; leave a cell empty when nothing happens there. Set exchange to frontstage, backstage or support when the link from the lane above goes both ways. Mark an action with marks: step (the customer action), lane, and mark as truth, unsupported or assumption. Tie each improve note to its step.",
  layout: "grid",
  minimum: { w: "{sizing.serviceBlueprint.minimum.w}", h: "{sizing.serviceBlueprint.minimum.h}" },
  fitWidth: true,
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
          frontstage: "Agent confirms the fault",
          backstage: "Checks the warranty",
          support: "Order system",
          exchange: "frontstage",
        },
        {
          phase: "Send back",
          customer: "Drops the parcel",
          evidence: "Locker",
          time: "1 day",
          backstage: "Courier scans the parcel",
          support: "Courier tracking",
        },
        {
          phase: "Send back",
          customer: "Waits for news",
          evidence: "Tracking",
          time: "3 days",
          frontstage: "Email confirms arrival",
          backstage: "Tests the kettle",
          support: "Test log",
          improve: "Refund on the courier scan",
        },
        {
          phase: "Get refund",
          customer: "Gets the refund",
          evidence: "Bank app",
          time: "5 days",
          frontstage: "Email confirms refund",
          backstage: "Finance pays out",
          support: "Payments platform",
        },
      ],
      { min: rules.fewest, max: rules.most },
      ["evidence", "time", "frontstage", "backstage", "support", "exchange", "improve"],
      advice,
    ),
    marks: items(
      ["step", "lane", "mark"],
      [
        { step: "Waits for news", lane: "customer", mark: "unsupported" },
        { step: "Drops the parcel", lane: "customer", mark: "assumption" },
        { step: "Gets the refund", lane: "customer", mark: "truth" },
      ],
      { min: 0, max: rules.most * rules.lanes },
      [],
      "Mark is truth, unsupported or assumption",
    ),
  },
  variants: [],
  build: ({ title, persona, scenario, lanes, steps, marks }, kit) => {
    const laneNames = lanes.map(({ lane }) => lane.trim())
    if (laneNames.some((name) => name === "")) refuse("lanes", "name every lane")
    for (const { phase, customer } of steps) {
      if (phase.trim() === "") refuse("steps", "name the phase of every step")
      if (customer.trim() === "") refuse("steps", "name the customer action of every step with a verb and its object")
    }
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
      exchange: laneOf(step.exchange, "steps"),
    }))
    for (const { exchange, key, cells } of given) {
      if (exchange === "customer")
        refuse("steps", `set exchange in ${quote(key)} to the lower lane of the two-way link`)
      if (exchange !== undefined && cells[exchange] === "")
        refuse("steps", `${quote(key)} has no ${exchange} action for its exchange; add it or leave exchange empty`)
    }
    const hasEvidence = given.some(({ evidence }) => evidence !== "")
    const hasTime = given.some(({ time }) => time !== "")
    const hasImprove = given.some(({ improve }) => improve !== "")
    const band = kit.number("{sizing.serviceBlueprint.band}")
    const fill = { sizing: { w: "fill", h: "hug" } } as const
    const rowOf = (
      name: string,
      head: Child,
      cells: readonly (Child | undefined)[],
      align: "top-left" | "center-left" = "top-left",
    ) =>
      rowFrame(name, { sizing: { w: "fill", h: "hug" }, gap: "{space.300}", align }, [
        head,
        ...cells.map((cell, col) => cell ?? columnFrame(`${name} empty ${String(col + 1)}`, fill, [])),
      ])
    const bandLabel = (name: string, words: string, owner = "") =>
      columnFrame(`Band: ${name}`, { box: originBox(band, 0), sizing: { w: "fixed", h: "hug" } }, [
        kit.part("label", { name, text: `**${words}**`, size: "small" }),
        ...(owner === ""
          ? []
          : [kit.part("label", { name: `${name} owner`, text: owner, size: "caption", emphasis: "muted" })]),
      ])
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
          gap: "{space.300}",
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
              kit.part("label", {
                name: `Phase name: ${phaseKeys[group]!}`,
                text: `**${phase}**`,
                size: "small",
              }) as TemplateNode,
            ],
          }),
        ),
      ),
    ]
    if (hasEvidence || hasTime) {
      const named = hasEvidence && hasTime ? "Evidence and time" : hasEvidence ? "Evidence" : "Time"
      rows.push(
        rowOf(
          "Evidence",
          bandLabel(named, named),
          given.map(({ key, evidence, time }) =>
            evidence === "" && time === ""
              ? undefined
              : rowFrame(`Evidence: ${key}`, { ...fill, gap: "{space.100}" }, [
                  ...(evidence === ""
                    ? []
                    : [kit.part("label", { name: `Seen: ${key}`, text: evidence, size: "caption" }, fill)]),
                  ...(time === ""
                    ? []
                    : [
                        kit.part(
                          "label",
                          { name: `Time: ${key}`, text: time, size: "caption", emphasis: "muted", align: "right" },
                          { sizing: { w: "hug", h: "hug" } },
                        ),
                      ]),
                ]),
          ),
        ),
      )
    }
    const name = (lane: Lane, key: string) => `${laneNames[laneKinds.indexOf(lane)]!}: ${key}`
    for (const [order, lane] of laneKinds.entries()) {
      if (order > 0) rows.push(separator(kit, lineNames[order - 1]!, order === 2))
      rows.push(
        rowOf(
          `Lane: ${laneNames[order]!}`,
          bandLabel(`Lane: ${laneNames[order]!}`, laneNames[order]!, lanes[order]!.owner?.trim() ?? ""),
          given.map(({ key, cells }, col) =>
            cells[lane] === ""
              ? undefined
              : box(kit, name(lane, key), cells[lane], lane, marked.get(`${lane} ${String(col)}`)),
          ),
          "center-left",
        ),
      )
    }
    if (hasImprove)
      rows.push(
        rowOf(
          "Improve",
          bandLabel("Improve", "Improve"),
          given.map(({ key, improve }) =>
            improve === ""
              ? undefined
              : kit.part("label", { name: `Improve: ${key}`, text: improve, size: "caption" }, fill),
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
            false,
            false,
          ),
        ),
      ...given.flatMap(({ key, cells, exchange }) => {
        const filledLanes = laneKinds.filter((lane) => cells[lane] !== "")
        return filledLanes
          .slice(1)
          .map((lane, step) =>
            arrow(
              `Link: ${key} ${filledLanes[step]!} to ${lane}`,
              name(filledLanes[step]!, key),
              name(lane, key),
              true,
              exchange === lane,
            ),
          )
      }),
    ]
    const used = markKinds.flatMap((kind) => {
      const spot = [...marked].find(([, each]) => each === kind)?.[0]
      return spot === undefined ? [] : [{ kind, tint: tints[spot.split(" ")[0] as Lane] }]
    })
    const legend: Child[] =
      used.length === 0
        ? []
        : [
            gridFrame(
              "Marks key",
              {
                sizing: { w: "hug", h: "hug" },
                columns: ["hug", "hug"],
                rows: used.filter((_, order) => order % 2 === 0).map(() => "hug" as const),
                gap: "{space.050}",
              },
              used.map(({ kind, tint }, order) =>
                rowFrame(
                  `Mark: ${markWords[kind]}`,
                  {
                    cell: { row: Math.floor(order / 2), col: order % 2 },
                    sizing: { w: "hug", h: "hug" },
                    gap: "{space.100}",
                    padding: { ...noPadding, r: "{space.200}" },
                    align: "center-left",
                  },
                  [
                    drawBlock({
                      type: "frame",
                      name: `Key swatch: ${markWords[kind]}`,
                      props: {
                        box: originBox("{sizing.serviceBlueprint.swatch.w}", "{sizing.serviceBlueprint.swatch.h}"),
                        sizing: { w: "fixed", h: "fixed" },
                        fills: [
                          {
                            kind: "solid",
                            color: { var: tint.color },
                            opacity: kit.number(kind === "assumption" ? tint.pale : tint.full),
                          },
                        ],
                        ...ringOf(kind),
                      },
                      children: [],
                    }),
                    kit.part("label", {
                      name: `Key: ${markWords[kind]}`,
                      text: markWords[kind],
                      size: "caption",
                      emphasis: "muted",
                    }),
                  ],
                ),
              ),
            ),
          ]
    return columnFrame(
      "Service blueprint",
      {
        box: originBox("{layout.region.body.w}", "{sizing.serviceBlueprint.minimum.h}"),
        sizing: { w: "fixed", h: "hug" },
        gap: "{space.200}",
      },
      [
        rowFrame("Blueprint top", { sizing: { w: "fill", h: "hug" }, gap: "{space.300}" }, [
          columnFrame("Blueprint heading", { sizing: { w: "fill", h: "hug" }, gap: "{space.050}" }, [
            ...(title.trim() === "" ? [] : [kit.part("label", { name: "Title", text: `**${title}**`, size: "minor" })]),
            kit.part("label", {
              name: "Persona and scenario",
              text: `${persona.trim()}, ${scenario.trim()}`,
              size: "caption",
              emphasis: "muted",
            }),
          ]),
          ...legend,
        ]),
        columnFrame("Blueprint", { sizing: { w: "fill", h: "hug" }, gap: "{space.050}" }, rows),
        ...arrows,
      ],
    )
  },
})
