import { Quaternion, Vector3 } from "three"
import type { Actor, Move } from "../film.js"
import { circle, clamp, dice, mix, outBack, outQuint, radians, smooth } from "./numbers.js"
import { arrange, flock, type Room, type Spot, turned } from "./patterns.js"

export type Beat = {
  readonly beat: number
  readonly life: number
  readonly hit: number
  readonly since: number
  readonly amount: number
  readonly every: number
  readonly land: number
}
export type Scene = { readonly actor: Actor; readonly total: number; readonly room: Room; readonly from: Spot }
type Mover = (into: Spot, index: number, beat: Beat, scene: Scene) => void

const spin = new Quaternion()
const other = new Quaternion()
const up = new Vector3(0, 1, 0)
const ahead = new Vector3(0, 0, 1)
const rounded: ReadonlySet<string> = new Set(["ring", "spiral", "sphere"])

export const upright = ({ tilt }: Actor, { sheet }: Room): number => (sheet ? Math.abs(Math.cos(tilt * radians)) : 1)

function squash(into: Spot, tall: number, { actor, total, room }: Scene) {
  into.tall = tall
  if (actor.clone.how === "table" || (room.sheet && actor.clone.how === "stack")) return
  into.at.y += room.foot * room.fit * into.size * (total > 1 ? 1 : actor.size * upright(actor, room)) * (1 - tall)
}

function ownTime(beat: number, every: number) {
  const round = Math.floor(beat / every)
  return round < 0 ? { round: 0, since: 0 } : { round, since: beat - round * every }
}

function circleRound({ at, turn }: Spot, angle: number, radius: number) {
  if (at.lengthSq() < 1e-6) at.z = radius
  if (radius === 0) return
  at.applyAxisAngle(up, angle)
  turn.premultiply(spin.setFromAxisAngle(up, angle))
}

