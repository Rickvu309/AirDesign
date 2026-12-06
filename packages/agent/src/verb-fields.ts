import * as doom from "@airdesign/doom"
import { blockOf } from "@airdesign/taste"

export const verbs = [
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
] as const
export type Verb = (typeof verbs)[number]

const looks = doom.lookNames
const lookSet: ReadonlySet<string> = new Set(looks)

export const verbFields: Readonly<Record<Verb, readonly string[]>> = {
  insert: ["parent", "kind", "block", "after", "group", ...looks],
  update: ["target", "props", ...looks],
  replace: ["target", "kind", ...looks],
  copy: ["target", "targets", "from", "parent", "box"],
  move: ["target", "targets", "parent", "after", "before", "group", "box"],
  remove: ["target", "targets"],
  group: ["target", "targets", ...looks],
  ungroup: ["target"],
  balance: ["targets"],
  variables: ["style", "variant", "colors", "fonts", "name", "nameFollows", "language", "size"],
  get: ["target", "find", "cursor"],
  icons: ["query", "pack"],
  screenshot: ["target"],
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

export function notBlock(view: doom.Doom, node: doom.Node): string {
  for (let at = doom.parentOf(node)?.id; at !== undefined; at = doom.parentOf(view.nodes.get(at))?.id) {
    const origin = doom.propOf(view.nodes.get(at), "origin")
    if (origin !== undefined)
      return `${node.id} is a layer inside the ${origin.block} block ${at}: send props to ${at}, or set this layer's look without props.`
  }
  return `${node.id} is not a block: set its look without props, or send props to a block's id.`
}

export function blockPropOutside(view: doom.Doom, fields: Readonly<Record<string, unknown>>): string | undefined {
  const node = typeof fields.target === "string" ? view.nodes.get(fields.target as doom.NodeId) : undefined
  const origin = doom.propOf(node, "origin")
  if (node === undefined || origin === undefined || Object.hasOwn(fields, "props")) return undefined
  const own = new Set<string>(verbFields.update)
  const field = Object.keys(fields).find((key) => !own.has(key) && key in (blockOf(origin.block)?.props ?? {}))
  return field === undefined
    ? undefined
    : `${node.id} is a ${origin.block} block: set ${field} inside props, as update({ target: "${node.id}", props: { ${field} } }).`
}
