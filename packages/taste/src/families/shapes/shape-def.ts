export type Paint = "ink" | "paper" | "tone" | "shade"

export type Param =
  | { readonly kind: "number"; readonly min: number; readonly max: number; readonly default: number }
  | { readonly kind: "choice"; readonly values: readonly string[]; readonly default: string }
  | { readonly kind: "flag"; readonly default: boolean }

export type Stroke = {
  readonly name: string
  readonly d: string
  readonly fill?: Paint
  readonly stroke?: Paint
  readonly width?: number
}

export type Values = Readonly<Record<string, number | string | boolean>>

export type ShapeDef = {
  readonly about: string
  readonly category: string
  readonly box: readonly [number, number]
  readonly params: Readonly<Record<string, Param>>
  readonly draw: (values: Values) => readonly Stroke[]
}
