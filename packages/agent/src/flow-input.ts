import { quote } from "@airdesign/taste"

export type Size = { readonly w: number; readonly h: number }
export type Box = Size & { readonly x: number; readonly y: number }

type Stage = {
  readonly name: string
  readonly said: string
  readonly x: number | undefined
  readonly label: Size | undefined
  readonly column: number
  readonly amount: number
}

export type Flow = {
  readonly kind: "on" | "exit" | "loop"
  readonly from: number
  readonly to: number
  readonly amount: number
  readonly becomes: number
  readonly label: Size | undefined
}

export type Network = {
  readonly box: Box
  readonly scale: number | undefined
  readonly stages: readonly Stage[]
  readonly flows: readonly Flow[]
  readonly columns: readonly (readonly number[])[]
}

export class FlowFault extends Error {
  readonly field: string
  constructor(field: string, note: string) {
    super(note)
    this.field = field
  }
}

type Fields = Readonly<Record<string, unknown>>

const mostStages = 24
const mostFlows = 48
const slack = 1e-6

const fault = (field: string, note: string): never => {
  throw new FlowFault(field, note)
}

const positive = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0

export const finite = (value: number): number =>
  Number.isFinite(value)
    ? value
    : fault(
        "flows",
        "These numbers are too large or too small to draw. Give the amounts in another unit, such as millions, and the box and scale in slide pixels.",
      )

export const shown = (value: number) => String(Number(finite(value).toPrecision(6)))

function fieldsOf(value: unknown, field: string, known: readonly string[]): Fields {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return fault(field, `Give ${field} as an object with ${known.join(", ")}.`)
  const extra = Object.keys(value).find((key) => !known.includes(key))
  if (extra !== undefined) fault(`${field}.${extra}`, `${field} takes ${known.join(", ")}.`)
  return value as Fields
}

function listOf(value: unknown, field: string, most: number): readonly unknown[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > most)
    return fault(field, `Give ${field} as a list of 1 to ${String(most)}.`)
  return value
}

function sizeOf(value: unknown, field: string): Size | undefined {
  if (value === undefined) return undefined
  const { w, h } = fieldsOf(value, field, ["w", "h"])
  return positive(w) && positive(h) ? { w, h } : fault(field, "Give the label's size as { w, h } in slide pixels.")
}

function boxOf(value: unknown): Box {
  const { x, y, w, h } = fieldsOf(value, "box", ["x", "y", "w", "h"])
  return typeof x === "number" &&
    Number.isFinite(x) &&
    typeof y === "number" &&
    Number.isFinite(y) &&
    positive(w) &&
    positive(h)
    ? { x, y, w, h }
    : fault("box", "Give the box to draw in as { x, y, w, h } in slide pixels.")
}

function flowOf(value: unknown, field: string, names: readonly string[]): Flow {
  const { from, to, amount, becomes, label } = fieldsOf(value, field, ["from", "to", "amount", "becomes", "label"])
  const start = names.indexOf(String(from))
  const end = to === undefined ? -1 : names.indexOf(String(to))
  if (start === -1) fault(`${field}.from`, `Name a stage: ${names.map(quote).join(", ")}.`)
  if (to !== undefined && end === -1)
    fault(`${field}.to`, `Name a stage (${names.map(quote).join(", ")}), or leave to out for those who leave.`)
  if (start === end) fault(`${field}.to`, "A flow joins two different stages.")
  if (!positive(amount)) return fault(`${field}.amount`, "Give an amount above 0, or leave the flow out.")
  const kind = to === undefined ? "exit" : end > start ? "on" : "loop"
  if (becomes !== undefined && (kind !== "on" || !positive(becomes)))
    return fault(`${field}.becomes`, "Give the amount that arrives, above 0, on a flow to a later stage.")
  if (kind === "on" && label !== undefined)
    fault(
      `${field}.label`,
      "Label the stage this flow reaches. Only a flow that leaves or loops back has its own label.",
    )
  return {
    kind,
    from: start,
    to: end,
    amount,
    becomes: typeof becomes === "number" ? becomes : amount,
    label: sizeOf(label, `${field}.label`),
  }
}

function amountOf(name: string, at: number, flows: readonly Flow[]): number {
  const arriving = flows.filter(({ to }) => to === at)
  const leaving = flows.filter(({ from }) => from === at)
  const into = arriving.reduce((sum, { becomes }) => sum + becomes, 0)
  const out = leaving.reduce((sum, { amount }) => sum + amount, 0)
  const spare = slack * Math.max(into, out)
  if (into === 0 && out === 0) fault("stages", `No flow reaches ${name}. Add one or leave the stage out.`)
  if (leaving.length > 0 && into - out > spare)
    fault(
      "flows",
      `${shown(into)} reach ${name} but ${shown(out)} go on. Add the other ${shown(into - out)} as a flow with no to, or correct the amounts.`,
    )
  if (arriving.some(({ kind }) => kind === "on") && out - into > spare)
    fault(
      "flows",
      `${shown(into)} reach ${name} but ${shown(out)} go on. Correct the amounts, or give the flow into ${name} the amount it becomes.`,
    )
  return Math.max(into, out)
}

