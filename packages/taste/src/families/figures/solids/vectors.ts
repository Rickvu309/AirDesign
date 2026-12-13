import { BlockPropertyError, counts } from "../../../tree/index.js"

export const solidFacts = counts({ reach: 5000, triple: 3, halfTurn: 180, half: 0.5 })
export type Point = readonly [number, number, number]
export type Vertex = { readonly p: Point; readonly n: Point }
export type Emit = (a: Vertex, b: Vertex, c: Vertex) => void

export const radiansPer = Math.PI / solidFacts.halfTurn

export function refuse(note: string): never {
  throw new BlockPropertyError("parts", `figure: ${note}`)
}

export const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const scale = (a: Point, by: number): Point => [a[0] * by, a[1] * by, a[2] * by]
export const dot3 = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export const length = (a: Point) => Math.hypot(a[0], a[1], a[2])
export function unit(a: Point): Point {
  const size = length(a)
  return size > 0 ? scale(a, 1 / size) : [0, 0, 1]
}
