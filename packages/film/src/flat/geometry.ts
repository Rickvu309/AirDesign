import { applyMatrix, artMatrix, identityMatrix, multiplyMatrix, type Resolved } from "@airdesign/doom"
import type { Region } from "./brush.js"
import type { Now } from "./motion.js"
import type { Sight } from "./shot.js"

export type Matrix = readonly [number, number, number, number, number, number]
export type Box = Resolved["box"]

export const by = (x: number, y: number): Matrix => [1, 0, 0, 1, x, y]

const turned = (degrees: number, wide: number, tall: number): Matrix => {
  const radians = (degrees * Math.PI) / 180
  const [cos, sin] = [Math.cos(radians), Math.sin(radians)]
  return [cos * wide, sin * wide, -sin * tall, cos * tall, 0, 0]
}

export function shapedBy({ rotate, scale, scaleX, scaleY, pivot }: Now, { w, h }: Pick<Box, "w" | "h">): Matrix {
  if (rotate === 0 && scale === 1 && scaleX === 1 && scaleY === 1) return identityMatrix
  const [across, down] = [pivot[0] * w, pivot[1] * h]
  return multiplyMatrix(
    multiplyMatrix(by(across, down), turned(rotate, scale * scaleX, scale * scaleY)),
    by(-across, -down),
  )
}

const unflipped = (box: Box): Box => ({ ...box, flipH: false, flipV: false })
export const turnOf = (box: Box): Matrix => artMatrix(identityMatrix, unflipped(box))
export const flipOf = (box: Box): Matrix => artMatrix(identityMatrix, { ...box, x: 0, y: 0, rotation: 0 })

export function sightMatrix({ x, y, w, rotate }: Sight, wide: number, tall: number): Matrix {
  const zoom = wide / w
  return multiplyMatrix(multiplyMatrix(by(wide / 2, tall / 2), turned(-rotate, zoom, zoom)), by(-x, -y))
}

export const zoomOf = ([a, b, c, d]: Matrix): number => Math.sqrt(Math.abs(a * d - b * c))

export const cornersIn = (matrix: Matrix, { x, y, w, h }: Region) =>
  [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ].map((corner) => applyMatrix(matrix, corner))

export function around(points: readonly { readonly x: number; readonly y: number }[]): Region {
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)]
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

export const nowhere: Region = { x: 0, y: 0, w: 0, h: 0 }

export function joined(one: Region, other: Region): Region {
  if (one.w <= 0 || one.h <= 0) return other
  if (other.w <= 0 || other.h <= 0) return one
  const [x, y] = [Math.min(one.x, other.x), Math.min(one.y, other.y)]
  return { x, y, w: Math.max(one.x + one.w, other.x + other.w) - x, h: Math.max(one.y + one.h, other.y + other.h) - y }
}

export function overlap(one: Region, other: Region): Region {
  const [x, y] = [Math.max(one.x, other.x), Math.max(one.y, other.y)]
  const w = Math.min(one.x + one.w, other.x + other.w) - x
  const h = Math.min(one.y + one.h, other.y + other.h) - y
  return w <= 0 || h <= 0 ? nowhere : { x, y, w, h }
}

export function shared(one: Region, other: Region): Region {
  const [x, y] = [Math.floor(Math.max(one.x, other.x)), Math.floor(Math.max(one.y, other.y))]
  const right = Math.ceil(Math.min(one.x + one.w, other.x + other.w))
  const bottom = Math.ceil(Math.min(one.y + one.h, other.y + other.h))
  return right <= x || bottom <= y ? nowhere : { x, y, w: right - x, h: bottom - y }
}

export const grown = ({ x, y, w, h }: Region, reach: number): Region => ({
  x: x - reach,
  y: y - reach,
  w: w + 2 * reach,
  h: h + 2 * reach,
})
