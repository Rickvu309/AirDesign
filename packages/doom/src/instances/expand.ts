import { accepts, bytesOf, isRefusal, limits, type PropName, props as doomProps } from "../model/index.js"

import {
  type Definition,
  type DefinitionNode,
  type Expr,
  type InstanceExpect,
  type InstanceFault,
  instanceLimits,
  isRecordList,
  type Item,
  type Layer,
  type LayerNode,
  type ListSlot,
  type PartNode,
  type Parts,
  type RepeatNode,
  type Slot,
  type Subject,
  type Value,
  type When,
} from "./definition.js"
import { readOnce } from "./read-definition.js"
import { at, caught, isInstanceFault, oneOf, refuse } from "./refused.js"
import { slotValues, storedBytes } from "./slot-values.js"

type Fed = readonly string[]
type Drawn = {
  readonly layer: Layer
  readonly named: () => Fed
  readonly at: string
  readonly row?: true
  readonly host?: true
}
type Resolve = (value: unknown) => unknown
type Count = { layers: number; bytes: number; reads?: string[] | undefined; keys?: Map<string, () => Fed> }
type Row = { readonly list: string; readonly index: number; readonly item: unknown; readonly key: string }

type Scope = {
  readonly slots: Readonly<Record<string, Slot>>
  readonly values: Readonly<Record<string, unknown>>
  readonly fedOf: (slot: string) => Fed
  readonly parts: Parts | undefined
  readonly resolve: Resolve
  readonly chain: readonly string[]
  readonly count: Count
  readonly site: string
  readonly row?: Row
}

export type Expanded = { readonly layer: Layer; readonly props: Readonly<Record<string, unknown>> }

const operators = ["$slot", "$item", "$index", "$format", "$length", "$match"]
const isExpr = (raw: object): raw is Expr => operators.some((key) => Object.hasOwn(raw, key))
const empty = (found: unknown): boolean =>
  Array.isArray(found) ? found.length === 0 : String(found ?? "").trim() === ""

const settable = Object.fromEntries(
  (["frame", "shape"] as const).map((type) => [
    type,
    accepts[type].filter((prop) => !["type", "parent", "name", "origin", "hand"].includes(prop)) as readonly string[],
  ]),
) as Readonly<Record<Layer["type"], readonly string[]>>

const asGiven: Resolve = (found) => found

const holdsToken = (found: unknown): boolean =>
  typeof found === "string"
    ? found.length > 2 && found.startsWith("{") && found.endsWith("}")
    : typeof found === "object" && found !== null && Object.values(found).some(holdsToken)

function blame(fed: Fed, field: string, expect: InstanceExpect): never {
  return fed.length > 0 ? refuse("props", fed[0]!, expect) : refuse("definition", field, expect)
}

function traced(scope: Scope, run: (quiet: Scope) => unknown): Fed {
  const count: Count = { layers: 0, bytes: 0, reads: [] }
  run({ ...scope, count })
  return count.reads!
}

const fedBy = (scope: Scope, fed: () => Fed): void => void scope.count.reads?.push(...fed())

function slotOf(scope: Scope, name: string): unknown {
  return Object.hasOwn(scope.values, name)
    ? scope.values[name]
    : refuse("definition", name, oneOf(Object.keys(scope.values)))
}

const listSizes = new WeakMap<readonly unknown[], number>()

function sizeOf(found: unknown): number {
  if (typeof found === "string") return instanceLimits.value + bytesOf(found)
  if (Array.isArray(found)) {
    const known = listSizes.get(found)
    if (known !== undefined) return known
    const size = found.reduce<number>((sum, each: unknown) => sum + sizeOf(each), instanceLimits.value)
    listSizes.set(found, size)
    return size
  }
  if (typeof found !== "object" || found === null) return instanceLimits.value
  const record = found as Readonly<Record<string, unknown>>
  return Object.keys(record).reduce<number>(
    (sum, key) => sum + bytesOf(key) + sizeOf(record[key]),
    instanceLimits.value,
  )
}

function itemOf(scope: Scope, field: true | string): unknown {
  if (scope.row === undefined) return refuse("definition", String(field), { code: "inside-repeat" })
  if (field === true) return scope.row.item
  const item = scope.row.item as Item
  return Object.hasOwn(item, field) ? item[field] : refuse("definition", field, oneOf(Object.keys(item)))
}

