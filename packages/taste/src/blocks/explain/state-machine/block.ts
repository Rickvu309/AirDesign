import {
  pastMost,
  BlockPropertyError,
  counts,
  filled,
  items,
  type Item,
  type Property,
  quote,
  advise,
} from "../../../tree/index.js"
import { drawBlock, type Child, type LayoutFrame, type Place, type TemplateNode } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { grownKits } from "./grown-kits.js"
import { defineBlock } from "../../../families/kit/index.js"
import { routeEdges, type Edge, type Rect } from "./state-machine-routes.js"

const initial = "$initial"
const final = "$final"
const bounds = counts({ states: 6, transitions: 8 })
const advice = "Split a larger lifecycle into named state details."
const signature =
  "draw an entry from $initial and a completion to $final. Use flowchart for branching steps without states or cycle for repeating stages."
const flat = { t: 0, r: 0, b: 0, l: 0 }
const origin = { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false }
const fixed = { w: "fixed", h: "fixed" } as const
const width = { w: "fixed", h: "hug" } as const

type State = Item<"id" | "name">
type Transition = Item<"from" | "to", "event" | "guard" | "effect">

const refuse = (field: string, message: string): never => {
  throw new BlockPropertyError(field, `state-machine: ${message}`)
}

const plain = (value: string) => value.replace(/[\\*[\]+~]/gu, "\\$&").replace(/^(\d+)\. /u, "$1\\. ")

function checkedStates(states: readonly State[]): readonly State[] {
  const found = new Set([initial, final])
  return states.map(({ id, name }) => {
    const key = id.trim()
    const label = name.trim()
    if (!filled("").accepts(key) || !filled("").accepts(label))
      refuse("states", "give each state a stable ID and a name on one input line.")
    if (found.has(key)) refuse("states", `give each state a unique ID. ${quote(key)} is already used or reserved.`)
    found.add(key)
    return { id: key, name: label }
  })
}

function checkedEdges(transitions: readonly Transition[], states: readonly State[]): readonly Edge[] {
  const ids = new Set(states.map(({ id }) => id))
  const found = new Map<string, number>()
  let hasSyntax = false
  const edges = transitions.map(({ from, to, event, guard, effect }) => {
    const source = from.trim()
    const target = to.trim()
    const trigger = event?.trim() ?? ""
    const condition = guard?.trim() ?? ""
    const action = effect?.trim() ?? ""
    if ([trigger, condition, action].some((value) => /[\r\n]/u.test(value)))
      refuse("transitions", "supply event, guard and effect as separate fields on one input line each.")
    if (source === final || target === initial)
      refuse(
        "transitions",
        "a final marker has no outgoing transition and an initial marker has no incoming transition.",
      )
    if (source !== initial && !ids.has(source)) refuse("transitions", `add a state with ID ${quote(source)}.`)
    if (target !== final && !ids.has(target)) refuse("transitions", `add a state with ID ${quote(target)}.`)
    if (source === initial && (target === final || trigger !== "" || condition !== "" || action !== ""))
      refuse("transitions", "connect the initial marker to an ordinary state with an unlabelled edge.")
    hasSyntax ||= trigger !== "" && condition !== "" && action !== ""
    const words = [trigger, condition === "" ? "" : `if ${condition}`, action === "" ? "" : `/ ${action}`]
      .filter((word) => word !== "")
      .map(plain)
    const pair = `${source} → ${target}`
    const occurrence = (found.get(pair) ?? 0) + 1
    found.set(pair, occurrence)
    return {
      from: source,
      to: target,
      event: trigger,
      guard: condition,
      words,
      name: occurrence === 1 ? pair : `${pair} (${String(occurrence)})`,
    }
  })

  if (!edges.some(({ from }) => from === initial) || !edges.some(({ to }) => to === final))
    refuse("transitions", signature)
  if (!hasSyntax)
    advise(
      "transitions",
      "block-form",
      "no transition names an event, a guard and an effect. Give at least one all three. Use flowchart for branching steps without states or cycle for repeating stages.",
    )
  if (edges.filter(({ from }) => from === initial).length > 1)
    refuse("transitions", "the initial marker has exactly one outgoing transition.")

  const reached = new Set([initial])
  for (const source of reached) for (const edge of edges) if (edge.from === source) reached.add(edge.to)
  const unreachable = states.find(({ id }) => !reached.has(id))
  if (unreachable !== undefined)
    refuse("transitions", `connect ${quote(unreachable.id)} to the lifecycle from the initial marker.`)
  return edges
}

