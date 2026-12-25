import { bytesOf, limits } from "./limits.js"
import { embeddedPngLimits } from "./embedded-png.js"
import { type NodeId, readNodeId, readRev } from "./ids.js"
import { type NodeType, type PropName, type WriteKey, accepts, nodeTypes, props } from "./props.js"
import { Reject, boolean, detailOf, list, object, reject, rejected, words, literal } from "./read-kit.js"
import { type Refusal, isRefusal, refuse } from "./refusal.js"
import type { Author, Edit, Doom, RunUndo, Write } from "./doom.js"
import { readThemeKey, readThemeValue } from "./theme.js"
import { readDefinitionEntry, readDefinitionWriteKey } from "./deck-definitions.js"
import { readDeckValue, readValueWriteKey } from "./deck-values.js"
import { readFilmEntry, readFilmWriteKey } from "./film.js"
import { readHandMark, readHandWriteKey } from "./hand-marks.js"
import { type ByKind, type Cell, cellOf, unclassified } from "./cell-kinds.js"

type Lookup = { readonly type: (node: NodeId) => NodeType | undefined }

const writeKeys = new Set(["node", "prop", "value", "base", "blockUndo", "rebuildDrop"])
const requiredSet: ReadonlySet<PropName> = new Set(["type", "theme", "size"])
const nodeTypeSet: ReadonlySet<string> = new Set(nodeTypes)
const acceptsSet = new Map<NodeType, ReadonlySet<PropName>>(
  (Object.entries(accepts) as [NodeType, readonly PropName[]][]).map(([kind, list]) => [kind, new Set(list)]),
)
const smallValueProps: ReadonlySet<WriteKey> = new Set([
  "box",
  "sizing",
  "opacity",
  "radius",
  "hidden",
  "locked",
  "clip",
  "mask",
  "absolute",
  "parent",
  "name",
  "cell",
])

function underBytes(value: unknown, room: number): number {
  if (typeof value === "string") return room - 6 * value.length - 2
  if (typeof value !== "object" || value === null) return room - 24
  if (Array.isArray(value)) {
    let left = room - 2
    for (const each of value) {
      if (left < 0) return left
      left = underBytes(each, left - 1)
    }
    return left
  }
  let left = room - 2
  for (const key in value) {
    if (left < 0) return left
    left = underBytes((value as Record<string, unknown>)[key], left - 6 * key.length - 4)
  }
  return left
}

const plain = (raw: unknown): Record<string, unknown> | undefined =>
  typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : undefined

export function readWriteKey(raw: unknown): WriteKey | undefined {
  if (typeof raw !== "string") return undefined
  return Object.hasOwn(props, raw)
    ? (raw as PropName)
    : (readThemeKey(raw) ??
        readDefinitionWriteKey(raw) ??
        readValueWriteKey(raw) ??
        readFilmWriteKey(raw) ??
        readHandWriteKey(raw))
}

const holders: ByKind<PropName, "field" | "whole"> = {
  type: "type",
  parent: "parent",
  link: "origin",
  binding: "bound",
  mark: "hand",
  value: "values",
  definition: "definitions",
  film: "film",
  theme: "theme",
}

export const holderOf = (cell: Cell): PropName =>
  cell.kind === "field" || cell.kind === "whole" ? cell.prop : holders[cell.kind]

function cellReader(cell: Cell): ((raw: unknown) => unknown) | undefined {
  switch (cell.kind) {
    case "definition":
      return (raw) => readDefinitionEntry(cell.entry, raw)
    case "value":
      return (raw) => readDeckValue(cell.name, raw)
    case "film":
      return (raw) => readFilmEntry(cell.entry, raw)
    case "mark":
      return readHandMark
    case "theme":
      return readThemeValue(cell.key)
    case "field":
    case "whole":
    case "type":
    case "parent":
    case "link":
    case "binding":
      return undefined
    default:
      return unclassified(cell)
  }
}

function readValue(key: WriteKey, cell: Cell, raw: unknown): unknown | Refusal {
  const reader = cellReader(cell)
  if (reader === undefined) return props[key as PropName].read(raw)
  try {
    return reader(raw)
  } catch (thrown) {
    if (!(thrown instanceof Reject)) throw thrown
    return cell.kind === "film" ? detailOf(thrown) : { refused: thrown.kind }
  }
}

const shortField = (field: string | undefined) => (field === undefined ? {} : { field: field.slice(0, limits.name) })

const readDroppedEdits = list((raw) => readNodeId(raw) ?? reject(), limits.elements)

