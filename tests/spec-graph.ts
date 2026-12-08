type Value = boolean | number | string
type Spec = Record<string, Value>
export type Graph = {
  states: Map<string, Spec>
  edges: { from: string; to: string; action: string }[]
}
type ListValue = Value | readonly ListValue[]
export type ListGraph = {
  states: Map<string, Record<string, ListValue>>
  edges: Graph["edges"]
}

function splitItems(inner: string): string[] {
  const items: string[] = []
  let depth = 0
  let quoted = false
  let start = 0
  for (let at = 0; at < inner.length; at += 1) {
    const char = inner[at]
    if (char === '"') quoted = !quoted
    if (quoted) continue
    const pair = inner.slice(at, at + 2)
    if (pair === "<<" || pair === ">>") {
      depth += pair === "<<" ? 1 : -1
      at += 1
      continue
    }
    if (char === "{") depth += 1
    if (char === "}") depth -= 1
    if (char === "," && depth === 0) {
      items.push(inner.slice(start, at).trim())
      start = at + 1
    }
  }
  const last = inner.slice(start).trim()
  return last === "" ? items : [...items, last]
}

function parseValue(raw: string): ListValue {
  if (raw.startsWith("<<") && raw.endsWith(">>")) return splitItems(raw.slice(2, -2)).map(parseValue)
  if (raw.startsWith("{") && raw.endsWith("}")) return splitItems(raw.slice(1, -1)).map(parseValue)
  if (raw === "TRUE") return true
  if (raw === "FALSE") return false
  if (raw.startsWith('"') && raw.endsWith('"')) return raw.slice(1, -1)
  const number = Number(raw)
  if (Number.isNaN(number)) throw new Error(`bad value ${raw}`)
  return number
}

function parseLabel(label: string): Record<string, ListValue> {
  const spec: Record<string, ListValue> = {}
  for (const part of label.split("\n")) {
    const [, name, raw] = part.match(/^\/\\ (\w+) = (.+)$/) ?? []
    if (name === undefined || raw === undefined) throw new Error(`bad state line ${part}`)
    spec[name] = parseValue(raw)
  }
  return spec
}

export function parseDot(dot: string): Graph {
  const graph = parseListDot(dot)
  for (const state of graph.states.values())
    for (const [name, value] of Object.entries(state))
      if (Array.isArray(value)) throw new Error(`bad value for ${name}: a list needs parseListDot`)
  return graph as Graph
}

export function parseListDot(dot: string): ListGraph {
  const states = new Map<string, Record<string, ListValue>>()
  const edges: Graph["edges"] = []
  for (const line of dot.split("\n")) {
    const [, id, text] = line.match(/^(-?\d+) \[label="(.*)"(?:,style = filled)?\]?;?$/) ?? []
    if (id !== undefined && text !== undefined) {
      const label = text.replaceAll("\\\\", "\\").replaceAll("\\n", "\n").replaceAll('\\"', '"')
      states.set(id, parseLabel(label))
      continue
    }
    const [, from, to, action] = line.match(/^(-?\d+) -> (-?\d+) \[label="([^"]+)"/) ?? []
    if (from !== undefined && to !== undefined && action !== undefined) edges.push({ from, to, action })
  }
  return { states, edges }
}

export function edgesBySource(graph: Graph): ReadonlyMap<string, readonly Graph["edges"][number][]> {
  const groups = new Map<string, Graph["edges"]>()
  for (const edge of graph.edges) {
    const held = groups.get(edge.from)
    if (held === undefined) groups.set(edge.from, [edge])
    else held.push(edge)
  }
  return groups
}
