import { bytesOf, definitionBytes, definitionLimits, limits } from "../model/index.js"

import {
  type Definition,
  type DefinitionNode,
  type FieldSlot,
  type InstanceFault,
  instanceLimits,
  isRecordList,
  type ListSlot,
  type Parts,
  type Slot,
  type TextSlot,
} from "./definition.js"
import { at, caught, oneOf, recordOf, refuse, unsafe } from "./refused.js"
import { lineBreak, storedBytes, slotValue, slotValues } from "./slot-values.js"

type Context = {
  readonly name: string
  readonly slots: Readonly<Record<string, Slot>>
  readonly parts: Parts | undefined
  readonly repeat: ListSlot | undefined
  readonly done: Set<string>
  readonly repeated: Set<string>
}

const slotName = /^[a-z][A-Za-z0-9]*$/
const fieldTypes = ["text", "icon", "picture", "choice"]
const slotTypes = [...fieldTypes, "list"]
const textLimits = ["required", "lines", "words"]
const described = ["description"]
const exprCompanions: Readonly<Record<string, readonly string[]>> = {
  $slot: ["else"],
  $item: ["else"],
  $index: [],
  $format: [],
  $length: [],
  $match: ["cases"],
}

function fields(raw: unknown, field: string, required: readonly string[], optional: readonly string[] = []) {
  const record = recordOf(raw) ?? refuse("definition", field, { code: "object" })
  for (const key of Object.keys(record))
    if (!required.includes(key) && !optional.includes(key))
      refuse("definition", at(field, key), oneOf([...required, ...optional]))
  for (const key of required) if (!Object.hasOwn(record, key)) refuse("definition", at(field, key), { code: "present" })
  return record
}

function text(raw: unknown, field: string, empty = false): string {
  if (typeof raw !== "string" || (!empty && raw.trim() === "")) return refuse("definition", field, { code: "text" })
  return unsafe(raw) ? refuse("definition", field, { code: "safe-text" }) : raw
}

const fromItem = (name: unknown): boolean =>
  ['"$item"', '"$index"', "{n}", "{key}"].some((mark) => JSON.stringify(name).includes(mark))

const short = (value: string, field: string): string =>
  value.length > limits.valueBytes ? refuse("definition", field, { code: "bytes", most: limits.valueBytes }) : value

function whole(raw: unknown, field: string, least: number, most?: number): number {
  if (typeof raw === "number" && Number.isInteger(raw) && raw >= least && (most === undefined || raw <= most))
    return raw
  return refuse("definition", field, { code: "whole-number", least, ...(most === undefined ? {} : { most }) })
}

function description(record: Readonly<Record<string, unknown>>, field: string): void {
  if (record.description === undefined) return
  const said = text(record.description, at(field, "description"))
  if (said.length > instanceLimits.description || bytesOf(said) > instanceLimits.description)
    refuse("definition", at(field, "description"), { code: "bytes", most: instanceLimits.description })
  if (lineBreak.test(said)) refuse("definition", at(field, "description"), { code: "one-line" })
}

function fits(slot: Slot, raw: unknown, field: string): void {
  const fault = caught(() => void slotValue(slot, raw, field))
  if (fault !== undefined) refuse("definition", fault.field, fault.expect)
}

function textSlot(record: Readonly<Record<string, unknown>>, field: string): TextSlot {
  if (record.required !== undefined && record.required !== true)
    refuse("definition", at(field, "required"), oneOf([true]))
  if (record.lines !== undefined && record.lines !== 1) refuse("definition", at(field, "lines"), oneOf([1]))
  if (record.words !== undefined) whole(record.words, at(field, "words"), 1)
  const slot = record as TextSlot
  fits(slot, text(record.default, at(field, "default"), true), at(field, "default"))
  return slot
}

