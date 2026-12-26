import { Quaternion } from "three"
import { type Actor, actedBeats, type Shot } from "../film.js"
import { type Beat, movers, type Scene, upright } from "./movers.js"
import { clamp, mix, outBack, radians, smooth } from "./numbers.js"
import { arrange, countOf, type Room, spot, type Spot, turned } from "./patterns.js"
import { accentsOf, landingOf } from "./timing.js"

export type Pose = {
  readonly count: number
  readonly most: number
  readonly print: boolean
  readonly empty: number
  readonly spread: number
  readonly swell: number
  readonly rise: number
  readonly place: (index: number, into: Spot) => void
}

const absent: Pose = {
  count: 0,
  most: 0,
  print: false,
  empty: 0,
  spread: 0,
  swell: 1,
  rise: -1,
  place: () => undefined,
}
const flat = new Quaternion()
const standing: ReadonlySet<string> = new Set(["wall", "sun", "word", "swarm", "sphere", "spiral"])

export const opensOnto = ({ form, move, clone }: Actor): boolean =>
  form === "world" && clone.how === "one" && move.how !== "wake"

export const standsUp = ({ actors: [lead], word, floor }: Shot): boolean =>
  standing.has(lead.clone.how) || (word.place === "behind" && !floor)

function leavesPaper(into: Spot, beat: number, t: number, life: number, base: Quaternion, { fit }: Room) {
  const lift = smooth((t - 1) / Math.max(1, life - 1.7))
  into.at.set(0, mix(0.02, 1.02 + 0.04 * Math.sin(beat * 2), lift), mix(0, 0.1, lift))
  into.turn.copy(turned(flat, -Math.PI / 2, 0, 0)).slerp(base, smooth((t - 1.3) / Math.max(1, life - 2.1)))
  into.size = mix(0.966, fit, lift)
}

const barely = 0.012

export function poseOf(shot: Shot, actor: Actor, late: number, body: Room): Pose {
  const beat = late - actor.at
  if (beat < 0) return absent
  const life = Math.max(0.25, actedBeats(shot) - actor.at)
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
  const rest = shot.floor && one && !standsUp(shot) ? -body.foot * body.fit * actor.size * upright(actor, body) : 0
  const scene: Scene = { actor, total, room: body, from: spot() }
  const photo = actor.form === "photo"
  const spread =
    how === "gather" || how === "assemble"
      ? amount * (1 - smooth(beat / Math.max(0.5, land)))
      : amount * outBack(beat / Math.min(1.4, life * 0.5), 1.1) * (0.86 + (0.14 * beat) / life)
  const shell = {
    count: how === "double" ? Math.min(total, 2 ** hit) : total,
    most: total,
    print: photo,
    spread: actor.form === "cuts" ? spread : 0,
    rise: -1,
  }
  if (actor.form === "world" && how === "wake" && one) {
    const rise = clamp((beat - 0.75) / Math.max(1, Math.min(4, life * 0.6)))
    return {
      ...shell,
      count: 1,
      most: 1,
      print: true,
      empty: smooth(rise * 6),
      swell: 1,
      rise,
      place(_index, into) {
        into.at.set(actor.x, actor.y, actor.z ?? 0)
        turned(into.turn, 0, actor.turn * radians, 0)
        into.size = actor.size
        into.tall = 1
      },
    }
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
    swell: how === "wake" ? Math.max(barely, outBack((beat - 0.4) / 1.2, 1.4)) : 1,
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
