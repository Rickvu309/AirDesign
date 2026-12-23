import { finite, FlowFault, shown, type Box, type Network, type Size } from "./flow-input.js"

const bar = 12
const gap = 12
const bend = 16
const leg = 32
const steepest = 4 / 3
const thinnest = 1
const tries = 96
const halvings = 12

type Span = { readonly y: number; readonly end: number }
type Fault = { readonly field: string; readonly note: string }
type Exit = Span & { readonly flow: number; readonly left: number; readonly h: number }

export type FlowDrawing = {
  readonly scale: number
  readonly stages: readonly {
    readonly name: string
    readonly amount: number
    readonly box: Box
    readonly label?: Box
  }[]
  readonly flows: readonly { readonly d: string; readonly run?: Box; readonly label?: Box }[]
}

const lowered = ({ y, end }: Span, by: number): Span => ({ y: by + y, end: by + end })
const isFault = (value: object): value is Fault => "note" in value
const near = (value: number) => finite(Math.round(value * 100) / 100)
const boxOf = (x: number, y: number, w: number, h: number): Box => ({ x: near(x), y: near(y), w: near(w), h: near(h) })
const wordsAt = (x: number, y: number, { w, h }: Size): Box => ({ x: near(x), y: near(y), w, h })
const most = (values: readonly number[]) => Math.max(0, ...values)
const point = (x: number, y: number) => `${String(near(x))} ${String(near(y))}`
const line = (x: number, y: number) => `L${point(x, y)}`
const apart = (a: Box, b: Box) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y

const round = 0.5522847498
const arc = (x: number, y: number, toX: number, toY: number, first: "across" | "down") =>
  first === "across"
    ? `C${point(x + (toX - x) * round, y)} ${point(toX, toY - (toY - y) * round)} ${point(toX, toY)}`
    : `C${point(x, y + (toY - y) * round)} ${point(toX - (toX - x) * round, toY)} ${point(toX, toY)}`

function onward(from: Span, to: Span, start: number, turn: number, end: number) {
  const middle = (turn + end) / 2
  return [
    `M${point(start, from.y)}`,
    line(turn, from.y),
    `C${point(middle, from.y)} ${point(middle, to.y)} ${point(end, to.y)}`,
    line(end, to.end),
    `C${point(middle, to.end)} ${point(middle, from.end)} ${point(turn, from.end)}`,
    line(start, from.end),
    "Z",
  ].join("")
}

function leaving({ y, end: foot, left, h }: Exit, start: number, end: number) {
  const turn = left - bend
  const under = foot + bend
  return [
    `M${point(start, y)}`,
    line(turn, y),
    arc(turn, y, left + h, under, "across"),
    line(left + h, end),
    line(left, end),
    line(left, under),
    arc(left, under, turn, foot, "down"),
    line(start, foot),
    "Z",
  ].join("")
}

function looping(from: Span, to: Span, start: number, turn: number, end: number, top: number) {
  const h = from.end - from.y
  const outer = bend + h
  return [
    `M${point(start, from.y)}`,
    line(turn, from.y),
    arc(turn, from.y, turn + bend, from.y - bend, "across"),
    line(turn + bend, top + outer),
    arc(turn + bend, top + outer, turn, top + h, "down"),
    line(end, top + h),
    arc(end, top + h, end - bend, top + outer, "across"),
    line(end - bend, to.y - bend),
    arc(end - bend, to.y - bend, end, to.y, "down"),
    line(end, to.end),
    arc(end, to.end, end - outer, to.y - bend, "across"),
    line(end - outer, top + outer),
    arc(end - outer, top + outer, end, top, "down"),
    line(turn, top),
    arc(turn, top, turn + outer, top + outer, "across"),
    line(turn + outer, from.y - bend),
    arc(turn + outer, from.y - bend, turn, from.end, "down"),
    line(start, from.end),
    "Z",
  ].join("")
}

function settled(wanted: readonly { readonly y: number; readonly amount: number }[], least: number) {
  const ys = wanted.map(({ y }) => y)
  const widest = wanted.reduce((found, { amount }, at) => (amount > wanted[found]!.amount ? at : found), 0)
  for (let at = widest - 1; at >= 0; at -= 1) ys[at] = Math.min(ys[at]!, ys[at + 1]!)
  let floor = least
  return ys.map((y) => (floor = Math.max(floor, y)))
}

