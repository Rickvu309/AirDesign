import { advise, type Item, quote } from "../../../tree/index.js"
import { networkRules } from "../../../families/graphs/index.js"

export type Association = { readonly actor: string; readonly goal: string }
type Relation = {
  readonly from: string
  readonly to: string
  readonly kind: "include" | "extend"
  readonly condition: string
}

type Slot = { readonly column: number; readonly row: number }
type Point = { readonly x: number; readonly y: number }
type Span = readonly [Point, Point]
type Obstacle = { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number }

type Actor = { readonly name: string; readonly column: number }
type Geometry = {
  readonly columns: readonly [readonly [number, number], readonly [number, number]]
  readonly hands: readonly [number, number]
  readonly halfGoal: number
  readonly noteTop: number
  readonly noteBottom: number
}

const spanOf = (a: Point, b: Point): Span => (a.x < b.x ? [a, b] : [b, a])
const rowAt = ([a, b]: Span, x: number) => a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x)

function crosses(a: Span, b: Span) {
  const left = Math.max(a[0].x, b[0].x)
  const right = Math.min(a[1].x, b[1].x)
  if (left >= right) return false
  const start = rowAt(a, left) - rowAt(b, left)
  const end = rowAt(a, right) - rowAt(b, right)
  return start * end < 0 || (start === 0 && end === 0)
}

function enters(span: Span, { left: start, right: end, top, bottom }: Obstacle) {
  const left = Math.max(span[0].x, start)
  const right = Math.min(span[1].x, end)
  if (left >= right) return false
  const a = rowAt(span, left)
  const b = rowAt(span, right)
  return Math.min(a, b) < bottom && Math.max(a, b) > top
}

function arrangeActors(
  actors: readonly Actor[],
  associations: readonly Association[],
  goals: ReadonlyMap<string, Slot>,
  rows: readonly number[],
  geometry: Geometry,
  spans: readonly Span[],
  notes: readonly Obstacle[],
) {
  const column = (slot: Slot) => geometry.columns[slot.column === 0 ? 0 : 1]
  const blocked = [...goals.values()].map((slot) => {
    const [left, right] = column(slot)
    return { left, right, top: slot.row - geometry.halfGoal, bottom: slot.row + geometry.halfGoal }
  })
  const placed = new Map<string, Slot>()
  const routes: Span[] = [...spans]
  let best: { distance: number; slots: ReadonlyMap<string, Slot> } | undefined
  function next(at: number, distance: number) {
    if (best !== undefined && distance >= best.distance) return
    const actor = actors[at]
    if (actor === undefined) {
      best = { distance, slots: new Map(placed) }
      return
    }
    const side = actor.column === 0 ? 0 : 1
    const targets = associations.filter(({ actor: name }) => name === actor.name).map(({ goal }) => goals.get(goal)!)
    for (const row of rows) {
      if ([...placed.values()].some((slot) => slot.column === side && slot.row === row)) continue
      const links = targets.map((goal) =>
        spanOf({ x: geometry.hands[side], y: row }, { x: column(goal)[side], y: goal.row }),
      )
      if (
        links.some(
          (link) =>
            blocked.some((box) => enters(link, box)) ||
            notes.some((box) => enters(link, box)) ||
            routes.some((route) => crosses(link, route)),
        )
      )
        continue
      const cost = targets.reduce(
        (sum, goal) => sum + Math.abs(row - goal.row) + (side === goal.column ? 0 : rows.length),
        0,
      )
      placed.set(actor.name, { row, column: side })
      routes.push(...links)
      next(at + 1, distance + cost)
      routes.length -= links.length
      placed.delete(actor.name)
    }
  }
  next(0, 0)
  return best
}

export function placeUseCases(
  names: readonly string[],
  actors: readonly Actor[],
  associations: readonly Association[],
  relations: readonly Relation[],
  rowCount: number,
  geometry: Geometry,
) {
  const rows = Array.from({ length: rowCount }, (_, row) => row)
  const slots = rows.flatMap((row) => [
    { row, column: 0 },
    { row, column: 1 },
  ])
  const goals = new Map<string, Slot>()
  const left = geometry.columns[0][1]
  const right = geometry.columns[1][0]
  let best: { distance: number; goals: ReadonlyMap<string, Slot>; actors: ReadonlyMap<string, Slot> } | undefined
  function next(at: number) {
    if (best?.distance === 0) return
    const name = names[at]
    if (name === undefined) {
      const spans: Span[] = []
      const notes: Obstacle[] = []
      for (const { from, to, condition } of relations) {
        const [a, b] = [goals.get(from)!, goals.get(to)!]
        if (a.column === b.column || (condition !== "" && a.row !== b.row)) return
        const [start, end] = a.column === 0 ? [a, b] : [b, a]
        const span: Span = [
          { x: left, y: start.row },
          { x: right, y: end.row },
        ]
        if (spans.some((other) => crosses(span, other))) return
        spans.push(span)
        if (condition !== "")
          notes.push({ left, right, top: start.row + geometry.noteTop, bottom: start.row + geometry.noteBottom })
      }
      if (spans.some((span) => notes.some((note) => enters(span, note)))) return
      const relationDistance = spans.reduce((sum, [a, b]) => sum + Math.abs(a.y - b.y), 0)
      if (best !== undefined && relationDistance >= best.distance) return
      const actorSlots = arrangeActors(actors, associations, goals, rows, geometry, spans, notes)
      if (actorSlots === undefined) return
      const distance = relationDistance + actorSlots.distance
      if (best === undefined || distance < best.distance)
        best = { distance, goals: new Map(goals), actors: actorSlots.slots }
      return
    }
    for (const slot of slots) {
      if ([...goals.values()].includes(slot)) continue
      goals.set(name, slot)
      next(at + 1)
      goals.delete(name)
    }
  }
  next(0)
  return best
}

