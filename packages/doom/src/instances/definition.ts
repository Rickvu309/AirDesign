export type TextSlot = {
  readonly type: "text"
  readonly default: string
  readonly required?: true
  readonly lines?: 1
  readonly words?: number
  readonly description?: string
}
export type IconSlot = { readonly type: "icon"; readonly default: string; readonly description?: string }
export type PictureSlot = { readonly type: "picture"; readonly description?: string }
export type ChoiceSlot = {
  readonly type: "choice"
  readonly options: readonly string[]
  readonly default: string
  readonly description?: string
}
export type FieldSlot = TextSlot | IconSlot | PictureSlot | ChoiceSlot
export type Item = Readonly<Record<string, string>>
export type TextListSlot = {
  readonly type: "list"
  readonly of: TextSlot
  readonly default: readonly string[]
  readonly least?: number
  readonly most: number
  readonly description?: string
}
export type RecordListSlot = {
  readonly type: "list"
  readonly of: Readonly<Record<string, FieldSlot>>
  readonly key: string
  readonly default: readonly Item[]
  readonly least?: number
  readonly most: number
  readonly description?: string
}
export type ListSlot = TextListSlot | RecordListSlot
export type Slot = FieldSlot | ListSlot

export const isRecordList = (slot: ListSlot): slot is RecordListSlot => typeof slot.of.type !== "string"

export type Expr =
  | { readonly $slot: string; readonly else?: Value }
  | { readonly $item: true | string; readonly else?: Value }
  | { readonly $index: 0 | 1 }
  | { readonly $format: string }
  | { readonly $length: Value }
  | { readonly $match: string | Value; readonly cases: Readonly<Record<string, Value>> }

export type Value = string | number | boolean | null | Expr | readonly Value[] | { readonly [key: string]: Value }

export type ItemField = { readonly $item: string }
export type Subject = string | ItemField

export type When =
  | { readonly present: Subject }
  | { readonly slot: Subject; readonly is: string }
  | { readonly slot: Subject; readonly isNot: string }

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

export type DrawPart = (
  props: Readonly<Record<string, unknown>>,
  place: Readonly<Record<string, unknown>>,
) => Layer | InstanceFault
export type Part = Definition | DrawPart
export type Parts = (name: string) => Part | undefined

export type InstanceExpect =
  | { readonly code: "object" | "present" | "text" | "filled" | "one-line" | "finite-number" | "plain-key" }
  | { readonly code: "distinct" | "slot-name" | "inside-repeat" | "repeat-key" | "one-root" | "known-part" }
  | { readonly code: "no-nesting" }
  | { readonly code: "layer"; readonly prop: string }
  | { readonly code: "safe-text" | "token" | "key-in-name" }
  | { readonly code: "same-name"; readonly same: string }
  | { readonly code: "stored"; readonly most: number; readonly size: number }
  | { readonly code: "words" | "depth" | "size" | "bytes" | "name"; readonly most: number }
  | { readonly code: "whole-number"; readonly least: number; readonly most?: number }
  | { readonly code: "list"; readonly least: number; readonly most: number }
  | { readonly code: "one-of"; readonly options: readonly (string | number | boolean)[] }
  | { readonly code: "cases"; readonly missing: readonly string[] }
  | { readonly code: "no-cycle"; readonly loop: readonly string[] }

export type InstanceFault = {
  readonly refused: "definition" | "props"
  readonly field: string
  readonly expect: InstanceExpect
}

export const instanceLimits = { depth: 32, fields: 16, description: 300, value: 16 } as const