function dimension(kit: Kit, count: number) {
  const columns = Math.min(count, kit.number("{sizing.stateMachine.columns}"))
  const rows = Math.ceil(count / columns)
  const edge = kit.number("{sizing.stateMachine.edge}")
  const dense = rows > 2
  const frameW: Parameters<Kit["number"]>[0] =
    columns === 2 ? "{sizing.stateMachine.two.w}" : "{sizing.stateMachine.three.w}"
  const stateH = kit.number(rows === 1 ? "{sizing.stateMachine.state.h.roomy}" : "{sizing.stateMachine.state.h}")
  const gapX = kit.number("{sizing.stateMachine.gap.x}")
  const stateW = Math.min(
    kit.number("{sizing.stateMachine.state.w}"),
    Math.floor((kit.number(frameW) - 2 * edge - (columns - 1) * gapX) / columns),
  )
  const gapY = kit.number(dense ? "{sizing.stateMachine.gap.y.dense}" : "{sizing.stateMachine.gap.y}")
  const top = kit.number(
    rows === 1
      ? "{sizing.stateMachine.top.single}"
      : dense
        ? "{sizing.stateMachine.top.dense}"
        : "{sizing.stateMachine.top}",
  )
  const bottom = kit.number("{sizing.stateMachine.bottom}")
  const h = top + rows * stateH + (rows - 1) * gapY + bottom
  const minH = Math.max(kit.number("{sizing.stateMachine.minimum.h}"), h + kit.number("{sizing.stateMachine.chrome}"))
  const width: Parameters<Kit["number"]>[0] =
    columns === 2 ? "{sizing.stateMachine.two.w}" : "{sizing.stateMachine.three.w}"
  return {
    columns,
    edge,
    stateW,
    stateH,
    stepX: stateW + gapX,
    stepY: stateH + gapY,
    top,
    width,
    w: kit.number(width),
    h,
    minH,
  }
}

const focusProp: Property<readonly string[] | null> = {
  type: 'null for the last guarded transition, [] for none, or one transition as "from -> to", with ": event" when two share both ends',
  default: null,
  accepts: (value): value is readonly string[] | null =>
    value === null || (Array.isArray(value) && value.length <= 1 && value.every((each) => typeof each === "string")),
}

function transitionRef(wanted: string): readonly [string, string, string | undefined] | null {
  const arrow = wanted.includes("→") ? "→" : "->"
  const at = wanted.indexOf(arrow)
  if (at < 0) return null
  const from = wanted.slice(0, at).trim()
  const rest = wanted.slice(at + arrow.length)
  const colon = rest.indexOf(":")
  const to = (colon < 0 ? rest : rest.slice(0, colon)).trim()
  const event = colon < 0 ? undefined : rest.slice(colon + 1).trim()
  return from === "" || to === "" ? null : [from, to, event === "" ? undefined : event]
}

function litEdge(edges: readonly Edge[], focus: readonly string[] | null): string | undefined {
  if (focus === null)
    return edges.findLast(({ from, to, guard }) => from !== to && from !== initial && to !== final && guard !== "")
      ?.name
  const [wanted] = focus
  if (wanted === undefined) return undefined
  const found = transitionRef(wanted)
  if (found === null)
    return refuse("focus", `write ${quote(wanted)} as "from -> to", with ": event" when two share both ends`)
  const [from, to, event] = found
  const matching = edges.filter(
    (edge) => edge.from === from && edge.to === to && (event === undefined || edge.event === event),
  )
  if (matching.length === 0) return refuse("focus", `no transition runs ${quote(wanted)}: name one from transitions`)
  if (matching.length > 1) return refuse("focus", `two transitions run ${from} -> ${to}: add ": event" to choose one`)
  return matching[0]!.name
}

