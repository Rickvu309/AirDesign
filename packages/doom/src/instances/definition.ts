export type TextSlot = {
  readonly type: "text"
  readonly default: string
  readonly required?: true
  readonly lines?: 1
  readonly words?: number
  readonly pattern?: string
}
export type IconSlot = { readonly type: "icon"; readonly default: string }
export type PictureSlot = { readonly type: "picture" }
export type ChoiceSlot = { readonly type: "choice"; readonly options: readonly string[]; readonly default: string }
export type ListSlot = {
  readonly type: "list"
  readonly of: TextSlot
  readonly default: readonly string[]
  readonly least?: number
  readonly most: number
}
export type Slot = TextSlot | IconSlot | PictureSlot | ChoiceSlot | ListSlot

export type Expr =
  | { readonly $slot: string; readonly else?: Value }
  | { readonly $item: true; readonly else?: Value }
  | { readonly $index: 0 | 1 }
  | { readonly $format: string }
  | { readonly $length: Value }
  | { readonly $match: string | Value; readonly cases: Readonly<Record<string, Value>> }

export type Value = string | number | boolean | null | Expr | readonly Value[] | { readonly [key: string]: Value }

export type When = { readonly present: string } | { readonly slot: string; readonly is: string }

export type LayerNode = {
  readonly type: "frame" | "shape"
  readonly name: Value
  readonly props?: Readonly<Record<string, Value>>
  readonly children?: readonly DefinitionNode[]
  readonly $when?: When
  readonly $holds?: true
}

export type PartNode = {
  readonly $part: string
  readonly props?: Readonly<Record<string, Value>>
  readonly place?: Readonly<Record<string, Value>>
  readonly children?: readonly DefinitionNode[]
  readonly $when?: When
}

export type RepeatNode = { readonly $repeat: string; readonly key: "."; readonly node: LayerNode | PartNode }

export type DefinitionNode = LayerNode | PartNode | RepeatNode

export type Variants = Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, unknown>>>>>>

export type Definition = {
  readonly definition: string
  readonly kind: "block" | "part" | "piece"
  readonly v: number
  readonly props: Readonly<Record<string, Slot>>
  readonly variants?: Variants
  readonly block?: Readonly<Record<string, unknown>>
  readonly root: LayerNode | PartNode
}

export type Layer = {
  readonly type: "frame" | "shape"
  readonly name: string
  readonly key?: string
  readonly props?: Readonly<Record<string, unknown>>
  readonly children?: readonly Layer[]
}

export type DrawPart = (props: Readonly<Record<string, unknown>>, place: Readonly<Record<string, unknown>>) => Layer
export type Part = Definition | DrawPart
export type Parts = (name: string) => Part | undefined

export type InstanceExpect =
  | { readonly code: "object" | "present" | "text" | "filled" | "one-line" | "finite-number" }
  | { readonly code: "distinct" | "slot-name" | "inside-repeat" | "repeat-key" | "one-root" | "known-part" }
  | { readonly code: "words" | "depth" | "size" | "name" | "pattern-source"; readonly most: number }
  | { readonly code: "whole-number"; readonly least: number; readonly most?: number }
  | { readonly code: "list"; readonly least: number; readonly most: number }
  | { readonly code: "pattern"; readonly pattern: string }
  | { readonly code: "one-of"; readonly options: readonly (string | number | boolean)[] }
  | { readonly code: "cases"; readonly missing: readonly string[] }
  | { readonly code: "no-cycle"; readonly loop: readonly string[] }

export type InstanceFault = {
  readonly refused: "definition" | "props"
  readonly field: string
  readonly expect: InstanceExpect
}

export const instanceLimits = { depth: 32, patternLength: 200 } as const
