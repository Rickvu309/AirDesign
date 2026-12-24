import { slideWidth } from "@/daydream/lettering"
import type { Size } from "@/daydream/space/ring"

export type Pose = {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly depth: number
  readonly tiltX: number
  readonly tiltY: number
  readonly tiltZ: number
  readonly opacity: number
}

const eyeDistance = 1100

type Eye = { readonly x: number; readonly y: number }
const eyeAhead: Eye = { x: 0, y: 0 }

const eyeTransform = ({ x, y }: Eye): string =>
  x === 0 && y === 0
    ? ""
    : `translate3d(${(-x * 34).toFixed(2)}px,${(-y * 22).toFixed(2)}px,0) rotateX(${(-y * 5).toFixed(3)}deg) rotateY(${(x * 7).toFixed(3)}deg) `

export const layerOf = ({ depth }: Pose): number => Math.round(depth / 20)

export function poseTransform({ x, y, width, depth, tiltX, tiltY, tiltZ }: Pose, stage: Size, eye = eyeAhead): string {
  const near = (eyeDistance - depth) / eyeDistance
  const across = ((x - stage.width / 2) * near).toFixed(2)
  const down = ((y - stage.height / 2) * near).toFixed(2)
  const turn = `rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg) rotateZ(${tiltZ.toFixed(2)}deg)`
  return `perspective(${eyeDistance}px) ${eyeTransform(eye)}translate3d(${across}px,${down}px,${depth.toFixed(1)}px) ${turn} scale(${((width / slideWidth) * near).toFixed(4)})`
}