function heavier<T extends TemplateNode>(lit: boolean, weight: number, line: T): T | Child {
  const stroke = line.props?.stroke
  return lit && typeof stroke === "object"
    ? drawBlock({ type: line.type, name: line.name, props: { ...line.props, stroke: { ...stroke, weight } } })
    : line
}

const place = (box: Rect): Place => ({ absolute: true, box: { ...origin, ...box }, sizing: fixed })

function wrapId(id: string, w: number, kit: Kit) {
  if (kit.labelSize(id).w <= w) return id
  for (const { index } of id.matchAll(/_/gu)) {
    const after = index + 1
    const wrapped = `${id.slice(0, after)}\n${id.slice(after)}`
    if (kit.labelSize(wrapped).w <= w) return wrapped
  }
  return id
}

function statePanel(kit: Kit, { id, name }: State, box: Rect) {
  const inset = kit.number("{sizing.stateMachine.state.inset}")
  const w = box.w - 2 * inset
  const stateId = wrapId(plain(id), w, kit)
  const stateName = plain(name)
  const { h: idHeight } = kit.labelSize(stateId)
  const big = kit.labelSize(`**${stateName}**`, "body").w * kit.number("{sizing.stateMachine.share}") <= w - inset
  const { h: nameHeight } = big ? kit.labelSize(`**${stateName}**`, "body", w) : kit.labelSize(stateName, "body2", w)
  const firstLineY = Math.max(0, (box.h - idHeight - nameHeight) / 2)
  const idY = firstLineY + nameHeight
  const label = (row: string, text: string, y: number, size: string, emphasis = "default") =>
    kit.part(
      "label",
      { name: `State ${row}: ${id}`, text, size, emphasis },
      { ...place({ x: inset, y, w, h: 0 }), sizing: width },
    )
  return kit.part(
    "state-outline",
    { name: `State: ${id}` },
    {
      ...place(box),
      children: [
        label("name", stateName, firstLineY, big ? "heading-compact" : "subheading"),
        label("ID", stateId, idY, "caption", "muted"),
      ],
    },
  )
}