function portsOf({ stages, flows }: Network, scale: number) {
  const place = { loop: -1, on: 0, exit: 1 }
  const out = flows.map((): Span => ({ y: 0, end: 0 }))
  const into = flows.map((): Span => ({ y: 0, end: 0 }))
  stages.forEach((_, stage) => {
    let y = 0
    for (const [at, flow] of [...flows.entries()]
      .filter(([, { from }]) => from === stage)
      .sort(([, a], [, b]) => place[a.kind] - place[b.kind] || (a.kind === "on" ? a.to - b.to : 0))) {
      out[at] = { y, end: y + flow.amount * scale }
      y = out[at].end
    }
    y = 0
    for (const [at, flow] of [...flows.entries()]
      .filter(([, { to }]) => to === stage)
      .sort(([, a], [, b]) => place[a.kind] - place[b.kind] || a.from - b.from)) {
      into[at] = { y, end: y + flow.becomes * scale }
      y = into[at].end
    }
  })
  return { out, into }
}

function layout(network: Network, scale: number): FlowDrawing | Fault {
  const { box, stages, flows, columns } = network
  const right = box.x + box.w
  const bottom = box.y + box.h
  const fixed = stages[0]!.x !== undefined
  const { out, into } = portsOf(network, scale)
  const loop = flows.find(({ kind }) => kind === "loop")
  const loopH = loop === undefined ? 0 : loop.amount * scale
  const laneY = box.y + (loop?.label === undefined ? 0 : loop.label.h + gap)
  const top = loop === undefined ? box.y : laneY + loopH + gap
  const heights = stages.map(({ amount }) => amount * scale)
  const ends = stages.map((_, at) => !flows.some(({ from }) => from === at))
  const beside = stages.map(({ x, label, column }, at) => {
    if (label === undefined || !ends[at]) return false
    if (x === undefined) return true
    const next = columns[column + 1]
    return x + bar + gap + label.w <= (next === undefined ? right : stages[next[0]!]!.x! - gap)
  })
  const above = stages.map(({ label }, at) => {
    const words = label === undefined ? 0 : beside[at] ? (label.h - heights[at]!) / 2 : label.h + gap
    const looped = loop !== undefined && (loop.from === at || loop.to === at) ? 2 * bend - gap : 0
    return Math.max(0, words, looped)
  })
  const below = stages.map(({ label }, at) =>
    label !== undefined && beside[at] ? Math.max(0, (label.h - heights[at]!) / 2) : 0,
  )

  const ys = stages.map(() => 0)
  for (const column of columns) {
    let offset = 0
    const offsets = column.map((at) => {
      const mine = offset + above[at]!
      offset = mine + heights[at]! + below[at]! + 2 * gap
      return mine
    })
    const wanted = column.map((at, rank) => {
      const from = flows.flatMap((flow, each) =>
        flow.kind === "on" && flow.to === at
          ? [{ y: ys[flow.from]! + out[each]!.y - into[each]!.y, weight: flow.becomes }]
          : [],
      )
      const weight = from.reduce((sum, each) => sum + each.weight, 0)
      const y = weight === 0 ? top : from.reduce((sum, each) => sum + each.y * each.weight, 0) / weight
      return { y: y - offsets[rank]!, amount: stages[at]!.amount }
    })
    settled(wanted, top).forEach((y, rank) => {
      ys[column[rank]!] = y + offsets[rank]!
    })
  }

  const exitsAt = (stage: number) =>
    [...flows.entries()].filter(([, { kind, from }]) => kind === "exit" && from === stage)
  const legs = stages.map((_, stage) => {
    let left = bar + bend
    return exitsAt(stage)
      .toReversed()
      .map(([flow, { amount, label }]): Exit => {
        const h = amount * scale
        const exit = { flow, left, h, ...lowered(out[flow]!, ys[stage]!) }
        left += Math.max(h, label?.w ?? 0) + gap
        return exit
      })
  })
  const legEnd = (stage: number) => most(legs[stage]!.map(({ left, h }) => left + h))
  const loopTurn = loop === undefined ? 0 : Math.max(bar, (stages[loop.from]!.label?.w ?? 0) + gap - bend)
  const labelReach = (at: number) => {
    const { label } = stages[at]!
    return label === undefined ? 0 : beside[at] ? bar + gap + label.w : label.w
  }
  const turns = columns.map((column, at) => {
    const plain = column.length === 1 && (columns[at + 1]?.length ?? 1) === 1
    return Math.max(bar, ...column.map((stage) => Math.max(legEnd(stage) + gap, plain ? 0 : labelReach(stage) + gap)))
  })
  const swing = columns.map((_, column) =>
    most(
      flows.map((flow, at) => {
        if (flow.kind !== "on" || stages[flow.from]!.column !== column) return 0
        const from = lowered(out[at]!, ys[flow.from]!)
        const to = lowered(into[at]!, ys[flow.to]!)
        return Math.max(Math.abs(to.y - from.y), Math.abs(to.end - from.end)) / steepest
      }),
    ),
  )
  const reach = (stage: number) =>
    Math.max(
      bar,
      labelReach(stage),
      loop?.from === stage ? loopTurn + bend + loopH : 0,
      ...legs[stage]!.map(({ flow, left, h }) => left + Math.max(h, flows[flow]!.label?.w ?? 0)),
    )
  const startLeft = Math.ceil(box.x + (loop === undefined ? 0 : bend + loopH))
  const needs = columns.slice(0, -1).map((column, at) => {
    const nextLegs = columns[at + 1]!.some((stage) => legs[stage]!.length > 0) ? bar + bend : 0
    const labels = most(
      column.flatMap((stage) => legs[stage]!.map(({ flow, left }) => left + (flows[flow]!.label?.w ?? 0) + gap)),
    )
    return Math.max(turns[at]! + swing[at]!, labels - nextLegs, ...column.map((stage) => labelReach(stage) + gap))
  })
  const lastReach = Math.max(...columns.at(-1)!.map(reach))

  const xs = columns.map((column) => stages[column[0]!]!.x ?? 0)
  if (fixed) {
    if (xs[0]! < startLeft)
      return {
        field: "stages",
        note:
          loop === undefined
            ? `${stages[columns[0]![0]!]!.said} starts left of the box. Give it an x of ${shown(startLeft)} or more.`
            : `The loop needs ${shown(Math.ceil(startLeft - box.x))} px left of ${stages[loop.to]!.said}. Move the box or the stage.`,
      }
    const roomFor = (at: number) => {
      const next = columns[stages[at]!.column + 1]
      if (next !== undefined) return xs[stages[at]!.column + 1]! - stages[at]!.x! - gap
      return columns.at(-1)!.length === 1 ? box.w : right - stages[at]!.x!
    }
    const long = stages.findIndex(({ label }, at) => label !== undefined && !beside[at] && label.w > roomFor(at))
    if (long !== -1)
      return {
        field: `stages[${String(long)}].label`,
        note: `The label of ${stages[long]!.said} has ${shown(Math.max(0, roomFor(long)))} px across and needs ${shown(stages[long]!.label!.w)}. Wrap it narrower, or move the stages apart.`,
      }
    const tight = needs.findIndex((_, at) => xs[at]! + turns[at]! + swing[at]! > xs[at + 1]!)
    if (tight !== -1)
      return {
        field: "stages",
        note: `The bands from ${stages[columns[tight]![0]!]!.said} need ${shown(Math.ceil(turns[tight]! + swing[tight]!))} px before the next stage and have ${shown(xs[tight + 1]! - xs[tight]!)}. Move the stages apart, or give a smaller box height.`,
      }
  } else {
    const spare = right - startLeft - lastReach - needs.reduce((sum, need) => sum + need, 0)
    if (spare < 0)
      return {
        field: "box",
        note: `The stages and labels need ${shown(Math.ceil(box.w - spare))} px across and the box has ${shown(box.w)}. Widen the box, or wrap the labels narrower.`,
      }
    const even = (right - startLeft - lastReach) / Math.max(1, needs.length)
    const share = needs.every((need) => need <= even) ? undefined : spare / Math.max(1, needs.length)
    let x = startLeft
    needs.forEach((need, at) => {
      xs[at] = Math.round(x)
      x += share === undefined ? even : need + share
    })
    xs[needs.length] = Math.floor(x)
  }
  const stageX = stages.map(({ column }) => xs[column]!)
  const over = columns
    .at(-1)!
    .find(
      (stage) =>
        stageX[stage]! + Math.max(bar, loop?.from === stage ? loopTurn + bend + loopH : 0, legEnd(stage)) > right,
    )
  if (over !== undefined)
    return {
      field: "stages",
      note: `What follows ${stages[over]!.said} runs past the right of the box. Move the stages left or widen the box.`,
    }

  const under = [
    ...stages.map((_, at) => ys[at]! + heights[at]! + below[at]!),
    ...legs.flatMap((each) => each.map(({ end }) => end + bend + leg)),
  ]
  const floor = Math.max(...under)
  const exits = legs.flatMap((each, stage) => each.map((exit) => ({ ...exit, left: stageX[stage]! + exit.left })))
  const labelH = most(exits.map(({ flow }) => flows[flow]!.label?.h ?? 0))
  const depth = floor + (labelH === 0 ? 0 : gap + labelH)
  if (depth > bottom)
    return {
      field: "box",
      note: `The bands and labels need ${shown(Math.ceil(depth - box.y))} px of height and the box has ${shown(box.h)}. Give a taller box or shorter labels.`,
    }

  const exitLabels = new Map<number, Box>()
  let limit = right
  for (const { flow, left, h } of exits.toSorted((a, b) => b.left - a.left)) {
    const { label } = flows[flow]!
    if (label === undefined) continue
    const x = Math.min(left, limit - label.w)
    if (x < Math.max(box.x, Math.min(left, left + h - label.w)))
      return {
        field: `flows[${String(flow)}].label`,
        note: `This label is ${shown(label.w)} px wide and would run into the next one. Wrap it to ${shown(Math.floor(Math.max(1, limit - left)))} px or less.`,
      }
    exitLabels.set(flow, wordsAt(x, floor + gap, label))
    limit = x - gap
  }

  const labels = stages.map(({ label }, at) => {
    if (label === undefined) return undefined
    const x = beside[at] ? stageX[at]! + bar + gap : Math.max(box.x, Math.min(stageX[at]!, right - label.w))
    const y = beside[at] ? ys[at]! + (heights[at]! - label.h) / 2 : ys[at]! - gap - label.h
    return wordsAt(x, y, label)
  })
  const wide = labels.findIndex((label) => label !== undefined && label.x + label.w > right + 0.01)
  if (wide !== -1)
    return { field: `stages[${String(wide)}].label`, note: "This label is wider than the box. Wrap it narrower." }
  for (const [a, one] of labels.entries())
    for (const [b, other] of labels.entries())
      if (a < b && one !== undefined && other !== undefined && !apart(one, other))
        return {
          field: `stages[${String(a)}].label`,
          note: `The labels of ${stages[a]!.said} and ${stages[b]!.said} overlap. Wrap ${stages[a]!.said} to ${shown(Math.floor(Math.max(1, Math.abs(stageX[b]! - stageX[a]!) - gap)))} px or less.`,
        }

  const drawn = flows.map((flow, at) => {
    const from = lowered(out[at]!, ys[flow.from]!)
    const start = stageX[flow.from]!
    if (flow.kind === "on")
      return {
        d: onward(
          from,
          lowered(into[at]!, ys[flow.to]!),
          start,
          start + turns[stages[flow.from]!.column]!,
          stageX[flow.to]!,
        ),
      }
    if (flow.kind === "loop") {
      const turn = start + loopTurn
      const end = stageX[flow.to]!
      const words =
        flow.label === undefined ? {} : { label: wordsAt((turn + end - flow.label.w) / 2, box.y, flow.label) }
      return {
        d: looping(from, lowered(into[at]!, ys[flow.to]!), start, turn, end, laneY),
        run: boxOf(end, laneY, turn - end, loopH),
        ...words,
      }
    }
    const exit = exits.find((each) => each.flow === at)!
    const words = exitLabels.get(at)
    return {
      d: leaving(exit, start, floor),
      run: boxOf(exit.left, exit.end + bend, exit.h, floor - exit.end - bend),
      ...(words === undefined ? {} : { label: words }),
    }
  })
  const looped = drawn.findIndex(
    (each) => "label" in each && (each.label!.x < box.x || each.label!.x + each.label!.w > right),
  )
  if (looped !== -1)
    return { field: `flows[${String(looped)}].label`, note: "This label is wider than the box. Wrap it narrower." }

  return {
    scale,
    stages: stages.map(({ name, amount }, at) => ({
      name,
      amount,
      box: boxOf(stageX[at]!, ys[at]!, bar, heights[at]!),
      ...(labels[at] === undefined ? {} : { label: labels[at] }),
    })),
    flows: drawn,
  }
}