function rowFed(scope: Scope, row: Row, field: true | string): Fed {
  const list = scope.fedOf(row.list)
  const each = list.length === 1 ? [at(list[0]!, row.index)] : list
  return field === true || list.length !== 1 ? each : [at(each[0]!, field)]
}

const subjectOf = (scope: Scope, subject: Subject): unknown =>
  typeof subject === "string" ? slotOf(scope, subject) : itemOf(scope, subject.$item)

function charged(scope: Scope, units: number): void {
  if ((scope.count.bytes += units) > limits.body) refuse("definition", "root", { code: "bytes", most: limits.body })
}

function spent<T>(scope: Scope, found: T): T {
  charged(scope, sizeOf(found))
  return found
}

function orElse(found: unknown, fallback: Value | undefined, scope: Scope, fed: () => Fed): unknown {
  if (fallback !== undefined && empty(found)) return value(fallback, scope)
  fedBy(scope, fed)
  return found
}

function picked(expr: Extract<Expr, { $match: unknown }>, scope: Scope): string {
  const reads = scope.count.reads
  scope.count.reads = undefined
  try {
    return String(typeof expr.$match === "string" ? slotOf(scope, expr.$match) : value(expr.$match, scope))
  } finally {
    scope.count.reads = reads
  }
}

function evaluate(expr: Expr, scope: Scope): unknown {
  charged(scope, instanceLimits.value)
  if ("$slot" in expr)
    return orElse(spent(scope, slotOf(scope, expr.$slot)), expr.else, scope, () => scope.fedOf(expr.$slot))
  if ("$item" in expr)
    return orElse(spent(scope, itemOf(scope, expr.$item)), expr.else, scope, () =>
      rowFed(scope, scope.row!, expr.$item),
    )
  if ("$index" in expr) return (scope.row?.index ?? 0) + expr.$index
  if ("$format" in expr) {
    const n = String((scope.row?.index ?? 0) + 1)
    const row = scope.row
    if (row !== undefined && expr.$format.includes("{key}")) {
      const slot = scope.slots[row.list] as ListSlot
      fedBy(scope, () => rowFed(scope, row, isRecordList(slot) ? slot.key : true))
    }
    return spent(
      scope,
      expr.$format.replaceAll("{n}", () => n).replaceAll("{key}", () => scope.row?.key ?? ""),
    )
  }
  if ("$length" in expr) return String(value(expr.$length, scope)).length
  const choice = picked(expr, scope)
  if (Object.hasOwn(expr.cases, choice)) return value(expr.cases[choice]!, scope)
  const subject = expr.$match
  const fed = typeof subject === "string" ? scope.fedOf(subject) : traced(scope, (quiet) => value(subject, quiet))
  return blame(fed, typeof subject === "string" ? subject : "$match", oneOf(Object.keys(expr.cases)))
}

function value(raw: Value, scope: Scope): unknown {
  if (raw === null || typeof raw !== "object") return spent(scope, raw)
  if (isExpr(raw)) return evaluate(raw, scope)
  spent(scope, null)
  if (Array.isArray(raw)) return raw.map((each: Value) => value(each, scope))
  const record = raw as Readonly<Record<string, Value>>
  return Object.fromEntries(Object.keys(record).map((key) => [spent(scope, key), value(record[key]!, scope)]))
}

const values = (raw: Readonly<Record<string, Value>> | undefined, scope: Scope): Readonly<Record<string, unknown>> =>
  raw === undefined ? {} : (value(raw, scope) as Readonly<Record<string, unknown>>)

const fedOfValue = (raw: Readonly<Record<string, Value>> | undefined, key: string, scope: Scope): Fed =>
  raw !== undefined && Object.hasOwn(raw, key) ? traced(scope, (quiet) => value(raw[key]!, quiet)) : []

function holds(when: When | undefined, scope: Scope): boolean {
  if (when === undefined) return true
  if ("present" in when) return !empty(subjectOf(scope, when.present))
  if ("isNot" in when) return subjectOf(scope, when.slot) !== when.isNot
  return subjectOf(scope, when.slot) === when.is
}

function counted(scope: Scope): void {
  if ((scope.count.layers += 1) > limits.elements) refuse("definition", "root", { code: "size", most: limits.elements })
}