export function readWriteIn(raw: unknown, lookup: Lookup): Write | Refusal {
  const found = plain(raw)
  if (found === undefined) return refuse("shape")
  for (const key of Object.keys(found)) if (!writeKeys.has(key)) return refuse("shape")
  const node = readNodeId(found.node)
  if (node === undefined) return refuse("shape")
  const key = readWriteKey(found.prop)
  if (
    key === undefined ||
    key === "definitions" ||
    key === "values" ||
    key === "film" ||
    key === "hand" ||
    !Object.hasOwn(found, "value")
  )
    return refuse("shape", node)
  const base = Object.hasOwn(found, "base") ? readRev(found.base) : undefined
  if (Object.hasOwn(found, "base") && base === undefined) return refuse("shape", node, key)
  const blockUndo = found.blockUndo
  if (Object.hasOwn(found, "blockUndo")) {
    const valid = blockUndo === "discard" ? found.value === null : blockUndo === "restore" && found.value !== null
    if (key !== "parent" || !valid) return refuse("shape", node, key)
  }
  let rebuildDrop: readonly NodeId[] | undefined
  if (Object.hasOwn(found, "rebuildDrop")) {
    if (key !== "parent" || found.value !== null || blockUndo !== undefined) return refuse("shape", node, key)
    try {
      rebuildDrop = readDroppedEdits(found.rebuildDrop)
    } catch (thrown) {
      return refuse(rejected(thrown), node, key)
    }
  }
  const made: Omit<Write, "value"> = {
    ...(rebuildDrop === undefined ? {} : { rebuildDrop }),
    node,
    prop: key,
    ...(base === undefined ? {} : { base }),
    ...(blockUndo === "discard" || blockUndo === "restore" ? { blockUndo } : {}),
  }
  const type = lookup.type(node)

  if (key === "type") {
    const value = found.value
    if (typeof value !== "string" || !nodeTypeSet.has(value)) return refuse("shape", node, key)
    return type === undefined || type === value ? { ...made, value: value as NodeType } : refuse("shape", node, key)
  }
  if (type === undefined) return refuse("missing", node, key)
  const cell = cellOf(key)
  const baseProp = holderOf(cell)
  if (!acceptsSet.get(type)?.has(baseProp)) return refuse("shape", node, key)

  if (found.value === null && key !== "parent") {
    return requiredSet.has(baseProp) ? refuse("shape", node, key) : { ...made, value: null }
  }
  const value = readValue(key, cell, found.value)
  if (isRefusal(value)) return { ...value, ...shortField(value.field), node, prop: key }
  const room = key === "fills" ? limits.row + embeddedPngLimits.chars : limits.row
  const surelySmall =
    value === null ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    (typeof value === "string" && value.length < 10_000) ||
    smallValueProps.has(key) ||
    underBytes(value, room) > 0
  if (!surelySmall && bytesOf(JSON.stringify(value)) >= room) return refuse("limit", node, key)
  return { ...made, value }
}

export function readWrite(
  raw: unknown,
  doom: Doom,
  created: ReadonlyMap<NodeId, NodeType> = new Map(),
): Write | Refusal {
  return readWriteIn(raw, { type: (node) => created.get(node) ?? doom.nodes.get(node)?.type })
}

const readAuthor = object(
  { kind: literal(["person", "agent"]), id: words(limits.clientName, 1) },
  { run: words(limits.clientName, 1), name: words(limits.clientName, 1) },
)

const readRunUndo = object({ run: words(limits.clientName, 1), undone: boolean })

const editKeys = new Set(["once", "author", "writes", "readBase", "phase", "runUndo"])

export function readEdit(raw: unknown, doom: Doom): Edit | Refusal {
  const found = plain(raw)
  if (found === undefined || Object.keys(found).some((key) => !editKeys.has(key))) return refuse("shape")
  let author: Author
  let once: string
  let runUndo: RunUndo | undefined
  try {
    author = readAuthor(found.author)
    once = words(128, 1)(found.once)
    runUndo = found.runUndo === undefined ? undefined : readRunUndo(found.runUndo)
  } catch (thrown) {
    return refuse(rejected(thrown))
  }
  const readBase = readRev(found.readBase)
  if (Object.hasOwn(found, "readBase") && readBase === undefined) return refuse("shape")
  const phase = found.phase
  if (phase !== undefined && phase !== "start" && phase !== "stop") return refuse("shape")
  if (!Array.isArray(found.writes) || (author.kind === "person" && (author.run ?? author.name) !== undefined))
    return refuse("shape")
  const created = new Map<NodeId, NodeType>()
  const writes: Write[] = []
  for (const each of found.writes) {
    const write = readWrite(each, doom, created)
    if (isRefusal(write)) return write
    if (write.prop === "type" && doom.nodes.get(write.node) === undefined)
      created.set(write.node, write.value as NodeType)
    writes.push(write)
  }
  if (
    runUndo !== undefined &&
    author.kind !== "person" &&
    !(author.kind === "agent" && author.run === runUndo.run && doom.runs.get(runUndo.run)?.agent === author.id)
  )
    return refuse("shape")
  return {
    once,
    author,
    writes,
    ...(readBase === undefined ? {} : { readBase }),
    ...(phase === undefined ? {} : { phase }),
    ...(runUndo === undefined ? {} : { runUndo }),
  }
}
