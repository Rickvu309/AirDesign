import { kinds, perKind, tableKinds, type TableKind } from "./kinds.js"

export const layerKinds = ["text", "shape", "line", "path", "frame", "picture", ...tableKinds] as const
export type LayerKind = (typeof layerKinds)[number]
export const nodeKinds = ["slide", ...layerKinds] as const
export type NodeKind = (typeof nodeKinds)[number]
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
  "dropShadow",
  "backgroundBlur",
  "sizing",
  "cell",
  "rotation",
  "flip",
  "mask",
] as const
const painted = ["fill", "stroke", "strokeWidth", "strokeSides", "radius", "dash"] as const
const words = [
  "text",
  "insert",
  "ranges",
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
  "italic",
  "underline",
  "strike",
  "alignV",
  "resize",
  "spaceBefore",
  "spaceAfter",
  "padding",
  "link",
] as const

const labelWords = [
  "text",
  "ranges",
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
  "italic",
  "underline",
  "strike",
] as const

type TableField = (typeof common)[number] | (typeof kinds)[TableKind]["fields"][number]
const tableFields = perKind<readonly TableField[]>((kind) => [...common, ...kinds[kind].fields])

const listed = {
  slide: ["fill", "name", "hidden", "notes", "skipped", "transition"] as const,
  text: [...common, ...painted, ...words, "shape", "adjust"] as const,
  shape: [...common, ...painted, ...words, "shape", "adjust"] as const,
  path: [...common, ...painted, ...words, "d", "fillStroke"] as const,
  line: [
    ...common,
    "stroke",
    "strokeWidth",
    "radius",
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
  ] as const,
  frame: [...common, ...painted, "layout", "columns", "rows", "wrap", "gap", "padding", "align", "clip"] as const,
  picture: [...common, ...painted, "shape", "adjust", "fit", "crop", "recolor"] as const,
  ...tableFields,
}

export type LookField = (typeof listed)[NodeKind][number]
const kindFields: Readonly<Record<NodeKind, readonly LookField[]>> = listed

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
