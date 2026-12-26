import { MathUtils, Vector3 } from "three"
import { type Eye, viewDegrees } from "../pose/eye.js"
import { type Key, viewAt } from "../pose/track.js"
import type { Beats } from "./plan.js"
import type { Body, Field } from "./strands.js"

type View = {
  readonly far: number
  readonly x: number
  readonly y: number
  readonly roll: number
  readonly left: number
  readonly up: number
  readonly sharp: number
}

const mm = 70
const stop = 2.8
const metres = 0.01
const lensWidth = 0.0065
const filled = { across: 0.79, down: 0.825 }
const last = 65
const furthest = { far: 84, behind: 16, over: 1.15 }

const view = ([far, x, y, roll, left, up, sharp]: readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
]): View => ({ far, x, y, roll, left, up, sharp })

function keysOf(
  { first, through, pull, early, late }: Beats,
  near: readonly [number, number] | null,
  room: number,
): Key<View>[] {
  const [left, up] = near ?? [0.4, 0.6]
  const [close, closer] = near === null ? [62, 60] : [47, 45]
  const keys: readonly (readonly [number, Parameters<typeof view>[0]])[] = [
    [0, [27, -13, -3, 0.24, -9, -1, 10]],
    [first - early, [31, -3.5, 0, 0.12, -1.5, 0.5, 5]],
    [first, [35, 0, 0.5, 0.1, 0, 0.5, 4]],
    [through - 2.6 * early, [34, 1, 1, 0.06, 0, 0.4, -4]],
    [through - 1.2 * early, [33, 2, 1, 0.03, 0, 0.4, -15]],
    [through - 0.1 * early, [35, 1, 1.4, 0, 0, 0.4, 0]],
    [through + 1.5 * late, [84, -4, 5, -0.03, 0, 0.4, 3]],
    [pull - 0.9 * late, [close, left + 2.9, up + 1.3, 0.02, left, up, 3]],
    [pull + 0.05 * late, [closer, left + 3.1, up + 0.8, 0.02, left + 0.1, up + 0.4, 3]],
    [pull + 0.75 * late, [71, 2.4, 2.6, 0, 0.2, 0.5, 3]],
    [pull + 4 * late, [65, 3.4, 2.2, 0, 0.2, 0.5, 3]],
  ]
  return keys.map(([at, values]) => {
    const seen = view(values)
    return { at, view: at > through ? { ...seen, far: seen.far * room } : seen }
  })
}

export function fieldOf({ half, tall }: Body, ratio: number): Field & { readonly room: number } {
  const down = 2 * Math.tan(MathUtils.degToRad(viewDegrees(mm, ratio)) / 2)
  const across = down * ratio
  const least = Math.min(1, Math.max(0.8, ratio))
  const room = Math.max(least, (2 * half) / (filled.across * across * last), tall / (filled.down * down * last))
  const seen = ((furthest.far * room + furthest.behind) / 2) * furthest.over
  return { room, top: seen * down, reach: seen * across + tall / 4 }
}

export function cameraOf(
  beats: Beats,
  { room }: { readonly room: number },
  near: readonly [number, number] | null,
  ratio: number,
  unit: number,
) {
  const keys = keysOf(beats, near, room)
  return (beat: number): Eye => {
    const { far, x, y, roll, left, up, sharp } = viewAt(keys, beat)
    const look = new Vector3(left, up, 0)
    const at = new Vector3(x, y, far)
    const focus = far - sharp
    const wide = mm / 1000 / (2 * stop) / metres
    return {
      at: at.multiplyScalar(unit),
      look: look.multiplyScalar(unit),
      up: new Vector3(0, 1, 0).applyAxisAngle(new Vector3().subVectors(look, at).normalize(), roll),
      degrees: viewDegrees(mm, ratio),
      focus: focus * unit,
      step: 1,
      lens: wide / (lensWidth * focus),
    }
  }
}
