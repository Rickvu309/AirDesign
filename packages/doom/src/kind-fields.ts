import type { IntentLook } from "./intent-look-types.js"

export const layerKinds = ["text", "shape", "line", "path", "frame", "picture", "icon"] as const
export type LayerKind = (typeof layerKinds)[number]
export const nodeKinds = ["slide", ...layerKinds] as const
export type NodeKind = (typeof nodeKinds)[number]
export type LookField = keyof IntentLook

const common = [
  "box",
  "name",
  "hidden",
  "locked",
  "opacity",
  "effect",
  "effectOpacity",
  "blur",
  "innerShadow",
  "rotation",
  "flip",
  "mask",
] as const satisfies readonly LookField[]
const painted = ["fill", "stroke", "strokeWidth", "radius", "dash"] as const satisfies readonly LookField[]
const words = [
  "text",
  "insert",
  "textStyle",
  "language",
  "align",
  "color",
  "size",
  "font",
  "weight",
  "lineHeight",
  "wrap",
  "letterSpacing",
  "case",
  "underline",
  "strike",
  "alignV",
  "spaceBefore",
  "spaceAfter",
  "padding",
  "link",
] as const satisfies readonly LookField[]

const labelWords = [
  "text",
  "textStyle",
  "language",
  "align",
  "color",
  "size",
  "font",
  "weight",
  "lineHeight",
  "letterSpacing",
  "case",
  "underline",
  "strike",
] as const satisfies readonly LookField[]

export const kindFields: Readonly<Record<NodeKind, readonly LookField[]>> = {
  slide: ["fill", "name", "hidden", "notes", "skipped", "transition"],
  text: [...common, ...painted, ...words, "shape"],
  shape: [...common, ...painted, ...words, "shape"],
  path: [...common, ...painted, ...words, "d", "fillStroke"],
  line: [
    ...common,
    "stroke",
    "strokeWidth",
    "dash",
    "arrow",
    "startArrow",
    "from",
    "to",
    "route",
    "lane",
    "gap",
    ...labelWords,
    "labelAt",
  ],
  frame: [...common, ...painted, "layout", "gap", "padding", "align", "clip"],
  picture: [...common, ...painted, "shape", "fit", "crop", "recolor"],
  icon: [...common, "icon", "stroke", "strokeWidth"],
}

const heldOnly: ReadonlySet<LookField> = new Set(["insert"])

export type LookVerb = "insert" | "update"

export function lookFieldsOf(verb: LookVerb, kind: NodeKind): readonly LookField[] {
  return verb === "insert" ? kindFields[kind].filter((field) => !heldOnly.has(field)) : kindFields[kind]
}

const looks: ReadonlySet<string> = new Set(Object.values(kindFields).flat())

const fieldSets = (verb: LookVerb) =>
  new Map((Object.keys(kindFields) as NodeKind[]).map((kind) => [kind, new Set<string>(lookFieldsOf(verb, kind))]))
const takenBy = { insert: fieldSets("insert"), update: fieldSets("update") }

export function unfitField(verb: LookVerb, kind: NodeKind, look: object): LookField | undefined {
  const taken = takenBy[verb].get(kind)!
  return (Object.keys(look) as LookField[]).find(
    (field) => looks.has(field) && (look as Record<string, unknown>)[field] !== undefined && !taken.has(field),
  )
}
