import { Matrix4, type Color } from "three"
import { rand, type Spring } from "../curves"
import { furColors } from "./colors-art"
import { tone, type Cam, type House } from "./set"

export type Guest = {
  readonly id: number
  readonly row: number
  readonly size: number
  readonly x: number
  readonly y: number
  readonly z: number
  readonly stretch: number
  readonly kind: number
  readonly eyes: number
  readonly at: number
  readonly fluff: number
  readonly fur: Color
  readonly nod: Spring
  readonly placed: Matrix4
  blink: number
  lid: number
}

const eyeCounts = [2, 2, 2, 2, 1, 3, 2, 2]

type Row = { readonly count: number; readonly z: number; readonly size: number; readonly y: number }

const rowsOf = ({ tall, half }: House): readonly Row[] =>
  tall
    ? [
        { count: 5, z: 3, size: 0.5, y: 0.02 },
        { count: 4, z: 5, size: 0.5, y: -0.2 },
      ]
    : [
        { count: Math.round(half * 1.75), z: 2.5, size: 0.54, y: 0.04 },
        { count: Math.round(half * 1.2), z: 4.3, size: 0.5, y: -0.14 },
      ]

export function seatFolk(house: House, cam: Cam): readonly Guest[] {
  const { tall, view } = house
  const lens = Math.tan(((cam.fov / 2) * Math.PI) / 180)
  return rowsOf(house).flatMap(({ count, z, size, y }, row) => {
    const reach = (cam.z - z) * lens * (tall ? 0.43 * 1.35 : (view.w / view.h) * 1.06)
    return Array.from({ length: count }, (_, seat): Guest => {
      const id = row * 31 + seat + 1
      return {
        id,
        row,
        size: size * (0.8 + rand(id) * 0.42),
        x: (((seat + 0.5) / count) * 2 - 1) * reach + (rand(id + 40) - 0.5) * 0.22,
        y: y + (rand(id + 60) - 0.5) * 0.16,
        z: z + (rand(id + 50) - 0.5) * 0.4,
        stretch: 0.92 + rand(id + 70) * 0.4,
        kind: Math.floor(rand(id + 80) * 7),
        eyes: eyeCounts[Math.floor(rand(id + 90) * eyeCounts.length)]!,
        at: rand(id + 100),
        fluff: 0.7 + rand(id + 130) * 0.7,
        fur: tone(furColors[Math.floor(rand(id + 120) * furColors.length)]!, 0.8),
        nod: { at: 0, to: 0, speed: 0 },
        placed: new Matrix4(),
        blink: 1 + rand(id + 110) * 5,
        lid: 0,
      }
    })
  })
}