export const sample = {
  subject: "Returns portal",
  actors: [{ name: "Shopper" }, { name: "Carrier" }, { name: "Support agent", side: "secondary" }],
  cases: [
    { name: "Start a return" },
    { name: "Check eligibility" },
    { name: "Ship a return" },
    { name: "Book a pickup" },
    { name: "Refund a return" },
    { name: "Text a receipt" },
  ],
  associations: [
    { actor: "Shopper", goal: "Start a return" },
    { actor: "Carrier", goal: "Ship a return" },
    { actor: "Support agent", goal: "Refund a return" },
  ],
  relations: [
    { from: "Start a return", to: "Check eligibility", kind: "include" },
    { from: "Book a pickup", to: "Ship a return", kind: "extend" },
    { from: "Text a receipt", to: "Refund a return", kind: "extend" },
  ],
}

export const alternatives =
  "Use system-context for systems and neighbours, or sequence-diagram for messages in one scenario."
export const { refuse, named } = networkRules("use-case", alternatives)
export const relationAdvice = "Give a base, an included behaviour and an extension using both «include» and «extend»."

export const wish = (field: string, note: string) => advise(field, "block-form", note)

export function relationsOf(
  raw: readonly Item<"from" | "to" | "kind", "condition">[],
  names: ReadonlyMap<string, { readonly key: string }>,
): Relation[] {
  const pairs = new Set<string>()
  const relations = raw.map<Relation>(({ from: source, to: target, kind, condition: clause = "" }) => {
    const from = source.trim()
    const to = target.trim()
    const condition = clause.trim()
    if (!names.has(from) || !names.has(to)) refuse("relations", "use two listed use-case names for every relationship")
    if (from === to) refuse("relations", "each relationship must connect distinct use cases")
    if (kind !== "include" && kind !== "extend") return refuse("relations", relationAdvice)
    if (kind === "include" && condition !== "") refuse("relations", "only «extend» accepts a condition")
    const pair = JSON.stringify([from, to].sort())
    if (pairs.has(pair)) refuse("relations", "use one relationship per pair of use cases")
    pairs.add(pair)
    return { from, to, kind, condition }
  })
  const reach = (start: string, aim: string, visited = new Set<string>()): boolean => {
    if (start === aim) return true
    if (visited.has(start)) return false
    visited.add(start)
    return relations.some(({ from, to }) => from === start && reach(to, aim, visited))
  }
  if (relations.some(({ from, to }) => reach(to, from)))
    refuse("relations", "use independent behaviour without a circular dependency")
  if (!relations.some(({ kind }) => kind === "include") || !relations.some(({ kind }) => kind === "extend"))
    wish("relations", `the diagram does not show both UML relationships. ${relationAdvice} ${alternatives}`)
  return relations
}

export function associationsOf(
  raw: readonly Association[],
  actors: ReadonlyMap<string, { readonly key: string }>,
  goals: ReadonlyMap<string, { readonly key: string }>,
): Association[] {
  const pairs = new Set<string>()
  const associations = raw.map(({ actor: role, goal: useCase }) => {
    const actor = role.trim()
    const goal = useCase.trim()
    if (!actors.has(actor) || !goals.has(goal))
      refuse("associations", "connect each listed actor to a listed use-case goal")
    const pair = JSON.stringify([actor, goal])
    if (pairs.has(pair)) refuse("associations", "list each actor and goal pair once")
    pairs.add(pair)
    return { actor, goal }
  })
  const idle = [...actors.keys()].find((name) => !associations.some(({ actor }) => actor === name))
  if (idle !== undefined)
    wish("associations", `${quote(idle)} has no goal. Connect each actor to at least one use case. ${alternatives}`)
  return associations
}