function readList(raw: unknown, field: string): ListSlot {
  const of = recordOf(recordOf(raw)?.of)
  if (of?.type === "list") refuse("definition", at(at(field, "of"), "type"), { code: "no-nesting" })
  const records = of !== undefined && typeof of.type !== "string"
  const required = ["type", "of", "default", "most", ...(records ? ["key"] : [])]
  const record = fields(raw, field, required, ["least", ...described])
  if (records) {
    const items = readSlots(of, at(field, "of"), true)
    const keys = Object.keys(items).filter((name) => items[name]!.type === "text")
    if (!keys.includes(record.key as string)) refuse("definition", at(field, "key"), oneOf(keys))
  } else {
    if (of?.type !== "text") refuse("definition", at(at(field, "of"), "type"), oneOf(["text"]))
    textSlot(fields(record.of, at(field, "of"), ["type", "default"], textLimits), at(field, "of"))
  }
  const most = whole(record.most, at(field, "most"), 1, limits.elements)
  if (record.least !== undefined && whole(record.least, at(field, "least"), 0) > most)
    refuse("definition", at(field, "least"), { code: "whole-number", least: 0, most })
  const slot = record as ListSlot
  fits(slot, record.default, at(field, "default"))
  return slot
}

function readKind(type: string, raw: unknown, field: string): Slot {
  if (type === "text") return textSlot(fields(raw, field, ["type", "default"], [...textLimits, ...described]), field)
  if (type === "icon") {
    const record = fields(raw, field, ["type", "default"], described)
    text(record.default, at(field, "default"))
    return record as Slot
  }
  if (type === "picture") return fields(raw, field, ["type"], described) as Slot
  if (type === "choice") {
    const record = fields(raw, field, ["type", "options", "default"], described)
    const options = Array.isArray(record.options) ? (record.options as unknown[]) : []
    options.forEach((option, index) => text(option, at(at(field, "options"), index)))
    if (options.length === 0 || new Set(options).size !== options.length)
      refuse("definition", at(field, "options"), { code: "distinct" })
    if (!options.includes(record.default)) refuse("definition", at(field, "default"), oneOf(options as string[]))
    return record as Slot
  }
  return readList(raw, field)
}

function readSlot(raw: unknown, field: string, nested: boolean): Slot {
  const type = recordOf(raw)?.type
  if (nested && type === "list") return refuse("definition", at(field, "type"), { code: "no-nesting" })
  const types = nested ? fieldTypes : slotTypes
  if (typeof type !== "string" || !types.includes(type)) return refuse("definition", at(field, "type"), oneOf(types))
  const slot = readKind(type, raw, field)
  description(slot, field)
  return slot
}

function readSlots(raw: unknown, field: string, nested = false): Readonly<Record<string, Slot>> {
  const record = recordOf(raw) ?? refuse("definition", field, { code: "object" })
  const names = Object.keys(record)
  if (nested && names.length > instanceLimits.fields)
    refuse("definition", field, { code: "size", most: instanceLimits.fields })
  const slots: Record<string, Slot> = {}
  const folded = new Set<string>()
  for (const name of names) {
    if (!slotName.test(name)) refuse("definition", at(field, name), { code: "slot-name" })
    if (folded.has(name.toLowerCase())) refuse("definition", at(field, name), { code: "distinct" })
    folded.add(name.toLowerCase())
    slots[name] = readSlot(record[name], at(field, name), nested)
  }
  return slots
}

const slotsOf = (slots: Readonly<Record<string, Slot>>, type: Slot["type"]): readonly string[] =>
  Object.keys(slots).filter((name) => slots[name]!.type === type)

function slotNamed(context: Context, raw: unknown, field: string): Slot {
  const name = text(raw, field)
  const slot = Object.hasOwn(context.slots, name) ? context.slots[name] : undefined
  return slot ?? refuse("definition", field, oneOf(Object.keys(context.slots)))
}

function itemField(raw: unknown, field: string, context: Context): FieldSlot {
  const list = context.repeat ?? refuse("definition", field, { code: "inside-repeat" })
  if (!isRecordList(list)) return raw === true ? list.of : refuse("definition", field, oneOf([true]))
  if (typeof raw === "string" && Object.hasOwn(list.of, raw)) return list.of[raw]!
  return refuse("definition", field, oneOf(Object.keys(list.of)))
}

