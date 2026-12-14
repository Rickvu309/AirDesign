import { counts, filled, items, names, type Values, quote } from "../../../tree/index.js"
import { eventOf, processKinds } from "../../../tree/index.js"
import { networkRules } from "../../../families/graphs/index.js"

const advice = "Use swimlane-flow for task ownership, or flowchart for plain branching."
const { named, joined, refuse } = networkRules("bpmn-process", advice)
const limits = counts({ columns: 7, rows: 2, pools: 3, objects: 14, flows: 18, messages: 4 })

const store = "Store"
const provider = "Bank"
const samplePools = [{ name: store }, { name: provider }]
const sampleNodes = [
  { name: "Order placed", pool: store, kind: "start", column: "1" },
  { name: "Request payment", pool: store, kind: "task", column: "2" },
  { name: "Receive decision", pool: store, kind: "task", column: "3" },
  { name: "Card approved?", label: "Approved?", pool: store, kind: "exclusive", column: "4" },
  { name: "Ship order", pool: store, kind: "task", column: "5" },
  { name: "Shipped", pool: store, kind: "end", column: "6" },
  { name: "Cancel order", pool: store, kind: "task", column: "5", row: "2" },
  { name: "Cancelled", pool: store, kind: "end", column: "6", row: "2" },
  { name: "Request arrives", label: "Request received", pool: provider, kind: "message start", column: "2" },
  { name: "Authorise card", pool: provider, kind: "task", column: "3" },
  { name: "End of day", label: "Day end", pool: provider, kind: "timer", column: "4" },
  { name: "Settle funds", pool: provider, kind: "task", column: "5" },
  { name: "Settled", pool: provider, kind: "end", column: "6" },
]
const sampleFlows = [
  { from: "Order placed", to: "Request payment" },
  { from: "Request payment", to: "Receive decision" },
  { from: "Receive decision", to: "Card approved?" },
  { from: "Card approved?", to: "Ship order", label: "Yes" },
  { from: "Ship order", to: "Shipped" },
  { from: "Card approved?", to: "Cancel order", label: "No" },
  { from: "Cancel order", to: "Cancelled" },
  { from: "Request arrives", to: "Authorise card" },
  { from: "Authorise card", to: "End of day" },
  { from: "End of day", to: "Settle funds" },
  { from: "Settle funds", to: "Settled" },
]
const sampleMessages = [
  { from: "Request payment", to: "Request arrives", label: "Payment request" },
  { from: "Authorise card", to: "Receive decision", label: "Card decision" },
]

export const processProps = {
  heading: filled("Orders ship only on approval; the bank settles at day end"),
  pools: items(["name"], samplePools, { min: 0, max: limits.pools }),
  nodes: items(["name", "pool", "kind", "column"], sampleNodes, { min: 0, max: limits.objects }, ["row", "label"]),
  flows: items(["from", "to"], sampleFlows, { min: 0, max: limits.flows }, ["label"]),
  messages: items(["from", "to", "label"], sampleMessages, { min: 0, max: limits.messages }),
  path: names(
    [
      "Order placed",
      "Request payment",
      "Receive decision",
      "Card approved?",
      "Ship order",
      "Shipped",
      "End of day",
      "Settle funds",
      "Settled",
    ],
    { min: 0, max: limits.objects },
    "node names along the sequence to light, or none",
  ),
}

function slot(value: string, maximum: number, field: string) {
  const position = Number(value)
  if (!Number.isInteger(position) || position < 1 || position > maximum)
    refuse("nodes", `give each ${field} a whole number from 1 to ${String(maximum)}`)
  return position - 1
}

