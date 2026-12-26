import { Color, Matrix4, Quaternion, Vector3 } from "three"
import { actedBeats, heldAt, type Material, type Shot } from "../film.js"
import { span } from "../leap/beats.js"
import { halfFilm } from "../leap/plan.js"
import { allRoundOf } from "../photo/all-round.js"
import { apart } from "../photo/loft.js"
import { type Solid, solidOf } from "../photo/solid.js"
import type { Sources } from "../photo/sources.js"
import type { Eye } from "../pose/eye.js"
import { circle, clamp, mix, outBack, radians, smooth } from "../pose/numbers.js"
import type { Act } from "../stage/act.js"
import { canFrom } from "./can.js"
import { spinOf } from "./spin.js"
import { tableOf, thick } from "./table.js"

const falls = 0.34
const above = 5.5
const hop = 0.5
const ink = new Color(0.02, 0.022, 0.025)
const palest = 0.42

const numberIn = ({ set }: Shot, name: string): number | null => {
  const value = set?.props[name]
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function stripeOf({ colors }: Material, ground: string): Color {
  const own = colors.map((colour) => new Color(colour)).find(({ r, g, b }) => 0.2 * r + 0.7 * g + 0.1 * b < palest)
  return own ?? new Color(ground).lerp(ink, 0.7)
}

type View = {
  readonly at: number
  readonly look: readonly [number, number]
  readonly far: number
  readonly high: number
}

function between(views: readonly View[], time: number): View {
  const next = views.findIndex(({ at }) => at > time)
  if (next <= 0) return next === 0 ? views[0]! : views.at(-1)!
  const [from, to] = [views[next - 1]!, views[next]!]
  const t = smooth(span(time, from.at, to.at))
  return {
    at: time,
    look: [mix(from.look[0], to.look[0], t), mix(from.look[1], to.look[1], t)],
    far: from.far * (to.far / from.far) ** t,
    high: mix(from.high, to.high, t),
  }
}

function danced(phase: number, amount: number) {
  const air = clamp((phase - 0.14) / 0.72)
  const pressed = phase < 0.14 ? phase / 0.14 : phase > 0.86 ? (1 - phase) / 0.14 : 0
  const flying = 4 * air * (1 - air)
  return {
    up: flying * hop * amount,
    tall: 1 + amount * (0.06 * flying - 0.16 * Math.sin(pressed * Math.PI)),
    whirl: amount < 0.5 ? 0 : smooth(air),
    sway: Math.sin(air * circle) * amount,
  }
}

function actOf(solid: Solid, round: boolean, material: Material): Act & { readonly free: () => void } {
  const table = tableOf()
  const { box, reach = 30 } = solid
  const wide = box.max.x - box.min.x
  const tallest = box.max.y - box.min.y
  const size = 1 / Math.max(wide, tallest / 1.2)
  const [broad, tall, deep] = [wide * size, tallest * size, (box.max.z - box.min.z) * size]
  const giant = clamp(2 / tall, 1.7, 2.6)
  const middle = new Vector3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2)
  return {
    thing: table.group,
    lying: null,
    on(shot, { ratio, bpm, fps }) {
      const second = 60 / bpm
      const long = actedBeats(shot) * second
      const held = (beat: number) => heldAt(shot, beat) * second
      const spin = spinOf(long, { bpm, fps }, numberIn(shot, "many"))
      const dance = clamp(numberIn(shot, "dance") ?? 1)
      const { many, alone, gathered, snap, bands, still } = spin
      const across = round && solid.form !== "turned" ? Math.hypot(broad, deep) : broad * 1.16
      const gap = across + 0.06
      const from = above * Math.max(1, 16 / 9 / ratio)
      const ring = gap / 2 / Math.sin(Math.PI / many)
      const disc = ring + Math.max(broad, deep) / 2 + 0.16
      table.shape(disc, many, stripeOf(material, shot.ground))
      const fit = (wideness: number, rise: number) => Math.max(wideness, rise * ratio) / 2 / halfFilm
      const flat = !round && reach < 20
      const upright = ratio < 1
      const near = fit(broad * (upright ? 1.3 : 1.7), tall * 1.42)
      const whole = fit(disc * (upright ? 1.7 : 2.12), giant * tall * 1.5)
      const last = fit(gap * (upright ? 2.1 : 4.2), Math.max(tall * 2.3, giant * tall * 1.12))
      const [low, steep] = flat ? [5, 11] : [7, 17]
      const views: View[] = [
        { at: 0, look: [tall * 0.52, ring], far: near, high: 2 },
        { at: alone * 0.8, look: [tall * 0.52, ring], far: near * 0.95, high: 2 },
        { at: snap, look: [tall * 0.3, ring * 0.12], far: whole, high: steep },
        { at: bands + 0.1, look: [giant * tall * 0.42, ring * 0.2], far: whole * 0.95, high: steep * 0.9 },
        { at: Math.max(still + 0.6, long * 0.8), look: [giant * tall * 0.44, ring * 0.9], far: last, high: low },
        { at: long + 0.6, look: [giant * tall * 0.43, ring * 0.94], far: last * 0.93, high: low },
      ]
      const turn = new Quaternion()
      const tilt = new Quaternion()
      const upwards = new Vector3(0, 1, 0)
      const ahead = new Vector3(0, 0, 1)
      const [at, scale, off] = [new Vector3(), new Vector3(), new Vector3()]
      const place = new Matrix4()
      const order = Array.from({ length: many }, (_, index) =>
        index % 2 === 0 ? (many - index / 2) % many : (index + 1) / 2,
      )
      const lands = (nth: number) => (nth === 0 ? 0 : mix(alone, gathered - falls, (nth - 1) / (many - 2)) + falls)
      const down = (time: number) => order.filter((_, nth) => time >= lands(nth) - falls).length
      const put = (time: number, give: (place: Matrix4, index: number) => void) => {
        const gone = spin.turned(time)
        const dancing = spin.dancing(time) * dance
        for (const [nth, index] of order.slice(0, down(time)).entries()) {
          const spot = index + gone
          const angle = (spot / many) * circle
          const { up, tall: stretch, whirl, sway } = danced(spin.danced(spot, time), dancing)
          const since = time - lands(nth)
          const drop = nth > 0 && since < 0 ? from * (1 - (1 + since / falls) ** 2) : 0
          const hit = nth > 0 && since > 0 ? 0.14 * Math.exp(-since * 11) * Math.cos(since * 30) : 0
          const high = stretch - hit
          const greets = nth === 0 ? -0.7 * Math.min(reach, 40) * radians * (1 - smooth(span(time, 0, alone + 0.3))) : 0
          const facing =
            greets +
            (round
              ? angle + whirl * circle
              : Math.min(reach, 30) * radians * (0.8 * Math.sin(angle) + 0.7 * sway * Math.cos(angle / 2) ** 2))
          turn.setFromAxisAngle(upwards, facing).multiply(tilt.setFromAxisAngle(ahead, -0.13 * sway))
          scale.set(size / Math.sqrt(high), size * high, size / Math.sqrt(high))
          off.copy(middle).multiply(scale).applyQuaternion(turn)
          at.set(ring * Math.sin(angle), up + drop, ring * Math.cos(angle)).sub(off)
          give(place.compose(at, turn, scale), index)
        }
      }
      const putGiant = (time: number, give: (place: Matrix4, index: number) => void) => {
        const share = span(time, bands - 0.12, bands + 0.42)
        if (share <= 0) return
        const grown = giant * Math.max(0.01, outBack(share))
        const since = time - long
        turn.setFromAxisAngle(
          upwards,
          round ? since * circle * 0.3 : Math.min(reach, 30) * radians * 0.8 * Math.sin(since * circle * 0.4),
        )
        scale.setScalar(size * grown)
        off.copy(middle).multiply(scale).applyQuaternion(turn)
        give(place.compose(at.set(0, 0, 0).sub(off), turn, scale), many)
      }
      const eye = (beat: number): Eye => {
        const { look, far, high } = between(views, held(beat))
        const point = new Vector3(0, look[0], look[1])
        const away = new Vector3(0, Math.sin(high * radians), Math.cos(high * radians))
        const focus = Math.max(0.5, far - (ring - look[1]) * away.z - deep / 2)
        return {
          at: away.multiplyScalar(far * (1 - (0.03 * beat) / shot.beats)).add(point),
          look: point,
          up: upwards,
          degrees: (2 * Math.atan(halfFilm / ratio)) / radians,
          focus,
          step: 1,
          lens: 24 / (mix(7, 14, smooth(span(held(beat), alone, snap))) * focus),
        }
      }
      return {
        most: many + 1,
        under: -thick,
        leaves: 0,
        count: (beat) => down(beat * second),
        pose(beat, moment, give) {
          const time = beat * second
          table.group.rotation.y = (spin.turned(time) / many) * circle
          if (moment.when === "between") return
          put(time, give)
          putGiant(time, give)
        },
        eye,
        samples: 24,
        open: (beat) => spin.open(held(beat)),
        reach(beat) {
          const pulled = smooth(span(held(beat), alone * 0.6, snap * 0.8))
          return { at: new Vector3(0, tall * 0.3, ring * (1 - pulled)), radius: mix(tall * 2.2, disc * 1.12, pulled) }
        },
      }
    },
    free: table.free,
  }
}

async function thingOf(material: Material, sources: Sources): Promise<{ solid: Solid; round: boolean }> {
  if (material.made?.cut === undefined && material.face === undefined)
    return { solid: await canFrom(material, sources), round: true }
  const front = await solidOf(material, sources, "alone")
  const { sides = [] } = material
  const lost: string[] = []
  const found = await Promise.all(
    apart(sides).map(async (side) => {
      try {
        const image = await sources.image(side.cut)
        image.close()
        return [side]
      } catch (error) {
        lost.push(String(error))
        return []
      }
    }),
  )
  const kept = found.flat()
  const all = kept.length === 0 ? null : await allRoundOf({ ...material, sides: kept }, sources)
  if (all === null) return { solid: { ...front, lost }, round: false }
  const free = () => {
    front.free()
    all.free()
  }
  return { solid: { ...front, ...all, lost: [...lost, ...all.lost], free }, round: true }
}

export async function trayOf(material: Material, sources: Sources): Promise<Solid> {
  const { solid, round } = await thingOf(material, sources)
  const { free, ...act } = actOf(solid, round, material)
  return {
    ...solid,
    act,
    free() {
      free()
      solid.free()
    },
  }
}
