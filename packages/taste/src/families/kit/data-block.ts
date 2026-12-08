import {
  type Definition,
  expand,
  type InstanceFault,
  isInstanceFault,
  isRefusal,
  type Layer,
  limits,
  type PropName,
  type Parts,
  props as doomProps,
  readDefinition,
} from "@airdesign/doom"
import {
  BlockPropertyError,
  choice,
  filled,
  icon,
  list,
  picture,
  type Property,
  records,
  text,
} from "../../tree/index.js"
import type { LayoutFrame, Place, PartNode } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { parts } from "../../parts/index.js"
import { type BlockDefinition, type BlockSpec, defineBlock } from "./define-block.js"

type Slot = Definition["props"][string]
type Words = Readonly<Record<string, Property<Value>>>
type Value = string | readonly string[] | readonly Readonly<Record<string, string>>[]
type Facts = Omit<BlockSpec<Words, "default">, "name" | "props" | "variants" | "build">

const alias = /^\{[^{}]+\}$/

let known: ReadonlySet<string> | undefined
const knownParts = () => (known ??= new Set(parts.map(({ name }) => name)))

function described<T extends Value>(property: Property<T>, said: string | undefined): Property<T> {
  return said === undefined ? property : { ...property, type: `${property.type}. ${said}` }
}

function propertyOf(name: string, field: string, slot: Slot): Property<Value> {
  if (slot.type === "picture") return described(picture(), slot.description)
  if (slot.type === "icon") return described(icon(slot.default), slot.description)
  if (slot.type === "choice") return described(choice(slot.options, slot.default), slot.description)
  if (slot.type === "text" && slot.lines === undefined && slot.words === undefined)
    return slot.required === true ? filled(slot.default, slot.description) : text(slot.default, slot.description)
  if (slot.type === "text") throw new Error(`${name}: no block property reads the slot ${field}`)
  const count = { min: slot.least ?? 0, max: slot.most }
  if (typeof slot.of.type === "string") {
    const item = propertyOf(name, `${field}.of`, slot.of as Slot) as Property<string>
    const all = list(item, slot.default as readonly string[], slot.most)
    const least: Property<readonly string[]> = {
      ...all,
      type: `a list of ${String(count.min)} to ${String(count.max)} items, each ${item.type}`,
      accepts: (value): value is readonly string[] => all.accepts(value) && value.length >= count.min,
    }
    return described(count.min > 0 ? least : all, slot.description)
  }
  const fields = Object.fromEntries(
    Object.entries(slot.of).map(([key, each]) => [
      key,
      propertyOf(name, `${field}.of.${key}`, each) as Property<string>,
    ]),
  )
  return described(
    records(fields, slot.default as readonly Readonly<Record<string, string>>[], count),
    slot.description,
  )
}

const ours = (name: string, where: string) =>
  new BlockPropertyError(
    "block",
    `${name}: AirDesign cannot draw this block, a fault in the block itself at ${where}. Your props are fine; use another block.`,
  )

const codeOf = ({ expect }: InstanceFault): string => (expect.code === "layer" ? `layer ${expect.prop}` : expect.code)

const faultOf = (name: string, fault: InstanceFault) =>
  fault.refused === "props"
    ? new BlockPropertyError(fault.field, `${name}: ${fault.field} is refused (${codeOf(fault)})`)
    : ours(name, `${fault.field} (${codeOf(fault)})`)

function resolved(value: unknown, kit: Kit): unknown {
  if (typeof value === "string" && alias.test(value)) {
    try {
      return kit.number(value as `{${string}}`)
    } catch {
      return value
    }
  }
  if (Array.isArray(value)) return value.map((each: unknown) => resolved(each, kit))
  if (typeof value !== "object" || value === null) return value
  return Object.fromEntries(Object.entries(value).map(([key, each]) => [key, resolved(each, kit)]))
}

const givenFault = (prop: string, value: unknown): InstanceFault => ({
  refused: "props",
  field: prop,
  expect:
    prop === "name" && typeof value === "string" && value.length > limits.name
      ? { code: "name", most: limits.name }
      : { code: "layer", prop },
})

function drawnFault(
  name: string,
  node: Layer,
  given: Readonly<Record<string, unknown>>,
  passed: ReadonlySet<unknown>,
  kit: Kit,
): InstanceFault | undefined {
  const stack = [node]
  for (let layer = stack.pop(); layer !== undefined; layer = stack.pop()) {
    if (passed.has(layer)) continue
    for (const [prop, value] of [["name", layer.name], ...Object.entries(layer.props ?? {})] as const) {
      const spec = Object.hasOwn(doomProps, prop) ? doomProps[prop as PropName] : undefined
      if (spec !== undefined && !isRefusal(spec.read(prop === "name" ? value : resolved(value, kit)))) continue
      const named = typeof given.name === "string" && given.name !== "" && String(value).includes(given.name)
      if (prop === "name" ? named : prop === "text" && typeof given.text === "string") return givenFault(prop, value)
      throw ours(name, `${layer.name}.${prop}`)
    }
    stack.push(...(layer.children ?? []))
  }
  return undefined
}

export function dataBlock(raw: unknown): BlockDefinition<Words, "default"> {
  const file = raw as Definition & { readonly block: Facts }
  const { definition: name } = file
  const props = Object.fromEntries(
    Object.entries(file.props).map(([field, slot]) => [field, propertyOf(name, field, slot)]),
  )
  let read: Definition | InstanceFault | undefined
  const definition = () => {
    const stub: Parts = (part) => (knownParts().has(part) ? () => ({ type: "frame", name: part }) : undefined)
    const found = (read ??= readDefinition(raw, stub))
    if (isInstanceFault(found)) throw faultOf(name, found)
    return found
  }
  return defineBlock({
    ...file.block,
    name,
    props,
    variants: [],
    build: (values, kit) => {
      const lookup: Parts = (part) =>
        knownParts().has(part)
          ? (given, place) => {
              const passed = new Set<unknown>((place as { readonly children?: readonly Layer[] }).children ?? [])
              const node = kit.part(part, given, place as Place) as unknown as Layer
              return drawnFault(name, node, given, passed, kit) ?? node
            }
          : undefined
      const expanded = expand(definition(), values, lookup, (value) => resolved(value, kit))
      if (isInstanceFault(expanded)) throw faultOf(name, expanded)
      return expanded.layer as unknown as LayoutFrame | PartNode
    },
  })
}
