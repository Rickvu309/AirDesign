import type { Hex, Resolved, ResolvedPaint } from "@airdesign/doom"

export type Feel = "soft" | "guided" | "snappy" | "heavy" | "bouncy" | "whip" | "even" | "cut"

export type Ease = Feel | { readonly spring: number } | readonly [number, number, number, number]

export type Pose = {
  readonly x: number
  readonly y: number
  readonly scale: number
  readonly scaleX: number
  readonly scaleY: number
  readonly rotate: number
  readonly opacity: number
  readonly body: number
  readonly blur: number
  readonly w: number
  readonly h: number
  readonly radius: number
  readonly fill: Hex
  readonly ink: Hex
  readonly stroke: Hex
  readonly reveal: number
  readonly typed: number
  readonly text: string
  readonly lift: number
  readonly mask: number
  readonly count: number
  readonly scroll: number
  readonly weight: number
  readonly mark: number
  readonly markFill: Hex
  readonly turnX: number
  readonly turnY: number
  readonly speed: number
}

export type On = {
  readonly layer: string
  readonly x: number
  readonly y: number
  readonly own?: readonly [number, number]
}
export type Key = { readonly at: number; readonly ease?: Ease; readonly on?: On } & Partial<Pose>
export type Part = "letter" | "word" | "line" | "child"
export type Order = "first" | "last" | "middle" | "edges" | "mixed"
export type Side = "left" | "right" | "top" | "bottom"

export type Track = {
  readonly by?: Part
  readonly part?: { readonly start: number; readonly end: number }
  readonly each?: number
  readonly delays?: readonly number[]
  readonly order?: Order
  readonly pivot?: readonly [number, number]
  readonly side?: Side
  readonly pin?: readonly [number, number]
  readonly caret?: boolean
  readonly keys: readonly Key[]
}

type Placed = { readonly x: number; readonly y: number; readonly w: number }
export type Seeing = {
  readonly see: readonly string[]
  readonly fill?: number
  readonly follow?: boolean
  readonly within?: string
}
export type CameraKey = { readonly at: number; readonly ease?: Ease; readonly rotate?: number } & (Placed | Seeing)

export type Sight = { readonly x: number; readonly y: number; readonly w: number; readonly rotate: number }

export type Out = { readonly layer: string; readonly from: number; readonly to?: number }
type Play = { readonly from?: number; readonly speed?: number; readonly hold?: boolean }

type Span = { readonly at: number; readonly beats: number; readonly ease: Ease }

export type Carry = Omit<Span, "at"> & {
  readonly pairs: readonly ({ readonly from: string; readonly to: string } & Partial<Span>)[]
}

type Link = {
  readonly how: "fade" | "push" | "wipe" | "grow" | "through" | "back"
  readonly layer?: string
  readonly side?: Side
  readonly beats: number
  readonly ease: Ease
  readonly lasts?: number
}

export type Cue = {
  readonly at: number
  readonly sound: string
  readonly loud: number
  readonly pan?: number
  readonly up?: number
  readonly long?: number
  readonly each?: readonly { readonly at: number; readonly low?: true }[]
  readonly layer?: string
  readonly move?: number
  readonly by?: "camera" | "join" | "shot"
}

export type Area = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export type Opening = { readonly from: Area; readonly at: number; readonly beats: number; readonly ease: Ease }

export type GroundTurn = Omit<Span, "ease"> & {
  readonly ease?: Ease
  readonly colors: readonly Hex[]
  readonly side?: Side
  readonly from?: Area
}

export type MovingGround = {
  readonly kind: "moving"
  readonly look: "plain" | "flow" | "dots"
  readonly colors: readonly Hex[]
  readonly side?: Side
  readonly start?: number
  readonly turns?: readonly GroundTurn[]
  readonly waves?: readonly { readonly at: number; readonly x: number; readonly y: number }[]
}

type Ground = ResolvedPaint | MovingGround | null

export type FlatShot = {
  readonly id: string
  readonly beats: number
  readonly size: { readonly w: number; readonly h: number }
  readonly ground: Ground
  readonly leaving?: {
    readonly ground: Ground
    readonly left: number
    readonly from: number
    readonly to: number
    readonly view: Sight
  }
  readonly layers: readonly Resolved[]
  readonly motion: Readonly<Record<string, readonly Track[]>>
  readonly depth?: Readonly<Record<string, number>>
  readonly band?: Area
  readonly bands?: Readonly<Record<string, Opening>>
  readonly plays?: Readonly<Record<string, Play>>
  readonly sounds?: readonly Cue[]
  readonly bed?: number
  readonly camera: readonly CameraKey[]
  readonly out?: readonly Out[]
  readonly same?: Carry
  readonly join?: Link
  readonly before?: FlatShot
  readonly next?: FlatShot
  readonly skipped?: boolean
}