export const stateMachine = defineBlock({
  name: "state-machine",
  evidence: ["One object's states and the events that change them"],
  fill: (_props, kit) =>
    grownKits(kit, ["{sizing.stateMachine.gap.y}", "{sizing.stateMachine.top}", "{sizing.stateMachine.top.single}"]),
  family: "architecture-diagrams",
  purpose: "Trace one object's lifecycle through events, guards and terminal markers.",
  guidance:
    'Name one object and list up to six states as {id, name} in lifecycle order. Draw up to eight transitions as {from, to, event?, guard?, effect?}, using state IDs, "$initial" for entry and "$final" for completion. Leave the initial edge unlabelled. Give at least one transition all three fields and repeat an ID at both ends for an external self-loop. Use plain guard and effect text without brackets or slashes.',
  advice,
  layout: "graph",
  checkLines: true,
  minimum: ({ states }, _form, kit) => {
    const { w, minH } = dimension(kit, states.length)
    return { w, h: minH }
  },
  props: {
    heading: filled("Card refunds start after capture"),
    focus: focusProp,
    object: filled("One card payment with manual capture and a pending refund"),
    states: items(
      ["id", "name"],
      [
        { id: "awaiting_card", name: "Awaiting card" },
        { id: "authorized", name: "Authorized" },
        { id: "captured", name: "Captured" },
        { id: "refund_pending", name: "Refund pending" },
        { id: "refunded", name: "Refunded" },
      ],
      { min: 2, max: bounds.states, deferMax: true, least: 1 },
      [],
      advice,
    ),
    transitions: items(
      ["from", "to"],
      [
        { from: initial, to: "awaiting_card" },
        {
          from: "awaiting_card",
          to: "awaiting_card",
          event: "Decline",
          guard: "can retry",
          effect: "Request card",
        },
        { from: "awaiting_card", to: "authorized", event: "Authorize", guard: "issuer approves" },
        { from: "authorized", to: "captured", event: "Capture", guard: "hold valid" },
        { from: "captured", to: "refund_pending", event: "Request refund", guard: "balance too low" },
        { from: "refund_pending", to: "refunded", event: "Confirm refund" },
        { from: "refunded", to: final },
      ],
      { min: 0, max: bounds.transitions, deferMax: true },
      ["event", "guard", "effect"],
      advice,
    ),
  },
  variants: [],
  build: (props, kit) => {
    pastMost("states", props.states.length, bounds.states, { things: "states", reads: "one lifecycle", fix: advice })
    pastMost("transitions", props.transitions.length, bounds.transitions, {
      things: "transitions",
      reads: "one lifecycle",
      fix: advice,
    })
    const states = checkedStates(props.states)
    const edges = checkedEdges(props.transitions, states)
    const geometry = dimension(kit, states.length)
    const { columns, edge, stateW, stateH, stepX, stepY, top, w, h, minH, width: frameWidth } = geometry
    const boxes = new Map(
      states.map(({ id }, index) => {
        const row = Math.floor(index / columns)
        const offset = index % columns
        const col = row % 2 === 0 ? offset : columns - 1 - offset
        return [id, { x: edge + col * stepX, y: top + row * stepY, w: stateW, h: stateH }]
      }),
    )
    const mark = kit.number("{part.state-notation.marker}")
    const markerLead = kit.number("{sizing.stateMachine.markerLead}")
    const first = boxes.get(edges.find(({ from }) => from === initial)!.to)!
    const sources = edges.filter(({ to }) => to === final).map(({ from }) => boxes.get(from)!)
    const last = sources.at(-1)!
    const dotAt = (box: Rect, right: boolean, lead: number): Rect => ({
      x: right ? box.x + box.w + lead : box.x - mark - lead,
      y: box.y + (box.h - mark) / 2,
      w: mark,
      h: mark,
    })
    const initialBox = dotAt(first, false, markerLead)
    const finalRow = [...boxes.values()].filter((box) => box.y === last.y)
    const rightOpen = !finalRow.some((box) => box.x > last.x)
    const leftOpen = !finalRow.some((box) => box.x < last.x)
    const finalRight = first === last || (rightOpen === leftOpen ? last.x > edge : rightOpen)
    const lastColumn = Math.round((last.x - edge) / stepX)
    const lastRow = Math.round((last.y - top) / stepY)
    const nextColumn = lastColumn + (lastRow % 2 === 0 ? 1 : -1)
    const open =
      first !== last &&
      nextColumn >= 0 &&
      nextColumn < columns &&
      ![...boxes.values()].some((box) => box.y === last.y && Math.round((box.x - edge) / stepX) === nextColumn)
    const finalBox = open
      ? {
          x: edge + nextColumn * stepX + (stateW - mark) / 2,
          y: last.y + (stateH - mark) / 2,
          w: mark,
          h: mark,
        }
      : dotAt(last, finalRight, markerLead)
    if (initialBox.x === finalBox.x && initialBox.y === finalBox.y)
      refuse("transitions", "give the entry and completion markers separate state attachments.")
    boxes.set(initial, initialBox)
    boxes.set(final, finalBox)

    const lit = litEdge(edges, props.focus)
    const litWeight = kit.number("{sizing.stateMachine.lit}")
    const shown = edges.map((edge) =>
      edge.name === lit ? { ...edge, words: edge.words.map((word) => `**${word}**`) } : edge,
    )
    const route = (list: readonly Edge[]) =>
      routeEdges(list, boxes, { x: 0, y: 0, w, h }, kit, {
        lead: kit.number("{sizing.stateMachine.lead}"),
        gap: kit.number("{sizing.stateMachine.labelGap}"),
        clearance: kit.number("{sizing.stateMachine.labelClearance}"),
        loopSpan: kit.number("{sizing.stateMachine.loopSpan}"),
        loopGap: kit.number("{sizing.stateMachine.loopGap}"),
        marker: mark,
        port: kit.number("{sizing.stateMachine.port}"),
        attempts: kit.number("{sizing.stateMachine.search}"),
      })
    const routes =
      route(shown) ??
      route(edges) ??
      refuse("transitions", `these transitions cannot fit with clear labels and connectors. ${advice}`)
    const drawNames = new Map(states.map(({ id }) => [id, `State: ${id}`]))
    const entryName = "Initial dot"
    const finalName = "Final ring"
    drawNames.set(initial, entryName)
    drawNames.set(final, finalName)
    const labelSlack = kit.number("{sizing.stateMachine.labelSlack}")
    const labelShift = { left: 0, center: labelSlack / 2, right: labelSlack }
    const chart: LayoutFrame = {
      type: "frame",
      name: "Lifecycle",
      props: { box: { ...origin, w, h }, sizing: fixed },
      children: [
        ...states.map((state) => statePanel(kit, state, boxes.get(state.id)!)),
        kit.part("state-notation", { name: "Initial", treatment: "initial" }, place(initialBox)),
        kit.part("state-notation", { name: "Final", treatment: "final" }, place(finalBox)),
        ...routes.flatMap(({ name, from, to, axis, lane, start, end, label }): Child[] => [
          heavier(
            name === lit,
            litWeight,
            kit.part("state-transition", {
              name: `Transition: ${name}`,
              emphasis: name === lit ? "emphasised" : "default",
              from: drawNames.get(from),
              to: drawNames.get(to),
              fromSite: start.side,
              toSite: end.side,
              departure: start.along,
              landing: end.along,
              axis,
              lane,
              turn:
                lane === null ||
                start.side === end.side ||
                (axis === "x" ? end.side === "l" || end.side === "r" : end.side === "t" || end.side === "b")
                  ? null
                  : start.point[axis === "x" ? "y" : "x"],
            }),
          ),
          ...(label === undefined
            ? []
            : [
                kit.part(
                  "label",
                  {
                    name: `Transition label: ${name}`,
                    text: label.text,
                    size: "caption",
                    align: label.align,
                    emphasis: name === lit ? "emphasised" : "default",
                  },
                  {
                    ...place({
                      ...label.box,
                      x: label.box.x - labelShift[label.align],
                      w: label.box.w + labelSlack,
                      h: 0,
                    }),
                    sizing: width,
                  },
                ),
              ]),
        ]),
      ],
    }

    const contents: LayoutFrame = {
      type: "frame",
      name: "State machine contents",
      props: {
        box: { ...origin, w: frameWidth },
        sizing: width,
        layout: { mode: "column", gap: "{space.100}", padding: flat, align: "top-left" },
      },
      children: [
        {
          type: "frame",
          name: "Lifecycle heading",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "column", gap: "{space.025}", padding: flat, align: "top-left" },
          },
          children: [
            kit.part("header", { name: "Heading", text: props.heading, size: "small" }),
            kit.part("label", { name: "Object", text: props.object, size: "caption", emphasis: "muted" }),
          ],
        },
        chart,
      ],
    }
    return {
      type: "frame",
      name: "State machine",
      props: {
        box: { ...origin, w: "{layout.region.body.w}", h: minH },
        sizing: width,
        layout: { mode: "column", gap: 0, padding: flat, align: "top-center" },
      },
      children: [contents],
    }
  },
})
