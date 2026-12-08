import {
  type Definition,
  expand,
  type InstanceFault,
  isInstanceFault,
  isRefusal,
  type Layer,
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
} from "../../block-props.js"
import type { LayoutFrame, Place, PartNode } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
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
    return described(list(item, slot.default as readonly string[], slot.most), slot.description)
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

const faultOf = (name: string, fault: InstanceFault) =>
  fault.refused === "props"
    ? new BlockPropertyError(fault.field, `${name}: ${fault.field} is refused (${fault.expect.code})`)
    : ours(name, `${fault.field} (${fault.expect.code})`)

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

function checked(name: string, layer: Layer, drawn: WeakSet<object>, kit: Kit): void {
  if (drawn.has(layer)) return
  for (const [prop, value] of [["name", layer.name], ...Object.entries(layer.props ?? {})] as const) {
    const spec = Object.hasOwn(doomProps, prop) ? doomProps[prop as PropName] : undefined
    if (spec === undefined || isRefusal(spec.read(resolved(value, kit)))) throw ours(name, `${layer.name}.${prop}`)
  }
  for (const child of layer.children ?? []) checked(name, child, drawn, kit)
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
      const drawn = new WeakSet<object>()
      const lookup: Parts = (part) =>
        knownParts().has(part)
          ? (given, place) => {
              const { children } = place as { readonly children?: readonly Layer[] }
              for (const child of children ?? []) checked(name, child, drawn, kit)
              const node = kit.part(part, given, place as Place)
              drawn.add(node)
              return node as unknown as Layer
            }
          : undefined
      const expanded = expand(definition(), values, lookup)
      if (isInstanceFault(expanded)) throw faultOf(name, expanded)
      checked(name, expanded.layer, drawn, kit)
      return expanded.layer as unknown as LayoutFrame | PartNode
    },
  })
}
