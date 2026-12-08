import { fieldValue } from "../model/index.js"
import { sameValue } from "../model/index.js"
import { descendantsOf, propOf, slidesOf } from "../model/index.js"
import type { Node, Write } from "../model/index.js"
import { type Draft, onwards } from "./intent-draft.js"
import type { Intent } from "./intent-read.js"
import type { Refusal } from "../model/index.js"
import { targetNode } from "./intent-set.js"
import { bindingGroups, bindable, type Variables } from "../model/index.js"

export type NamedLook = Readonly<Record<string, string>>

const singleFields: Readonly<Record<string, string>> = {
  radius: "radius",
  gap: "layout.gap",
  strokeWidth: "stroke.weight",
  opacity: "opacity",
}
const sides = ["t", "r", "b", "l"] as const
const edges = ["x", "y", "w", "h"] as const
const lookOps: ReadonlySet<unknown> = new Set(["insert", "update", "replace", "group"])
const alias = /^\{([^{}]+)\}$/

type Raw = Readonly<Record<string, unknown>>
type Misnamed = Refusal & { readonly field: string }
type Naming = { readonly variables: Variables; readonly named: Record<string, string>; misnamed?: Misnamed }

const fieldOfLook = (look: string, frame: boolean): string => {
  const [key = "", inner] = look.split(".")
  if (key === "padding") return `${frame ? "layout" : "text"}.padding${inner === undefined ? "" : `.${inner}`}`
  if (key === "gap") return frame ? "layout.gap" : "geometry.gap"
  return singleFields[key] ?? look
}

function valued(look: string, value: unknown, naming: Naming): unknown {
  const name = typeof value === "string" ? alias.exec(value)?.[1] : undefined
  if (name === undefined) return value
  const field = fieldOfLook(look, true)
  const found = naming.variables[name]
  if (typeof found === "number" && bindable(name, field)) {
    naming.named[look] = name
    return found
  }
  naming.misnamed ??= {
    refused: "shape",
    field: look,
    fault: "form",
    expect: { code: "one-of", options: bindingGroups(field) },
  }
  return value
}

function valuedEdges(look: string, value: unknown, keys: readonly string[], naming: Naming): unknown {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return valued(look, value, naming)
  return Object.fromEntries(
    Object.entries(value).map(([key, each]) => [
      key,
      keys.includes(key) ? valued(`${look}.${key}`, each, naming) : each,
    ]),
  )
}

export function namedValues(
  raw: unknown,
  variables: Variables | undefined,
): { readonly raw: unknown; readonly named?: NamedLook } | Misnamed {
  if (variables === undefined || typeof raw !== "object" || raw === null || !lookOps.has((raw as Raw).op))
    return { raw }
  const naming: Naming = { variables, named: {} }
  const values = Object.fromEntries(
    Object.entries(raw).map(([key, value]) => {
      if (key in singleFields) return [key, valued(key, value, naming)]
      if (key === "padding") return [key, valuedEdges(key, value, sides, naming)]
      if (key === "box") return [key, valuedEdges(key, value, edges, naming)]
      return [key, value]
    }),
  )
  if (naming.misnamed !== undefined) return naming.misnamed
  return Object.keys(naming.named).length === 0 ? { raw } : { raw: values, named: naming.named }
}

function subjectsOf(draft: Draft, after: Draft, intent: Intent): readonly Node[] {
  if (intent.op === "update") {
    if (!intent.target.startsWith("*.")) return [targetNode(after, intent.target)]
    const role = intent.target.slice(2)
    return slidesOf(after.doom).flatMap((slide) =>
      descendantsOf(after.doom, slide.id).filter((node) => propOf(node, "role") === role),
    )
  }
  const made = new Set(
    draft.writes.flatMap((write) => (write.prop === "type" && !draft.doom.nodes.has(write.node) ? [write.node] : [])),
  )
  return [...made].flatMap((id) => {
    const node = after.doom.nodes.get(id)
    const parent = propOf(node, "parent")
    return node === undefined || parent == null || made.has(parent.id) ? [] : [node]
  })
}

function wantedOf(intent: Intent, look: string): unknown {
  const [key = "", inner] = look.split(".")
  const value = (intent as Raw)[key]
  return inner === undefined || typeof value !== "object" || value === null ? value : (value as Raw)[inner]
}

export function namedWrites(draft: Draft, intent: Intent): readonly Write[] {
  const named = "named" in intent ? intent.named : undefined
  if (named === undefined) return []
  const after = onwards(draft)
  return subjectsOf(draft, after, intent).flatMap((node): Write[] => {
    const frame = node.type === "frame"
    const found = Object.entries(named).flatMap(([look, name]) => {
      const field = fieldOfLook(look, frame)
      const fields = look === "padding" ? sides.map((side) => `${field}.${side}`) : [field]
      const wanted = wantedOf(intent, look)
      return fields.flatMap((each) => (sameValue(fieldValue(node, each), wanted) ? [[each, name] as const] : []))
    })
    if (found.length === 0) return []
    const base = (draft.reading.read ?? draft.doom).revs.get(node.id)?.get("bound")
    const value = { ...propOf(node, "bound"), ...Object.fromEntries(found) }
    return [{ node: node.id, prop: "bound", value, ...(base === undefined ? {} : { base }) }]
  })
}
