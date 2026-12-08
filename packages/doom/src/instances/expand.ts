import { bytesOf, limits } from "../model/index.js"

import {
  type Definition,
  type DefinitionNode,
  type Expr,
  type InstanceFault,
  instanceLimits,
  type Layer,
  type LayerNode,
  type PartNode,
  type Parts,
  type RepeatNode,
  type Value,
  type When,
} from "./definition.js"
import { caught, oneOf, refuse } from "./refused.js"
import { slotValues } from "./slot-values.js"

type Scope = {
  readonly values: Readonly<Record<string, unknown>>
  readonly parts: Parts | undefined
  readonly chain: readonly string[]
  readonly count: { layers: number; bytes: number }
  readonly item?: unknown
  readonly index?: number
  readonly key?: string
}

export type Expanded = { readonly layer: Layer; readonly props: Readonly<Record<string, unknown>> }

const operators = ["$slot", "$item", "$index", "$format", "$length", "$match"]
const isExpr = (raw: object): raw is Expr => operators.some((key) => Object.hasOwn(raw, key))
const empty = (found: unknown): boolean =>
  Array.isArray(found) ? found.length === 0 : String(found ?? "").trim() === ""

function slotOf(scope: Scope, name: string): unknown {
  return Object.hasOwn(scope.values, name)
    ? scope.values[name]
    : refuse("definition", name, oneOf(Object.keys(scope.values)))
}

const sizeOf = (found: unknown): number =>
  typeof found === "string"
    ? bytesOf(found)
    : Array.isArray(found)
      ? found.reduce((sum: number, each: unknown) => sum + sizeOf(each), 1)
      : 1

function spent<T>(scope: Scope, found: T): T {
  if ((scope.count.bytes += sizeOf(found)) > limits.body)
    refuse("definition", "root", { code: "bytes", most: limits.body })
  return found
}

const orElse = (found: unknown, fallback: Value | undefined, scope: Scope): unknown =>
  fallback !== undefined && empty(found) ? value(fallback, scope) : found

function evaluate(expr: Expr, scope: Scope): unknown {
  if ("$slot" in expr) return orElse(spent(scope, slotOf(scope, expr.$slot)), expr.else, scope)
  if ("$item" in expr) return orElse(spent(scope, scope.item), expr.else, scope)
  if ("$index" in expr) return (scope.index ?? 0) + expr.$index
  if ("$format" in expr) {
    const n = String((scope.index ?? 0) + 1)
    return spent(
      scope,
      expr.$format.replaceAll("{n}", () => n).replaceAll("{key}", () => scope.key ?? ""),
    )
  }
  if ("$length" in expr) return String(value(expr.$length, scope)).length
  const picked = String(typeof expr.$match === "string" ? slotOf(scope, expr.$match) : value(expr.$match, scope))
  if (Object.hasOwn(expr.cases, picked)) return value(expr.cases[picked]!, scope)
  const field = typeof expr.$match === "string" ? expr.$match : "$match"
  return refuse("props", field, oneOf(Object.keys(expr.cases)))
}

function value(raw: Value, scope: Scope): unknown {
  if (raw === null || typeof raw !== "object") return spent(scope, raw)
  if (isExpr(raw)) return evaluate(raw, scope)
  spent(scope, null)
  if (Array.isArray(raw)) return raw.map((each: Value) => value(each, scope))
  const record = raw as Readonly<Record<string, Value>>
  return Object.fromEntries(Object.keys(record).map((key) => [spent(scope, key), value(record[key]!, scope)]))
}

function holds(when: When | undefined, scope: Scope): boolean {
  if (when === undefined) return true
  if ("present" in when) return !empty(slotOf(scope, when.present))
  if ("isNot" in when) return slotOf(scope, when.slot) !== when.isNot
  return slotOf(scope, when.slot) === when.is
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

function layer(node: LayerNode, scope: Scope): Layer {
  counted(scope)
  return {
    type: node.type,
    name: String(value(node.name, scope)),
    ...(node.props === undefined ? {} : { props: value(node.props, scope) as Readonly<Record<string, unknown>> }),
    ...(node.children === undefined ? {} : { children: node.children.flatMap((child) => expandNode(child, scope)) }),
  }
}

function dataPart(definition: Definition, given: unknown, scope: Scope): Layer {
  if (scope.chain.includes(definition.definition))
    return refuse("definition", definition.definition, {
      code: "no-cycle",
      loop: [...scope.chain, definition.definition],
    })
  if (scope.chain.length >= instanceLimits.depth)
    return refuse("definition", definition.definition, { code: "depth", most: instanceLimits.depth })
  const values = slotValues(definition, given)
  return expandNode(definition.root, {
    values,
    parts: scope.parts,
    chain: [...scope.chain, definition.definition],
    count: scope.count,
  })[0]!
}

function part(node: PartNode, scope: Scope): Layer {
  counted(scope)
  const found = scope.parts?.(node.$part) ?? refuse("definition", node.$part, { code: "known-part" })
  const props = (node.props === undefined ? {} : value(node.props, scope)) as Readonly<Record<string, unknown>>
  const place = (node.place === undefined ? {} : value(node.place, scope)) as Readonly<Record<string, unknown>>
  const children = node.children?.flatMap((child) => expandNode(child, scope))
  if (typeof found === "function")
    return drawnLayers(found(props, children === undefined ? place : { ...place, children }), scope)
  const drawn = dataPart(found, props, scope)
  if (node.place === undefined && children === undefined) return drawn
  return {
    ...drawn,
    props: { ...drawn.props, ...place },
    ...(children === undefined ? {} : { children: [...(drawn.children ?? []), ...children] }),
  }
}

function rows(node: RepeatNode, scope: Scope): readonly Layer[] {
  const items = slotOf(scope, node.$repeat) as readonly unknown[]
  const seen = new Set<string>()
  return items.flatMap((item, index) => {
    const key = String(item)
    if (seen.has(key)) refuse("props", `${node.$repeat}[${String(index)}]`, { code: "distinct" })
    seen.add(key)
    return expandNode(node.node, { ...scope, item, index, key }).map((each) => ({
      ...each,
      key: `${node.$repeat}:${key}`,
    }))
  })
}

function expandNode(node: DefinitionNode, scope: Scope): readonly Layer[] {
  if ("$repeat" in node) return rows(node, scope)
  if (!holds(node.$when, scope)) return []
  return ["$part" in node ? part(node, scope) : layer(node, scope)]
}

export function expand(definition: Definition, props?: unknown, parts?: Parts): Expanded | InstanceFault {
  return caught(() => {
    const values = slotValues(definition, props)
    const scope = { values, parts, chain: [definition.definition], count: { layers: 0, bytes: 0 } }
    return { layer: expandNode(definition.root, scope)[0]!, props: values }
  })
}