const subject = (raw: unknown, field: string, context: Context): Slot =>
  recordOf(raw) === undefined
    ? slotNamed(context, raw, field)
    : itemField(fields(raw, field, ["$item"]).$item, at(field, "$item"), context)

function readExpr(record: Readonly<Record<string, unknown>>, field: string, context: Context, depth: number): void {
  const operators = Object.keys(record).filter((key) => key.startsWith("$"))
  const operator = operators[0]!
  const companions = exprCompanions[operator]
  if (companions === undefined || operators.length > 1)
    return refuse("definition", at(field, operator), oneOf(Object.keys(exprCompanions)))
  fields(record, field, [operator], companions)
  const inside = (key: string) => readValue(record[key], at(field, key), context, depth + 1)
  if (record.else !== undefined) inside("else")
  if (operator === "$slot") slotNamed(context, record.$slot, at(field, "$slot"))
  if (operator === "$item") itemField(record.$item, at(field, "$item"), context)
  if (operator === "$index" && record.$index !== 0 && record.$index !== 1)
    refuse("definition", at(field, "$index"), oneOf([0, 1]))
  if (operator === "$format") short(text(record.$format, at(field, "$format")), at(field, "$format"))
  if (context.repeat === undefined && (operator === "$index" || operator === "$format"))
    refuse("definition", at(field, operator), { code: "inside-repeat" })
  if (operator === "$length") inside("$length")
  if (operator !== "$match") return
  const cases = recordOf(record.cases) ?? refuse("definition", at(field, "cases"), { code: "object" })
  for (const key of Object.keys(cases)) {
    if (unsafe(short(key, at(field, "cases")))) refuse("definition", at(at(field, "cases"), key), { code: "safe-text" })
    readValue(cases[key], at(at(field, "cases"), key), context, depth + 1)
  }
  if (typeof record.$match !== "string") return inside("$match")
  const slot = slotNamed(context, record.$match, at(field, "$match"))
  const missing = slot.type === "choice" ? slot.options.filter((option) => !Object.hasOwn(cases, option)) : []
  if (missing.length > 0) refuse("definition", at(field, "cases"), { code: "cases", missing })
}

function plainKeys(record: Readonly<Record<string, unknown>>, field: string): readonly string[] {
  const keys = Object.keys(record)
  if (keys.includes("__proto__")) refuse("definition", at(field, "__proto__"), { code: "plain-key" })
  for (const key of keys) if (unsafe(key)) refuse("definition", at(field, key), { code: "safe-text" })
  return keys
}

function readValue(raw: unknown, field: string, context: Context, depth: number): void {
  if (depth > instanceLimits.depth) return refuse("definition", field, { code: "depth", most: instanceLimits.depth })
  if (typeof raw === "number" && !Number.isFinite(raw)) return refuse("definition", field, { code: "finite-number" })
  if (typeof raw === "string" && unsafe(raw)) return refuse("definition", field, { code: "safe-text" })
  if (raw === null || typeof raw !== "object") return
  if (Array.isArray(raw))
    return raw.forEach((each: unknown, index) => readValue(each, at(field, index), context, depth + 1))
  const record = raw as Readonly<Record<string, unknown>>
  const keys = plainKeys(record, field)
  if (keys.some((key) => key.startsWith("$"))) return readExpr(record, field, context, depth)
  for (const key of keys) readValue(record[key], at(field, key), context, depth + 1)
}

function readWhen(raw: unknown, field: string, context: Context): void {
  const record = recordOf(raw) ?? refuse("definition", field, { code: "object" })
  if (Object.hasOwn(record, "present"))
    return void subject(fields(record, field, ["present"]).present, at(field, "present"), context)
  const test = Object.hasOwn(record, "isNot") ? "isNot" : "is"
  const slot = subject(fields(record, field, ["slot", test]).slot, at(field, "slot"), context)
  const compared = short(text(record[test], at(field, test), true), at(field, test))
  if (slot.type === "choice" && !slot.options.includes(compared))
    refuse("definition", at(field, test), oneOf(slot.options))
}

