import * as doom from "@airdesign/doom"

import { operations } from "./operations/list.js"

const builtIn = [
  "insert",
  "copy",
  "update",
  "replace",
  "move",
  "group",
  "ungroup",
  "balance",
  "variables",
  "get",
] as const
type BuiltIn = (typeof builtIn)[number]
type Registered = keyof typeof operations
export type Verb = BuiltIn | Registered

const registered = Object.values(operations)
export const operationOf = (verb: string) => registered.find((operation) => operation.name === verb)

const scriptOrder: readonly string[] = [
  "insert",
  "copy",
  "update",
  "replace",
  "move",
  "remove",
  "group",
  "ungroup",
  "balance",
  "variables",
  "get",
  "icons",
  "screenshot",
]
const placeOf = (verb: string) => (scriptOrder.includes(verb) ? scriptOrder.indexOf(verb) : scriptOrder.length)

export const verbs: readonly Verb[] = [...builtIn, ...registered.map((operation) => operation.name)].sort(
  (a, b) => placeOf(a) - placeOf(b),
)

const looks = doom.lookNames
const lookSet: ReadonlySet<string> = new Set(looks)

const builtInFields: Readonly<Record<BuiltIn, readonly string[]>> = {
  insert: ["parent", "kind", "block", "after", "group", ...looks],
  update: ["target", "props", ...looks],
  replace: ["target", "kind", ...looks],
  copy: ["target", "targets", "from", "parent", "box"],
  move: ["target", "targets", "parent", "after", "before", "group", "box"],
  group: ["target", "targets", ...looks],
  ungroup: ["target"],
  balance: ["targets"],
  variables: ["style", "variant", "colors", "fonts", "name", "nameFollows", "language", "size"],
  get: ["target", "find", "cursor"],
}

export const verbFields: Readonly<Record<Verb, readonly string[]>> = {
  ...builtInFields,
  ...(Object.fromEntries(registered.map((operation) => [operation.name, operation.fields])) as Record<
    Registered,
    readonly string[]
  >),
}

export const kindWords = (node: doom.Node) => (node.type === "slide" ? "slide" : doom.layerKind(node))
const isKind = (kind: unknown): kind is doom.NodeKind => doom.nodeKinds.includes(kind as doom.NodeKind)
const framed = new Set(doom.lookFieldsOf("update", "frame"))
const wordsInside: ReadonlySet<string> = new Set(
  doom.lookFieldsOf("update", "text").filter((field) => !framed.has(field)),
)

function kindFieldsOf(verb: Verb, kind: doom.NodeKind): readonly string[] {
  const place =
    verb === "insert"
      ? kind === "slide"
        ? ["kind", "after", "group"]
        : ["parent", "kind"]
      : verbFields[verb].filter((field) => !lookSet.has(field))
  return [...place, ...doom.lookFieldsOf(verb === "insert" || verb === "replace" ? "insert" : "update", kind)]
}

export function unknownNote(
  nodes: ReadonlyMap<doom.NodeId, doom.Node>,
  verb: Verb,
  fields: Readonly<Record<string, unknown>>,
  asked: unknown,
) {
  const field = fields.field
  if (fields.fault !== "unknown" || typeof field !== "string") return undefined
  const node = typeof fields.node === "string" ? nodes.get(fields.node as doom.NodeId) : undefined
  const kind = isKind(fields.kind) ? fields.kind : isKind(asked) ? asked : undefined
  if (node !== undefined) {
    const named = kind ?? kindWords(node)
    const inside =
      named === "frame" && wordsInside.has(field)
        ? " Set it on the text layers inside: get({ target }).children lists them."
        : ""
    return `${node.id} is a ${named}, which takes no ${field}.${inside}`
  }
  if (kind !== undefined) return `A ${kind} takes no ${field}. Its fields: ${kindFieldsOf(verb, kind).join(", ")}.`
  return `${verb} takes no ${field}. Its fields: ${verbFields[verb].join(", ")}.`
}
