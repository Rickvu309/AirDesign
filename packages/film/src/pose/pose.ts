import { Quaternion, Vector3 } from "three"
import type { Actor, Shot } from "../film.js"
import { circle, clamp, dice, mix, outBack, outQuint, radians, smooth } from "./numbers.js"
import { arrange, countOf, flock, type Room, spot, type Spot, turned } from "./patterns.js"
import { accentsOf, landingOf } from "./timing.js"

type Body = Room & { readonly fit: number }
export type Pose = {
  readonly count: number
  readonly most: number
  readonly print: boolean
  readonly empty: number
  readonly spread: number
  readonly swell: number
  readonly place: (index: number, into: Spot) => void
}

const absent: Pose = { count: 0, most: 0, print: false, empty: 0, spread: 0, swell: 1, place: () => undefined }
const spin = new Quaternion()
const flat = new Quaternion()
const other = new Quaternion()
const up = new Vector3(0, 1, 0)

export const standsUp = ({ actors: [lead], word }: Shot): boolean =>
  ["wall", "sun", "word", "swarm"].includes(lead.clone.how) || word.place === "behind"

type Beat = {
  readonly beat: number
  readonly life: number
  readonly hit: number
  readonly since: number
  readonly amount: number
  readonly every: number
  readonly land: number
}
type Scene = { readonly actor: Actor; readonly total: number; readonly room: Room; readonly from: Spot }
type Mover = (into: Spot, index: number, beat: Beat, scene: Scene) => void

const movers: Readonly<Record<Exclude<Actor["move"]["how"], "still" | "out" | "back">, Mover>> = {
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
  flip({ at, turn }, _index, { hit, since, amount }) {
    const late = clamp((at.x * 0.6 + at.y * 0.4) * 0.07 + 0.35, 0, 0.8)
    const through = (since - late) / 0.7
    at.z += Math.sin(clamp(through) * Math.PI) * 0.7 * amount
    turn.premultiply(spin.setFromAxisAngle(up, Math.PI * (hit + smooth(through))))
  },
  wave({ at, turn }, _index, { since, amount }, { actor }) {
    const rows = actor.clone.how === "rows"
    const passed = (since - (rows ? Math.hypot(at.x, at.z) : at.x + at.y * 0.5) * 0.09) / 0.95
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
}

function leavesPaper(into: Spot, beat: number, t: number, life: number, base: Quaternion, { fit }: Body) {
  const lift = smooth((t - 1) / Math.max(1, life - 1.7))
  into.at.set(0, mix(0.02, 1.02 + 0.04 * Math.sin(beat * 2), lift), mix(0, 0.1, lift))
  into.turn.copy(turned(flat, -Math.PI / 2, 0, 0)).slerp(base, smooth((t - 1.3) / Math.max(1, life - 2.1)))
  into.size = mix(0.966, fit, lift)
}

const barely = 0.012

export function poseOf(shot: Shot, actor: Actor, late: number, body: Body): Pose {
  const beat = late - actor.at
  if (beat < 0) return absent
  const life = Math.max(0.25, shot.beats - actor.at)
  const moving = { move: actor.move, beats: life }
  const accents = accentsOf(moving)
  const land = landingOf(moving) ?? 1
  const { how, amount } = actor.move
  let hit = 0
  while (hit < accents.length - 1 && accents[hit + 1]! <= beat + 1e-6) hit++
  const now: Beat = {
    beat,
    life,
    hit,
    since: beat - accents[hit]!,
    amount,
    every: Math.max(0.25, actor.move.every),
    land,
  }
  const total = countOf(actor.clone, body)
  const one = actor.clone.how === "one"
  const base = turned(new Quaternion(), actor.tilt * radians, actor.turn * radians, 0)
  const rest = shot.floor && one && !standsUp(shot) ? -body.foot * body.fit * actor.size : 0
  const scene: Scene = { actor, total, room: body, from: spot() }
  const photo = actor.form === "photo"
  const spread =
    how === "gather"
      ? amount * (1 - smooth(beat / Math.max(0.5, land)))
      : amount * outBack(beat / Math.min(1.4, life * 0.5), 1.1) * (0.86 + (0.14 * beat) / life)
  const shell = {
    count: how === "double" ? Math.min(total, 2 ** hit) : total,
    most: total,
    print: photo,
    spread: actor.form === "cuts" ? spread : 0,
  }
  if (photo) {
    const t = how === "back" ? life - beat : beat
    const leaves = how === "out" || how === "back"
    return {
      ...shell,
      empty: how === "out" ? smooth((beat - 0.75) / 0.3) : how === "back" ? 1 - smooth((beat - life + 1.05) / 0.3) : 0,
      swell: Math.max(
        barely,
        how === "out" ? outBack((beat - 0.75) / 0.8, 1.6) : how === "back" ? smooth((t - 0.75) / 0.8) : 0,
      ),
      place(_index, into) {
        leavesPaper(into, beat, leaves ? t : 0, life, base, body)
        into.at.multiplyScalar(actor.size)
        into.size *= actor.size
        into.at.x += actor.x
        into.at.y += actor.y
        into.at.z += actor.z ?? 0
      },
    }
  }
  return {
    ...shell,
    empty: 0,
    swell: 1,
    place(index, into) {
      arrange(into, actor.clone, index, total, beat, body)
      if (how !== "still" && how !== "out" && how !== "back") movers[how](into, index, now, scene)
      if (one) {
        into.turn.premultiply(base)
        into.at.y += rest
      } else if (actor.clone.how !== "swarm") {
        into.at.applyQuaternion(base)
        into.turn.premultiply(base)
      }
      into.size *= actor.size * body.fit
      if (total > 1) into.at.multiplyScalar(actor.size)
      into.at.x += actor.x
      into.at.y += actor.y
      into.at.z += actor.z ?? 0
    },
  }
}