function readRecordOfValues(raw: unknown, field: string, context: Context, depth: number): void {
  const record = recordOf(raw) ?? refuse("definition", field, { code: "object" })
  for (const key of plainKeys(record, field)) readValue(record[key], at(field, key), context, depth + 1)
}

function definitionLoop(
  start: Definition,
  chain: readonly string[],
  field: string,
  context: Context,
): readonly string[] | undefined {
  if (chain.includes(start.definition)) return [...chain, start.definition]
  if (context.done.has(start.definition)) return undefined
  if (chain.length >= instanceLimits.depth)
    return refuse("definition", field, { code: "depth", most: instanceLimits.depth })
  const stack = [start.root as DefinitionNode]
  for (let node = stack.pop(); node !== undefined; node = stack.pop()) {
    if ("$repeat" in node) {
      stack.push(node.node)
      continue
    }
    stack.push(...(node.children ?? []))
    if (!("$part" in node)) continue
    const part = context.parts?.(node.$part)
    const loop =
      typeof part === "object" ? definitionLoop(part, [...chain, start.definition], field, context) : undefined
    if (loop !== undefined) return loop
  }
  context.done.add(start.definition)
  return undefined
}

function readPart(name: string, field: string, context: Context, holds: boolean): void {
  const part = context.parts?.(name)
  if (part === undefined) return refuse("definition", field, { code: "known-part" })
  if (typeof part === "function") return
  if (holds && recordOf(part.root)?.type === "shape") refuse("definition", at(name, "root.type"), oneOf(["frame"]))
  const loop = definitionLoop(part, [context.name], field, context)
  if (loop !== undefined) refuse("definition", field, { code: "no-cycle", loop })
}

function readNode(raw: unknown, field: string, context: Context, depth: number, root = false): void {
  if (depth > instanceLimits.depth) return refuse("definition", field, { code: "depth", most: instanceLimits.depth })
  const record = recordOf(raw) ?? refuse("definition", field, { code: "object" })
  if (Object.hasOwn(record, "$repeat")) {
    if (root) return refuse("definition", at(field, "$repeat"), { code: "one-root" })
    if (!Object.hasOwn(record, "key")) return refuse("definition", at(field, "key"), { code: "repeat-key" })
    fields(record, field, ["$repeat", "key", "node"])
    if (record.key !== ".") refuse("definition", at(field, "key"), oneOf(["."]))
    const list = slotNamed(context, record.$repeat, at(field, "$repeat"))
    if (list.type !== "list") return refuse("definition", at(field, "$repeat"), oneOf(slotsOf(context.slots, "list")))
    if (context.repeated.has(record.$repeat as string)) refuse("definition", at(field, "$repeat"), { code: "distinct" })
    context.repeated.add(record.$repeat as string)
    const node = recordOf(record.node) ?? {}
    if (Object.hasOwn(node, "$repeat")) refuse("definition", at(at(field, "node"), "$repeat"), { code: "one-root" })
    readNode(record.node, at(field, "node"), { ...context, repeat: list }, depth + 1)
    if (Object.hasOwn(node, "type") && list.most > 1 && !fromItem(node.name))
      refuse("definition", at(at(field, "node"), "name"), { code: "key-in-name" })
    return
  }
  const isPart = Object.hasOwn(record, "$part")
  if (isPart) fields(record, field, ["$part"], ["props", "place", "children", "$when"])
  else fields(record, field, ["type", "name"], ["props", "children", "$when", "$holds"])
  const holds = record.children !== undefined
  if (isPart) readPart(text(record.$part, at(field, "$part")), at(field, "$part"), context, holds)
  else if (record.type !== "frame" && (record.type !== "shape" || holds))
    refuse("definition", at(field, "type"), oneOf(holds ? ["frame"] : ["frame", "shape"]))
  if (!isPart) readValue(record.name, at(field, "name"), context, 1)
  if (record.$holds !== undefined && record.$holds !== true) refuse("definition", at(field, "$holds"), oneOf([true]))
  if (record.$when !== undefined) {
    if (root) refuse("definition", at(field, "$when"), { code: "one-root" })
    readWhen(record.$when, at(field, "$when"), context)
  }
  for (const key of ["props", "place"])
    if (record[key] !== undefined) readRecordOfValues(record[key], at(field, key), context, 0)
  if (record.children === undefined) return
  if (!Array.isArray(record.children))
    return refuse("definition", at(field, "children"), { code: "list", least: 0, most: limits.elements })
  const named = new Map<string, string>()
  record.children.forEach((child: unknown, index) => {
    const where = at(at(field, "children"), index)
    readNode(child, where, context, depth + 1)
    const name = (child as { readonly name?: unknown }).name
    if (typeof name !== "string") return
    const same = named.get(name)
    if (same !== undefined) refuse("definition", at(where, "name"), { code: "same-name", same })
    named.set(name, at(where, "name"))
  })
}

