import { type NodeId, readNodeId } from "./ids.js"
import { type TableGeometry, kinds, tableKinds } from "./kinds.js"
import { type Px, px } from "./paint.js"
import {
  type Reader,
  boolean,
  finite,
  list,
  literal,
  matching,
  object,
  oneOf,
  pair,
  reject,
  variant,
} from "./read-kit.js"

export type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
export type End =
  | { readonly x: Px; readonly y: Px }
  | { readonly node: NodeId; readonly site: "t" | "r" | "b" | "l" | "c"; readonly along?: number }
export const cardinalities = ["zero-or-one", "exactly-one", "zero-or-many", "one-or-many"] as const
export const lineArrowheads = ["none", "arrow", "triangle", "circle", ...cardinalities] as const
export type Arrow = (typeof lineArrowheads)[number]
export const pathLimit = 4_000
export const readPathData: Reader<string> = matching(/^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\- ]+$/, pathLimit, {
  code: "path-length",
  max: pathLimit,
})

export const adjustReach = 1_000_000
export const adjustMost = 12

export type Channel = { readonly axis: "x" | "y"; readonly at: Px }
const readChannel: Reader<Channel> = object({ axis: literal(["x", "y"]), at: px() })

export type Geometry =
  | { readonly kind: "rect" }
  | { readonly kind: "ellipse" }
  | { readonly kind: "preset"; readonly name: string; readonly adjust?: readonly number[] }
  | {
      readonly kind: "path"
      readonly d: string
      readonly fillStroke?: boolean
      readonly fillRule?: "evenodd"
      readonly more?: readonly string[]
    }
  | TableGeometry
  | {
      readonly kind: "line"
      readonly start: End
      readonly end: End
      readonly route: "straight" | "elbow" | "curve"
      readonly arrows: readonly [Arrow, Arrow]
      readonly channels?: readonly Channel[]
      readonly labelAt?: number
      readonly gap?: Px
    }

const readEnd: Reader<End> = oneOf<End>(
  object({ x: px(), y: px() }),
  object(
    { node: (raw) => readNodeId(raw) ?? reject(), site: literal(["t", "r", "b", "l", "c"]) },
    { along: finite(0, 1) },
  ),
)

const readArrow = literal<Arrow>(lineArrowheads)

const tableReaders = Object.fromEntries(tableKinds.map((kind) => [kind, kinds[kind].geometry])) as {
  readonly [K in keyof typeof kinds]: (typeof kinds)[K]["geometry"]
}

export const readGeometry: Reader<Geometry> = variant("kind", {
  rect: object({}),
  ellipse: object({}),
  preset: object(
    { name: matching(/^[A-Za-z0-9]+$/, 40) },
    { adjust: list(finite(-adjustReach, adjustReach), adjustMost) },
  ),
  path: object(
    { d: readPathData },
    { fillStroke: boolean, fillRule: literal(["evenodd"]), more: list(readPathData, 16, 1) },
  ),
  ...tableReaders,
  line: object(
    {
      start: readEnd,
      end: readEnd,
      route: literal(["straight", "elbow", "curve"]),
      arrows: pair(readArrow),
    },
    { channels: list(readChannel, 8, 1), labelAt: finite(0, 1), gap: px(0, 1_000) },
  ),
})