function drawnLayers(drawn: Layer, scope: Scope): Layer {
  const stack = [...(drawn.children ?? [])]
  for (let each = stack.pop(); each !== undefined; each = stack.pop()) {
    counted(scope)
    stack.push(...(each.children ?? []))
  }
  return drawn
}

function nameExpect(name: string): InstanceExpect {
  if (name.trim() === "") return { code: "filled" }
  return bytesOf(name) > limits.name ? { code: "name", most: limits.name } : { code: "layer", prop: "name" }
}

function checkedProps(
  type: Layer["type"],
  props: Readonly<Record<string, unknown>>,
  raw: Readonly<Record<string, Value>> | undefined,
  field: string,
  scope: Scope,
): void {
  for (const prop of Object.keys(props)) {
    const where = at(field, prop)
    if (!settable[type].includes(prop)) refuse("definition", where, oneOf(settable[type]))
    if (!isRefusal(doomProps[prop as PropName].read(scope.resolve(props[prop])))) continue
    const token = scope.resolve === asGiven && holdsToken(props[prop])
    blame(fedOfValue(raw, prop, scope), where, token ? { code: "token" } : { code: "layer", prop })
  }
}

function distinct(drawn: readonly Drawn[], before: readonly Drawn[] = []): readonly Layer[] {
  const seen = new Map<string, Drawn>(before.map((each) => [each.layer.name, each]))
  for (const each of drawn) {
    if (each.host === true) continue
    const same = seen.get(each.layer.name)
    seen.set(each.layer.name, each)
    if (same === undefined) continue
    const [fed, was] = [each.named(), same.named()]
    if (fed.length === 0 && each.row === true && each.at === same.at)
      refuse("definition", each.at, { code: "key-in-name" })
    blame(fed, each.at, { code: "same-name", same: was[0] ?? same.at })
  }
  return drawn.map((each) => each.layer)
}

const childrenOf = (nodes: readonly DefinitionNode[], scope: Scope, field: string): readonly Drawn[] =>
  nodes.flatMap((child, index) => expandNode(child, scope, at(at(field, "children"), index)))

function layer(node: LayerNode, scope: Scope, field: string): Drawn {
  counted(scope)
  const name = String(value(node.name, scope))
  if (isRefusal(doomProps.name.read(name)))
    blame(
      traced(scope, (quiet) => value(node.name, quiet)),
      at(field, "name"),
      nameExpect(name),
    )
  const props = values(node.props, scope)
  checkedProps(node.type, props, node.props, at(field, "props"), scope)
  const drawn: Layer = {
    type: node.type,
    name,
    ...(node.props === undefined ? {} : { props }),
    ...(node.children === undefined ? {} : { children: distinct(childrenOf(node.children, scope, field)) }),
  }
  return { layer: drawn, named: () => traced(scope, (quiet) => value(node.name, quiet)), at: at(field, "name") }
}