function readVariants(raw: unknown, slots: Readonly<Record<string, Slot>>): void {
  const byChoice = recordOf(raw) ?? refuse("definition", "variants", { code: "object" })
  for (const [name, byOption] of Object.entries(byChoice)) {
    const field = at("variants", name)
    const slot = Object.hasOwn(slots, name) ? slots[name] : undefined
    if (slot?.type !== "choice") return refuse("definition", field, oneOf(slotsOf(slots, "choice")))
    const presets = recordOf(byOption) ?? refuse("definition", field, { code: "object" })
    for (const [option, preset] of Object.entries(presets)) {
      if (!slot.options.includes(option)) refuse("definition", at(field, option), oneOf(slot.options))
      const values = recordOf(preset) ?? refuse("definition", at(field, option), { code: "object" })
      for (const [key, value] of Object.entries(values)) {
        const target = Object.hasOwn(slots, key) ? slots[key] : undefined
        if (target === undefined) refuse("definition", at(at(field, option), key), oneOf(Object.keys(slots)))
        fits(target, value, at(at(field, option), key))
      }
    }
  }
}

const accepted = new WeakSet<object>()

export function readDefinition(raw: unknown, parts?: Parts): Definition | InstanceFault {
  return caught(() => {
    const record = fields(raw, "", ["definition", "kind", "v", "props", "root"], ["variants", "block"])
    if (definitionBytes(record) >= definitionLimits.bytes)
      refuse("definition", "", { code: "bytes", most: definitionLimits.bytes - 1 })
    const name = text(record.definition, "definition")
    if (name !== name.trim() || name.length > limits.name)
      refuse("definition", "definition", { code: "name", most: limits.name })
    if (record.kind !== "block" && record.kind !== "part" && record.kind !== "piece")
      refuse("definition", "kind", oneOf(["block", "part", "piece"]))
    const v = whole(record.v, "v", 1)
    const slots = readSlots(record.props, "props")
    if (record.variants !== undefined) readVariants(record.variants, slots)
    const size = storedBytes(name, v, slotValues({ props: slots, variants: record.variants } as Definition, {}))
    if (size >= limits.row) refuse("definition", "props", { code: "stored", most: limits.row - 1, size })
    const context = { name, slots, parts, repeat: undefined, done: new Set<string>(), repeated: new Set<string>() }
    if (record.block !== undefined) readRecordOfValues(record.block, "block", context, 0)
    readNode(record.root, "root", context, 1, true)
    if (record.kind === "block" && recordOf(record.root)?.type === "shape")
      refuse("definition", "root.type", oneOf(["frame"]))
    accepted.add(record)
    return raw as Definition
  })
}

export const readOnce = (raw: Definition, parts?: Parts): Definition | InstanceFault =>
  accepted.has(raw) ? raw : readDefinition(raw, parts)