export const movers: Readonly<Record<Exclude<Move, "still" | "out" | "back">, Mover>> = {
  float({ at, turn, size }, index, { beat, amount }) {
    const t = beat * 0.5 + dice(index, 11) * circle
    at.y += Math.sin(t) * 0.06 * amount * size
    turn.multiply(
      turned(
        spin,
        Math.sin(t * 0.7) * 0.06 * amount,
        Math.sin(t * 0.8 + 1) * 0.12 * amount,
        Math.sin(t * 0.9) * 0.05 * amount,
      ),
    )
  },
  spin({ turn }, index, { hit, since, every, amount }, { total }) {
    const late = total > 1 ? dice(index, 12) * 0.25 : 0
    const drift = total > 1 ? 0 : 0.06 * since
    const turns = hit - 1 + outQuint((since - late) / Math.min(every, 1.2)) + drift
    turn.multiply(turned(spin, 0, amount * Math.PI * turns, 0))
  },
  flip({ at, turn }, _index, { beat, every, amount }) {
    const late = clamp((at.x * 0.6 + at.y * 0.4) * 0.07 + 0.35, 0, 0.8)
    const { round, since } = ownTime(beat - late, every)
    const through = since / Math.min(every, 0.7)
    at.z += Math.sin(clamp(through) * Math.PI) * 0.7 * amount
    turn.premultiply(spin.setFromAxisAngle(up, Math.PI * (round + smooth(through))))
  },
  wave({ at, turn }, _index, { beat, every, amount }, { actor }) {
    const rows = actor.clone.how === "rows"
    const late = (rows ? Math.hypot(at.x, at.z) : Math.max(0, at.x + at.y * 0.5 + 4)) * 0.09
    const passed = ownTime(beat - late, every).since / Math.min(every, 0.95)
    if (passed <= 0 || passed >= 1) return
    const lift = Math.sin(passed * Math.PI)
    if (rows) {
      at.y += lift * 1.15 * amount
      turn.multiply(turned(spin, 0, smooth(passed) * circle, lift * 0.25))
    } else {
      at.z += lift * 1.3 * amount
      turn.multiply(turned(spin, lift * 0.5, lift * 0.6, 0))
    }
  },
  double(into, index, { beat, hit, since, amount }, { actor, total, room, from }) {
    const born = index === 0 ? 0 : Math.floor(Math.log2(index)) + 1
    if (born === hit && index > 0) {
      arrange(from, actor.clone, index - 2 ** (born - 1), total, beat, room)
      const t = outBack(since / 0.55, 0.9)
      into.at.lerpVectors(from.at, into.at, t)
      into.at.z += Math.sin(clamp(since / 0.55) * Math.PI) * 0.35
      into.size *= 0.55 + 0.45 * t
    }
    into.size *= 1 + Math.exp(-since * 5) * 0.1 * amount
  },
  burst(into, index, { hit, since, every }) {
    const blown = outQuint(since / Math.min(1.6, every))
    const t = hit === 0 ? blown : 0.92 + 0.12 * blown
    const wild = 1 - clamp(t)
    into.at.multiplyScalar(mix(0.04, 1, clamp(t, 0, 1.1)))
    into.size *= mix(0.3, 1, clamp(t))
    into.turn.multiply(turned(spin, wild * 5 * (dice(index, 13) - 0.5), wild * 7 * (dice(index, 14) - 0.5), 0))
  },
  gather(into, index, { beat, land }, { actor, total, from }) {
    const arrives = Math.max(0.4, land)
    const late = dice(index, 15) * arrives * 0.42
    const t = clamp((beat - late) / (arrives - late))
    const near = t < 0.5 ? 8 * t ** 4 : 1 - 8 * (1 - t) ** 4
    if (actor.clone.how === "one") {
      from.at.set(0, 0, -9)
      from.turn.copy(into.turn).multiply(turned(spin, 0, 3, 0))
      from.size = into.size
    } else flock(from, index, total, beat + 3.2, 1)
    const past = beat - arrives
    const ring = past > 0 ? Math.exp(-past * 4.2) * 0.14 * Math.cos(past * 18) : 0
    into.at.lerpVectors(from.at, into.at, near)
    into.at.z += Math.sin(near * Math.PI) * 1.2 * (dice(index, 16) - 0.2)
    into.turn.copy(other.copy(from.turn).slerp(into.turn, smooth((t - 0.35) / 0.65)))
    into.size = mix(from.size, into.size, near) * (1 + ring)
  },
  drop({ at, turn }, index, { beat, land, amount }, { total }) {
    const lands = land + (total > 1 ? dice(index, 17) * 1.2 : 0)
    const past = beat - lands
    if (past < 0) {
      const high = clamp(-past / Math.max(0.3, Math.min(1, lands)))
      at.y += 7.5 * high * high * amount
      turn.multiply(turned(spin, 0.25 * high, -0.9 * high, 0.55 * high))
      return
    }
    at.y += Math.exp(-past * 3.4) * Math.abs(Math.sin(past * 5.2)) * 0.42 * amount
    turn.multiply(turned(spin, 0, 0, Math.exp(-past * 4) * Math.sin(past * 9) * 0.08))
  },
  wake({ at, turn }, index, { beat, amount }) {
    const stir = clamp((beat - 0.4) / 1.6)
    at.y += Math.sin(stir * Math.PI) * 0.22 * amount
    turn.multiply(turned(spin, 0, Math.sin(stir * circle) * 0.3 * amount, (dice(index, 18) - 0.5) * (1 - stir) * 0.2))
  },
  roll({ at, turn, size }, index, { beat, life, every, amount }, { actor, total }) {
    const late = total > 1 ? dice(index, 19) * Math.min(0.5, life * 0.25) : 0
    const left = (1 - clamp((beat - late) / Math.min(life - late, Math.max(1, every * 2)))) ** 3 * 6 * amount
    const heading = total > 1 ? 0 : actor.turn * radians
    at.x -= left * Math.cos(heading)
    at.z += left * Math.sin(heading)
    turn.premultiply(spin.setFromAxisAngle(ahead, left / Math.max(0.1, 0.5 * size)))
  },
  melt(into, index, { beat, life, amount }, scene) {
    const late = 0.3 + dice(index, 20) * 0.4
    const gone = smooth((beat - late) / Math.max(1, life - late))
    squash(into, mix(1, 0.16, clamp(gone * amount)), scene)
  },
  chase(into, _index, { hit, since, every, beat, amount }, { actor, total }) {
    if (total === 1) {
      circleRound(into, (circle * beat) / (4 * every), 1.1 * amount)
      return
    }
    if (rounded.has(actor.clone.how)) {
      circleRound(into, (hit + smooth(since / Math.min(every, 0.8))) * 0.5 * amount, 1)
      return
    }
    const own = ownTime(beat - Math.max(0, into.at.x + 6) * 0.05, every).since
    const passed = clamp(own / Math.min(every, 0.5))
    const dash = Math.sin(passed * Math.PI) * amount
    into.at.x += dash * 0.5
    into.at.z += dash * 0.4
    into.turn.multiply(turned(spin, 0, 0, -dash * 0.5))
  },
  shake({ at, turn }, index, { since, amount }) {
    const left = Math.exp(-since * 3.2) * amount
    const t = since * 34 + index
    at.x += Math.sin(t) * 0.09 * left
    at.y += Math.cos(t * 1.3) * 0.05 * left
    turn.multiply(turned(spin, 0, 0, Math.sin(t * 0.9) * 0.09 * left))
  },
  open({ at, turn }, _index, { beat, amount }, { total }) {
    const wide = outBack(beat / 1.4, 1.1)
    if (total > 1) at.x *= mix(1 - clamp(amount), 1, wide)
    turn.multiply(turned(spin, 0, (1 - wide) * 1.5 * amount, 0))
  },
  assemble(into, index, { beat, land, amount }, { total, from }) {
    const arrives = Math.max(0.4, land)
    const each = Math.min(0.9, arrives * 0.6)
    const starts = (total > 1 ? index / (total - 1) : 1) * (arrives - each)
    const t = clamp((beat - starts) / each)
    const angle = dice(index, 21) * circle
    from.at.set(Math.cos(angle) * 7, dice(index, 22) * 7, 3 - dice(index, 23) * 9).multiplyScalar(amount)
    const near = outBack(t, 0.7)
    into.at.addScaledVector(from.at, 1 - near)
    into.turn.multiply(turned(spin, (1 - near) * 4 * (dice(index, 24) - 0.5), (1 - near) * 5, 0))
    into.size *= clamp(t * 6)
  },
  beat(into, _index, { since, amount }) {
    into.size *= 1 + Math.exp(-since * 5) * 0.16 * amount
  },
  orbit(into, _index, { beat, every, amount }) {
    circleRound(into, (circle * beat) / (4 * every), 1.4 * amount)
  },
  hop(into, index, { since, every, amount }, scene) {
    const late = scene.total > 1 ? dice(index, 25) * 0.1 * every : 0
    const long = Math.min(0.9, every * 0.8)
    const t = (since - late) / long
    if (t < 0) return
    if (t < 1) {
      into.at.y += 4 * t * (1 - t) * 0.7 * amount
      return
    }
    const settle = (since - late - long) * Math.max(9, Math.PI / (every - late - long))
    squash(into, 1 - Math.exp(-settle * 0.6) * Math.sin(Math.min(settle, Math.PI)) * 0.2 * clamp(amount), scene)
  },
  turn({ turn }, _index, { beat, every, amount }) {
    turn.multiply(turned(spin, 0, (amount * Math.PI * beat) / (4 * every), 0))
  },
}