function dataPart(
  node: PartNode,
  definition: Definition,
  given: Readonly<Record<string, unknown>>,
  scope: Scope,
  field: string,
): Drawn {
  if (scope.chain.includes(definition.definition))
    return refuse("definition", definition.definition, {
      code: "no-cycle",
      loop: [...scope.chain, definition.definition],
    })
  if (scope.chain.length >= instanceLimits.depth)
    return refuse("definition", definition.definition, { code: "depth", most: instanceLimits.depth })
  const read = caught(() => slotValues(definition, given))
  if (isInstanceFault(read)) {
    const slot = read.field.split(/[.[]/u, 1)[0]!
    const where = at(at(field, "props"), slot)
    return Object.hasOwn(definition.props, slot)
      ? blame(fedOfValue(node.props, slot, scope), where, read.expect)
      : refuse("definition", where, read.expect)
  }
  return expandNode(
    definition.root,
    {
      slots: definition.props,
      values: spent(scope, read),
      fedOf: (slot) => fedOfValue(node.props, slot, scope),
      parts: scope.parts,
      resolve: scope.resolve,
      chain: [...scope.chain, definition.definition],
      count: scope.count,
      site: `${scope.site}${field}/`,
    },
    at(node.$part, "root"),
  )[0]!
}

function part(node: PartNode, scope: Scope, field: string): Drawn {
  counted(scope)
  const found = scope.parts?.(node.$part) ?? refuse("definition", at(field, "$part"), { code: "known-part" })
  const props = values(node.props, scope)
  const place = values(node.place, scope)
  const held = node.children === undefined ? undefined : childrenOf(node.children, scope, field)
  if (typeof found === "function") {
    const children = held === undefined ? undefined : distinct(held)
    const drawn = found(props, children === undefined ? place : { ...place, children })
    const named = () => fedOfValue(node.props, "name", scope)
    if (!isInstanceFault(drawn))
      return { layer: drawnLayers(drawn, scope), named, at: at(field, "props.name"), host: true }
    const where = node.props !== undefined && Object.hasOwn(node.props, drawn.field) ? "props" : "place"
    return blame(fedOfValue(node[where], drawn.field, scope), at(at(field, where), drawn.field), drawn.expect)
  }
  const definition = readOnce(found, scope.parts)
  if (isInstanceFault(definition))
    return refuse(
      "definition",
      definition.field === "" ? node.$part : at(node.$part, definition.field),
      definition.expect,
    )
  const root = dataPart(node, definition, props, scope, field)
  const drawn = root.layer
  if (node.place === undefined && held === undefined) return root
  if (held !== undefined && drawn.type !== "frame") refuse("definition", at(node.$part, "root.type"), oneOf(["frame"]))
  checkedProps(drawn.type, place, node.place, at(field, "place"), scope)
  const own = (drawn.children ?? []).map((layer) => ({ layer, named: () => [], at: at(node.$part, "root.children") }))
  const children = held === undefined ? undefined : distinct(held, own)
  const placed = {
    ...drawn,
    props: { ...drawn.props, ...place },
    ...(children === undefined ? {} : { children: [...(drawn.children ?? []), ...children] }),
  }
  return { ...root, layer: placed }
}

function rows(node: RepeatNode, scope: Scope, field: string): readonly Drawn[] {
  const items = slotOf(scope, node.$repeat) as readonly unknown[]
  const slot = scope.slots[node.$repeat] as ListSlot
  const seen = new Set<string>()
  return items.flatMap((item, index) => {
    const key = isRecordList(slot) ? (item as Item)[slot.key]! : String(item)
    const row = { list: node.$repeat, index, item, key }
    if (seen.has(key)) blame(rowFed(scope, row, true), at(field, "$repeat"), { code: "distinct" })
    seen.add(key)
    const keyed = `${scope.site}${node.$repeat}:${key}`
    const met = scope.count.keys?.get(keyed)
    if (met !== undefined) {
      const fed = rowFed(scope, row, true)
      blame(fed.length > 0 ? fed : met(), at(field, "$repeat"), { code: "distinct" })
    }
    scope.count.keys?.set(keyed, () => rowFed(scope, row, true))
    const drawn = expandNode(node.node, { ...scope, row, site: `${keyed}/` }, at(field, "node"))
    if (drawn.length === 0) counted(scope)
    return drawn.map((each): Drawn => ({ ...each, layer: { ...each.layer, key: keyed }, row: true }))
  })
}

function expandNode(node: DefinitionNode, scope: Scope, field: string): readonly Drawn[] {
  if ("$repeat" in node) return rows(node, scope, field)
  if (!holds(node.$when, scope)) return []
  return ["$part" in node ? part(node, scope, field) : layer(node, scope, field)]
}

export function expand(
  definition: Definition,
  props?: unknown,
  parts?: Parts,
  resolve: Resolve = asGiven,
): Expanded | InstanceFault {
  return caught(() => {
    const read = readOnce(definition, parts)
    if (isInstanceFault(read)) return read
    const values = slotValues(read, props)
    const given = props as Readonly<Record<string, unknown>> | undefined
    const scope = {
      slots: read.props,
      values,
      fedOf: (slot: string): Fed => (given !== undefined && Object.hasOwn(given, slot) ? [slot] : []),
      parts,
      resolve,
      chain: [read.definition],
      count: { layers: 0, bytes: 0, keys: new Map() },
      site: "",
    }
    const layer = expandNode(read.root, scope, "root")[0]!.layer
    if (read.kind === "block" && layer.type !== "frame") refuse("definition", "root.type", oneOf(["frame"]))
    const size = storedBytes(read.definition, read.v, values)
    if (size >= limits.row) refuse("props", "", { code: "stored", most: limits.row - 1, size })
    return { layer, props: values }
  })
}
