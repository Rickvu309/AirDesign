import { MathUtils, Vector3 } from "three"
import { type Eye, viewDegrees } from "../pose/eye.js"
import { mix, outQuint, smooth, span } from "../pose/numbers.js"
import { type Key, viewAt } from "../pose/track.js"
import type { Beats } from "./plan.js"

const mm = 62
const metres = 0.01
const lensWidth = 0.0065
const stops = { usual: 2.2, near: 5, held: 20 }
const filled = { across: 0.8, down: 0.83 }
const rests = 53

export type Body = { readonly half: number; readonly tall: number }
export type Field = { readonly room: number; readonly down: number; readonly across: number }
export type DropAt = { readonly far: number; readonly x: number; readonly y: number; readonly z: number }

type View = { readonly far: number; readonly x: number; readonly y: number; readonly left: number; readonly up: number }
type Near = { readonly far: number; readonly x: number; readonly y: number }

export function fieldOf({ half, tall }: Body, ratio: number): Field {
  const down = Math.tan(MathUtils.degToRad(viewDegrees(mm, ratio)) / 2)
  const across = down * ratio
  const least = Math.min(1, Math.max(0.8, ratio))
  return {
    room: Math.max(least, half / (filled.across * across * rests), tall / (2 * filled.down * down * rests)),
    down,
    across,
  }
}

export function viewsOf({ come, burst, last, early, late }: Beats, { room }: Field) {
  const eye = (at: number, far: number, x: number, y: number, left: number, up: number): Key<View> => ({
    at,
    view: { far: far * room, x, y, left, up },
  })
  const eyes = [
    eye(0, 42, -1, -4.5, -0.4, -2.6),
    eye(come + 2 * early, 50, 0, 0, 0, 0.15),
    eye(burst, 50, 0, 0, 0, 0.15),
    eye(burst + 0.6 * late, 47, 0.3, 0.6, 0.1, 0.4),
    eye(burst + 3.2 * late, 27.5, 4.5, -1.6, 0.1, -0.7),
    eye(burst + 4 * late, 27, 5, -1.2, 0.1, -0.5),
    eye(burst + 5.6 * late, 52.6, 0.3, 0.1, 0, 0.15),
    eye(Math.max(last, burst + 5.6 * late) + 3 * late, 53.4, 0, 0.1, 0, 0.15),
  ]
  const near = (at: number, far: number, x: number, y: number): Key<Near> => ({ at, view: { far, x, y } })
  const nears = [
    near(come, 56, -13, -13),
    near(come + 1.8 * early, 46, -7, -3.6),
    near(come + 3.4 * early, 33, 2.2, 0.8),
    near(burst - 1.3 * early, 19, 0.6, 0.1),
    near(burst - 0.35 * early, 9.4, 0, 0),
    near(burst + early, 8.6, 0, 0),
  ]
  const eyeAt = (beat: number) => viewAt(eyes, beat)
  const dropAt = (beat: number): DropAt => {
    const { far, x, y } = viewAt(nears, beat)
    const seen = eyeAt(beat)
    return { far, x, y: y + seen.y, z: seen.far - far }
  }
  return { eyeAt, dropAt }
}

type Views = ReturnType<typeof viewsOf>

export function cameraOf(
  { come, burst, early, late }: Beats,
  { eyeAt, dropAt }: Views,
  drop: number,
  ratio: number,
  unit: number,
) {
  return (beat: number): Eye => {
    const { far, x, y, left, up } = eyeAt(beat)
    const near = smooth(span(beat, come + 0.6 * early, come + 2.2 * early))
    const after = smooth(span(beat, burst, burst + 0.5 * late))
    const closer =
      smooth(span(beat, burst + late, burst + 2.6 * late)) *
      (1 - smooth(span(beat, burst + 4.4 * late, burst + 5.6 * late)))
    const stop =
      beat > burst + late
        ? mix(stops.usual, stops.near, closer)
        : mix(stops.usual, stops.held, smooth(span(beat, burst - 2.6 * early, burst - 0.6 * early)) * (1 - after))
    const inside = Math.max(2.4, dropAt(beat).far - 1.5 * drop)
    const focus =
      beat < burst
        ? mix(far * 0.85, inside, near)
        : mix(inside, far - 2.4, outQuint(span(beat, burst, burst + 0.4 * late)))
    const at = new Vector3(x, y, far)
    const look = new Vector3(left, up, 0)
    const toward = new Vector3().subVectors(look, at).normalize()
    return {
      at: at.multiplyScalar(unit),
      look: look.multiplyScalar(unit),
      up: new Vector3(0, 1, 0).applyAxisAngle(toward, 0.03 * Math.sin(beat * 0.3)),
      degrees: viewDegrees(mm, ratio),
      focus: focus * unit,
      step: 1,
      lens: mm / 1000 / (2 * stop) / metres / (lensWidth * focus),
    }
  }
}
