import type { PropName, WriteKey } from "./props.js"
import type { ThemeKey } from "./theme.js"

export type HandRule = "kept" | "kept-at-root" | "detaches"

export const cellKinds = {
  type: "type",
  parent: "parent",
  name: "kept-at-root",
  hidden: "kept",
  locked: "kept-at-root",
  box: "kept-at-root",
  sizing: "kept-at-root",
  cell: "kept-at-root",
  plot: "kept-at-root",
  graph: "kept-at-root",
  absolute: "kept-at-root",
  opacity: "kept",
  fills: "kept",
  strokes: "kept",
  stroke: "detaches",
  radius: "detaches",
  effects: "detaches",
  geometry: "detaches",
  text: "kept",
  layout: "detaches",
  clip: "detaches",
  mask: "detaches",
  link: "detaches",
  role: "detaches",
  notes: "detaches",
  transition: "detaches",
  skipped: "detaches",
  motion: "kept",
  timing: "detaches",
  theme: "whole",
  size: "detaches",
  product: "detaches",
  nameFollows: "detaches",
  language: "detaches",
  origin: "link",
  bound: "binding",
  hand: "whole",
  definitions: "whole",
  values: "whole",
  film: "whole",
} as const satisfies { readonly [P in PropName]: HandRule | "type" | "parent" | "link" | "binding" | "whole" }

type Kinds = typeof cellKinds
type PropsOf<K> = { [P in PropName]: Kinds[P] extends K ? P : never }[PropName]
export type FieldProp = PropsOf<HandRule>
export type KeptProp = PropsOf<"kept">
export type WholeProp = PropsOf<"whole">

type FamilyOf<K> = K extends `${infer F}.${string}` ? F : never
type Family = FamilyOf<Exclude<WriteKey, PropName>>

export type Cell =
  | { readonly kind: "field"; readonly prop: FieldProp }
  | { readonly kind: "type" }
  | { readonly kind: "parent" }
  | { readonly kind: "link" }
  | { readonly kind: "binding" }
  | { readonly kind: "mark"; readonly field: string }
  | { readonly kind: "value"; readonly name: string }
  | { readonly kind: "definition"; readonly entry: string }
  | { readonly kind: "film"; readonly entry: string }
  | { readonly kind: "theme"; readonly key: ThemeKey }
  | { readonly kind: "whole"; readonly prop: WholeProp }

export type Kind = Cell["kind"]
export type ByKind<T, Except extends Kind = never> = { readonly [K in Exclude<Kind, Except>]: T }

const families = {
  hand: (field) => ({ kind: "mark", field }),
  values: (name) => ({ kind: "value", name }),
  definitions: (entry) => ({ kind: "definition", entry }),
  film: (entry) => ({ kind: "film", entry }),
  theme: (_, key) => ({ kind: "theme", key: key as ThemeKey }),
} as const satisfies { readonly [F in Family]: (rest: string, key: string) => Cell }

function propCell(prop: PropName): Cell {
  const kind = cellKinds[prop]
  if (kind === "kept" || kind === "kept-at-root" || kind === "detaches")
    return { kind: "field", prop: prop as FieldProp }
  return kind === "whole" ? { kind, prop: prop as WholeProp } : { kind }
}

const propCells = new Map((Object.keys(cellKinds) as PropName[]).map((prop) => [prop, propCell(prop)]))

export function cellOf(key: WriteKey): Cell
export function cellOf(key: string): Cell | undefined
export function cellOf(key: string): Cell | undefined {
  const held = propCells.get(key as PropName)
  if (held !== undefined) return held
  const dot = key.indexOf(".")
  const family = key.slice(0, dot)
  return dot > 0 && Object.hasOwn(families, family) ? families[family as Family](key.slice(dot + 1), key) : undefined
}

export const fieldProps: readonly FieldProp[] = [...propCells.values()].flatMap((cell) =>
  cell.kind === "field" ? [cell.prop] : [],
)

export const keptByHand = (prop: FieldProp, root: boolean): boolean =>
  cellKinds[prop] === "kept" || (root && cellKinds[prop] === "kept-at-root")

export function unclassified(cell: never): never {
  throw new Error(`unclassified cell ${JSON.stringify(cell)}`)
}