function columnsOf(names: readonly string[], flows: readonly Flow[]): readonly number[] {
  const on = flows.filter(({ kind }) => kind === "on")
  const column = names.map(() => 0)
  names.forEach((_, at) => {
    for (const { from, to } of on) if (to === at) column[at] = Math.max(column[at]!, column[from]! + 1)
  })
  names.forEach((_, at) => {
    const next = on.filter(({ from }) => from === at).map(({ to }) => column[to]!)
    if (next.length > 0 && !on.some(({ to }) => to === at)) column[at] = Math.min(...next) - 1
  })
  for (const { from, to } of on)
    if (column[to] !== column[from]! + 1)
      fault(
        "flows",
        `${names[from]!} to ${names[to]!} passes a stage. Add a stage for it to pass through, or draw it as a line.`,
      )
  return column
}

function ordered(names: readonly string[], columns: Network["columns"], flows: readonly Flow[]) {
  const on = flows.filter(({ kind }) => kind === "on")
  const seen = new Set<string>()
  for (const flow of on) {
    const pair = `${String(flow.from)} ${String(flow.to)}`
    if (seen.has(pair)) fault("flows", `Join the flows from ${names[flow.from]!} to ${names[flow.to]!} into one.`)
    seen.add(pair)
    const under = on.find((other) => other.from > flow.from && other.to < flow.to && sameColumn(columns, flow, other))
    if (under !== undefined)
      fault(
        "stages",
        `${names[flow.from]!} to ${names[flow.to]!} would cross ${names[under.from]!} to ${names[under.to]!}. List ${names[flow.to]!} before ${names[under.to]!}.`,
      )
  }
  for (const { kind, from } of flows)
    if (kind === "exit" && columns.some((column) => column.includes(from) && column.at(-1) !== from))
      fault("flows", `What leaves ${names[from]!} would cross the stage below it. Give it a stage of its own to go to.`)
  const loops = flows.filter(({ kind }) => kind === "loop")
  if (loops.length > 1) fault("flows", "Draw one loop, and the other ways back as lines.")
  for (const { from, to } of loops)
    if (columns.at(-1)![0] !== from || columns[0]![0] !== to)
      fault(
        "flows",
        `A loop goes from the top stage at the end to the top stage at the start: ${names[columns.at(-1)![0]!]!} to ${names[columns[0]![0]!]!}. Draw ${names[from]!} to ${names[to]!} as a line.`,
      )
}

const sameColumn = (columns: Network["columns"], a: Flow, b: Flow) =>
  columns.some((column) => column.includes(a.from) && column.includes(b.from))

function placed(columns: Network["columns"], stages: readonly Stage[]) {
  if (stages.every(({ x }) => x === undefined)) return
  if (stages.some(({ x }) => x === undefined)) fault("stages", "Give every stage an x, or none of them.")
  let before: number | undefined
  for (const column of columns) {
    const x = stages[column[0]!]!.x!
    const off = column.find((at) => stages[at]!.x !== x)
    if (off !== undefined) fault("stages", `Give ${stages[off]!.said} and ${stages[column[0]!]!.said} the same x.`)
    if (before !== undefined && x <= before)
      fault("stages", `Give ${stages[column[0]!]!.said} an x to the right of the stage before it.`)
    before = x
  }
}

export function readFlow(given: Fields): Network {
  const box = boxOf(given.box)
  const { scale } = given
  if (scale !== undefined && !positive(scale)) return fault("scale", "Give scale as pixels for each 1 of the amounts.")
  const read = listOf(given.stages, "stages", mostStages).map((value, at) => {
    const field = `stages[${String(at)}]`
    const { name, x, label } = fieldsOf(value, field, ["name", "x", "label"])
    if (typeof name !== "string" || name.trim() === "") return fault(`${field}.name`, "Give the stage a name.")
    if (x !== undefined && (typeof x !== "number" || !Number.isFinite(x)))
      return fault(`${field}.x`, "Give x in slide pixels.")
    return { name, x, label: sizeOf(label, `${field}.label`) }
  })
  const names = read.map(({ name }) => name)
  if (new Set(names).size !== names.length) fault("stages", "Give each stage a different name.")
  const flows = listOf(given.flows, "flows", mostFlows).map((value, at) => flowOf(value, `flows[${String(at)}]`, names))
  const said = names.map(quote)
  const amounts = said.map((name, at) => amountOf(name, at, flows))
  const column = columnsOf(said, flows)
  const columns = Array.from({ length: Math.max(...column) + 1 }, (_, at) =>
    names.flatMap((_name, stage) => (column[stage] === at ? [stage] : [])),
  )
  const stages = read.map((stage, at) => ({ ...stage, said: said[at]!, column: column[at]!, amount: amounts[at]! }))
  ordered(said, columns, flows)
  placed(columns, stages)
  return { box, scale, stages, flows, columns }
}