function largest(network: Network): FlowDrawing | Fault {
  const { box, stages, flows, columns } = network
  const smallest = Math.min(...flows.flatMap(({ amount, becomes }) => [amount, becomes]))
  const tallest = Math.max(...columns.map((column) => column.reduce((sum, at) => sum + stages[at]!.amount, 0)))
  const least = thinnest / smallest
  const top = box.h / tallest
  if (least > top)
    return {
      field: "flows",
      note: `Next to ${shown(tallest)}, ${shown(smallest)} would be a band ${shown(top * smallest)} px thick, too thin to see. Join the smallest amounts, or say them in words.`,
    }
  const step = (least / top) ** (1 / tries)
  let scale = top
  let found = layout(network, scale)
  for (let at = 1; at <= tries && isFault(found); at += 1) {
    scale = top * step ** at
    found = layout(network, scale)
  }
  if (isFault(found)) return found
  let high = scale / step
  for (let at = 0; at < halvings; at += 1) {
    const middle = (scale + high) / 2
    const next = layout(network, middle)
    if (isFault(next)) high = middle
    else {
      scale = middle
      found = next
    }
  }
  const digits = 10 ** (3 - Math.floor(Math.log10(scale)))
  const rounded = layout(network, Math.floor(scale * digits) / digits)
  return isFault(rounded) ? found : rounded
}

export function drawFlow(network: Network): FlowDrawing {
  const best = largest(network)
  if (network.scale === undefined) {
    if (isFault(best)) throw new FlowFault(best.field, best.note)
    return best
  }
  const asked = layout(network, network.scale)
  if (!isFault(asked)) return asked
  throw new FlowFault(
    isFault(best) ? best.field : "scale",
    isFault(best) ? best.note : `${asked.note} The largest scale that fits is ${shown(best.scale)}.`,
  )
}
