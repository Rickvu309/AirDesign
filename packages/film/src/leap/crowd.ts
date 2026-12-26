import { Matrix4, Quaternion, Vector3 } from "three"
import { clamp, mix, smooth } from "../pose/numbers.js"
import { bump, type Copies, jump, land, rockAt, span, squashAt, swellAt } from "./beats.js"
import type { Plan } from "./plan.js"
import type { Standing } from "./standing.js"

const onPaper = 0.006
export const under = -0.02
const across = new Vector3(1, 0, 0)
const up = new Vector3(0, 1, 0)
const toward = new Vector3(0, 0, 1)

export function crowdAt(plan: Plan, { lean, body, rolls, thick }: Standing, turn: number, copies: Copies) {
  const { size, tall, from, to, stride, ways, columns } = plan
  const spin = new Quaternion()
  const step = new Quaternion()
  const at = new Vector3()
  const scale = new Vector3()
  const corner = new Vector3()
  const squeeze = new Matrix4()
  const place = new Matrix4()

  function lowest(flat: number): number {
    let low = 0
    for (let index = 0; index < 8; index++) {
      corner.set(index & 1 ? body.right : body.left, index & 2 ? body.high : body.low, 0)
      corner.z = (index & 4 ? 1 : -1) * thick * 0.6 * flat
      corner.applyAxisAngle(toward, -lean).multiplyScalar(size).applyQuaternion(spin)
      low = Math.min(low, corner.y)
    }
    return low
  }

  function steps(index: number, beat: number, born: number) {
    let [x, z, hop, tilt] = [0, 0, 0, 0]
    for (let doubling = 0; doubling < born; doubling++) {
      const side = (index >> doubling) & 1 ? 0.5 : -0.5
      const gone = copies.stepped(doubling, beat)
      const now = (ways[doubling] ? x : z) * (1 + smooth(gone)) + side * smooth(gone)
      if (ways[doubling]) {
        x = now
        tilt -= side * 0.34 * bump(gone)
      } else z = now
      hop = Math.max(hop, bump(gone) * 0.24)
    }
    const off = Math.hypot(x, z * 0.7) / Math.max(1, columns * 0.5)
    return { x, z, tilt, hop: hop + 0.42 * bump((beat - copies.wave - off * 0.55) / 0.62) }
  }

  return (beat: number, put: (place: Matrix4, index: number) => void) => {
    const jumped = beat > jump
    const flown = jumped ? span(beat, jump, land) : 0
    const upright = smooth(clamp(flown * 1.12))
    const flat = 1 - upright
    const squash = jumped ? squashAt(beat) : 1
    const facing = mix(-0.22, 0, smooth(span(beat, land, 6.4))) * upright
    const born = copies.born(beat)
    const swell = Math.max(0.004, swellAt(beat))
    squeeze.makeScale(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash))
    for (let index = 0; index < 2 ** born; index++) {
      const { x, z, tilt, hop } = steps(index, beat, born)
      spin.setFromAxisAngle(up, facing)
      spin.multiply(step.setFromAxisAngle(across, (-Math.PI / 2) * flat + rockAt(beat)))
      spin.multiply(step.setFromAxisAngle(toward, -turn * flat + lean * upright))
      spin.premultiply(step.setFromAxisAngle(toward, rolls ? (-x * stride[0]) / (tall / 2) : tilt))
      const stands = jumped ? under - lowest(flat) * squash : onPaper
      const bend = born < 3 ? 0 : Math.sin(Math.PI * z) * 0.25 * stride[0] * smooth(span(beat, 7, 9))
      place.compose(at.set(0, 0, 0), spin, scale.set(size, size, size * swell)).premultiply(squeeze)
      place.setPosition(
        mix(from[0], to[0], flown) + x * stride[0] + bend,
        mix(onPaper, stands, smooth(clamp(flown * 5))) + bump(flown) * tall * 0.5 + hop * tall,
        mix(from[1], to[1], flown) + z * stride[1],
      )
      put(place, index)
    }
  }
}