export function readProcess(input: Values<typeof processProps>) {
  const pools = named("pools", input.pools)
  if (pools.size < 2 || input.messages.length === 0)
    refuse("messages", "join at least two named participant pools by message flow")

  const nodes = named(
    "nodes",
    input.nodes.map((node) => {
      const kind =
        processKinds.find((value) => value === node.kind.trim()) ??
        refuse("nodes", `${quote(node.kind)} is not a supported BPMN event, gateway or task type`)
      const pool = pools.get(node.pool.trim()) ?? refuse("nodes", `give ${quote(node.name)} a listed pool`)
      const row = slot(node.row ?? "1", limits.rows, "row")
      const column = slot(node.column, limits.columns, "column")
      return { ...node, pool, kind, row, column, label: (node.label ?? node.name).trim() }
    }),
  )
  const columns = Math.max(...[...nodes.values()].map(({ column }) => column + 1))
  if (![...nodes.values()].some(({ kind }) => kind === "exclusive" || kind === "parallel"))
    refuse("nodes", "add an exclusive or parallel gateway")
  if (![...nodes.values()].some(({ kind }) => kind === "parallel" || eventOf(kind)?.stage === "intermediate"))
    refuse("nodes", "add a typed intermediate event or a parallel gateway")

  const flows = joined(input.flows, nodes).map((flow) => {
    const from = nodes.get(flow.from)!
    const to = nodes.get(flow.to)!
    if (from.pool !== to.pool) refuse("flows", "keep sequence flow inside one pool")
    if (from.column >= to.column) refuse("flows", "place the target at least one column to the right")
    if (eventOf(from.kind)?.stage === "end" || eventOf(to.kind)?.stage === "start")
      refuse("flows", "start events have no incoming sequence flow and end events have no outgoing sequence flow")
    return { ...flow, from, to }
  })

  const rowsByPool = [...pools.values()].map((pool) => {
    const steps = [...nodes.values()].filter((node) => node.pool === pool)
    if (steps.length === 0) return { ...pool, rows: 0, steps }
    if (nodes.has(pool.name)) refuse("nodes", "use different names for flow objects and pools")
    if (
      !steps.some(({ kind }) => eventOf(kind)?.stage === "start") ||
      !steps.some(({ kind }) => eventOf(kind)?.stage === "end")
    )
      refuse("nodes", `give the ${quote(pool.name)} process a start and end event`)
    if (new Set(steps.map(({ row, column }) => `${row},${column}`)).size !== steps.length)
      refuse("nodes", `use each row and column position once in ${quote(pool.name)}`)
    const rows = Math.max(...steps.map(({ row }) => row + 1))
    if (!steps.some(({ row }) => row === 0)) refuse("nodes", `begin ${quote(pool.name)} in row 1`)
    for (const node of steps) {
      const incoming = flows.filter(({ to }) => to === node).length
      const outgoing = flows.filter(({ from }) => from === node).length
      const stage = eventOf(node.kind)?.stage
      if ((stage !== "start" && incoming === 0) || (stage !== "end" && outgoing === 0))
        refuse("flows", `connect ${quote(node.name)} to the process`)
      if ((node.kind === "parallel" || node.kind === "exclusive") && Math.max(incoming, outgoing) < 2)
        refuse("flows", `${quote(node.name)} needs at least two paths to split or join`)
    }
    return { ...pool, rows, steps }
  })

  const endpoint = (name: string) => {
    const node = nodes.get(name.trim())
    const pool =
      node?.pool ?? pools.get(name.trim()) ?? refuse("messages", `name a listed flow object or pool for ${quote(name)}`)
    return { node, pool, index: rowsByPool.findIndex((each) => each.name === pool.name) }
  }
  const ports = new Set<string>()
  const messages = input.messages.map((message, index) => {
    const from = endpoint(message.from)
    const to = endpoint(message.to)
    const label = message.label.trim()
    if (from.pool === to.pool) refuse("messages", "use message flow between different pools")
    if (Math.abs(from.index - to.index) !== 1)
      refuse("messages", "place connected participant pools next to one another")
    if (label === "") refuse("messages", "name the message being exchanged")
    if (from.node && !["task", "message throw", "message end"].includes(from.node.kind))
      refuse("messages", "send from a task, message throw, message end or pool")
    if (to.node && !["task", "message start", "message catch"].includes(to.node.kind))
      refuse("messages", "receive at a task, message start, message catch or pool")
    const column = from.node?.column ?? to.node?.column ?? 0
    if (to.node && to.node.column !== column)
      refuse("messages", "put the two flow objects of a message in the same column")
    const down = from.index < to.index
    for (const [end, towardBottom] of [
      [from, down],
      [to, !down],
    ] as const) {
      const pool = rowsByPool[end.index]!
      if (
        end.node &&
        pool.steps.some(
          (step) => step.column === column && (towardBottom ? step.row > end.node!.row : step.row < end.node!.row),
        )
      )
        refuse("messages", `clear the column between ${quote(end.node.name)} and its pool edge`)
    }
    const port = `${Math.min(from.index, to.index)},${column}`
    if (ports.has(port)) refuse("messages", "give each message a separate column between its pools")
    ports.add(port)
    return { from, to, label, index, column, down }
  })
  if (new Set(messages.flatMap(({ from, to }) => [from.pool, to.pool])).size !== pools.size)
    refuse("messages", "connect each pool by at least one message flow")
  return { pools: rowsByPool, nodes, flows, messages, columns }
}

export type Process = ReturnType<typeof readProcess>
export type ProcessStep = Process["pools"][number]["steps"][number]
