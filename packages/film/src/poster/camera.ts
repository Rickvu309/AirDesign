import { Vector3 } from "three"
import { halfFilm } from "../leap/plan.js"
import type { Eye } from "../pose/eye.js"
import { mix, radians } from "../pose/numbers.js"
import { posterFar } from "./hang.js"
import type { Beats } from "./plan.js"

type View = {
  readonly az: number
  readonly el: number
  readonly far: number
  readonly x: number
  readonly y: number
  readonly z: number
  readonly mm: number
  readonly stop: number
  readonly before: number
}
type Key = { readonly at: number; readonly view: View }
type Framing = { readonly from: number; readonly keys: readonly Key[] }

const parts = ["az", "el", "far", "x", "y", "z", "mm", "stop", "before"] as const
const film = 65
const lensWidth = 0.0065
const faces = 0.95
const closest = 13
const swinging = 3.5

const poster = (changes: Partial<View> = {}): View => ({
  az: 0,
  el: 0,
  far: posterFar,
  x: 0,
  y: 0,
  z: 0,
  mm: 60,
  stop: 9,
  before: 1,
  ...changes,
})

function viewAt(keys: readonly Key[], beat: number): View {
  const next = keys.findIndex(({ at }) => at >= beat)
  if (next <= 0) return (next === 0 ? keys[0] : keys.at(-1))!.view
  const [from, to] = [keys[next - 1]!, keys[next]!]
  const long = to.at - from.at
  const t = (beat - from.at) / long
  const slope = (at: number, part: keyof View) => {
    const [before, here, after] = [keys[at - 1], keys[at]!, keys[at + 1]]
    if (before === undefined || after === undefined) return 0
    const left = (here.view[part] - before.view[part]) / (here.at - before.at)
    const right = (after.view[part] - here.view[part]) / (after.at - here.at)
    return left * right <= 0 ? 0 : (2 * left * right) / (left + right)
  }
  const eased = t * t * (3 - 2 * t)
  const bent = (part: keyof View) => t * (1 - t) * long * ((1 - t) * slope(next - 1, part) - t * slope(next, part))
  return Object.fromEntries(
    parts.map((part) => [part, mix(from.view[part], to.view[part], eased) + bent(part)]),
  ) as View
}

type Subject = { readonly home: Vector3; readonly tall: number; readonly half: number }

function framingsOf({ home, tall, half }: Subject, beats: Beats, cuts: readonly number[], last: number): Framing[] {
  const { clear, stop, go, back } = beats
  const held = go - stop
  const off = (high: number, wide: number) => Math.max(tall * high, half * wide)
  const aside = 0.5 * Math.max(0, half - tall * 0.2)
  const close = { ...poster(), x: home.x + aside, y: home.y - tall * 0.03, z: 1, mm: 44, stop: 6, before: 2.5 }
  const whole: Framing = {
    from: -Infinity,
    keys: [
      { at: 0, view: { ...close, az: -0.56, el: -0.1, far: off(1.15, 4), x: home.x, y: home.y + tall * 0.12, z: 0 } },
      { at: clear, view: poster({ az: 0.04, el: 0.012, far: posterFar + 3, stop: 8 }) },
      { at: stop, view: poster() },
      { at: stop + Math.min(0.8, held * 0.2), view: poster({ az: 0.03, el: 0.01, far: posterFar - 1.5 }) },
      ...(held < swinging
        ? []
        : [
            {
              at: mix(stop, go, 0.52),
              view: {
                az: 0.56,
                el: 0.13,
                far: off(1.9, 5.1),
                z: 2,
                mm: 46,
                stop: 5,
                before: 3,
                x: home.x + 1 + aside,
                y: home.y - tall * 0.06,
              },
            },
          ]),
      { at: go - Math.min(0.6, held * 0.2), view: { ...close, az: 0.2, el: 0.03, far: off(0.95, 4.1) } },
      { at: go, view: { ...close, az: 0.17, el: 0.025, far: off(0.93, 4.02) } },
      { at: back, view: poster({ az: 0.015, el: 0.006, far: posterFar + 1.5 }) },
      { at: last, view: poster() },
    ],
  }
  if (cuts.length === 0) return [whole]
  const sides: readonly (readonly [View, number])[] = [
    [{ ...close, az: -0.46, el: -0.2, far: off(1.5, 4.9), x: home.x - aside, y: home.y + tall * 0.06, mm: 38 }, 0.09],
    [{ ...close, az: 0.24, el: 0.04, far: off(0.9, 3.7), x: home.x + aside * 0.5 }, -0.07],
    [{ ...close, az: 0.36, el: 0.5, far: off(1.75, 5.4), y: home.y, mm: 48 }, -0.1],
    [{ ...close, az: -0.3, el: 0.14, far: off(1.15, 4.3), x: home.x - aside, y: home.y, mm: 46 }, 0.09],
  ]
  const looks = cuts.slice(0, -1).map((from, at): Framing => {
    const [view, drift] = sides[at % sides.length]!
    const to = { ...view, az: view.az + drift, far: view.far * 0.95 }
    return {
      from,
      keys: [
        { at: from, view },
        { at: cuts[at + 1]!, view: to },
      ],
    }
  })
  const ending: Framing = {
    from: cuts.at(-1)!,
    keys: [
      { at: go, view: poster({ az: 0.06, el: 0.02, far: posterFar + 2 }) },
      { at: last, view: poster() },
    ],
  }
  return [whole, ...looks, ending]
}

export function cameraOf(subject: Subject, beats: Beats, cuts: readonly number[], last: number, ratio: number) {
  const framings = framingsOf(subject, beats, cuts, last)
  return (beat: number): Eye => {
    const { keys } = framings.findLast(({ from }) => beat >= from - 1e-6)!
    const { az, el, far, x, y, z, mm, stop, before } = viewAt(keys, beat)
    const near = Math.min(before, Math.max(0, subject.half * faces - z))
    const wide = Math.min(1, far / closest)
    const look = new Vector3(x, y, z)
    const away = new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
    const focus = Math.max(1.5, far - near)
    return {
      at: away.multiplyScalar(far).add(look),
      look,
      up: new Vector3(0, 1, 0),
      degrees: (2 * Math.atan((halfFilm * film) / mm / ratio)) / radians,
      focus,
      step: 1,
      lens: (wide * mm) / (20 * stop * lensWidth * focus),
    }
  }
}
