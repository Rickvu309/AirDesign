import { Color, Euler, Group, Matrix4, Mesh, Quaternion, Raycaster, Vector3 } from "three"
import type { Material, Shot } from "../film.js"
import { standingOf } from "../leap/standing.js"
import type { Shine } from "../light/evened.js"
import type { Lamp, Rig } from "../light/rig.js"
import type { StudioPlan } from "../light/studio.js"
import { type Cropped, croppedOf, ownPlace } from "../photo/cropped.js"
import type { Solid } from "../photo/solid.js"
import type { Sources } from "../photo/sources.js"
import { radians, smooth, span } from "../pose/numbers.js"
import type { Act, Acting } from "../stage/act.js"
import { cameraOf, fieldOf } from "./camera.js"
import { type Lace, laceOf } from "./lace.js"
import { motionOf, spring } from "./motion.js"
import { beatsOf, type Lacing, planOf } from "./plan.js"
import { spunBy, strandsIn, weaverOf } from "./strands.js"
import { yarnOf } from "./yarn.js"

const unit = 0.05
const biggest = { tall: 18, wide: 26.5 }
const nods = { wide: 8, tall: -3 }
const slimmest = 0.27
const flattest = 0.75
const looser = 1.12
const shaded = { least: 30, seen: 0.86 }
const dark = "rgb(42, 3, 2)"
const power = 1.25

const shine: Shine = {
  gain: 1.75,
  hold: 0.8,
  colour: 1.1,
  glow: 0,
  leak: 0.3,
  roughness: 0.42,
  specularIntensity: 0.5,
  clearcoat: 0.3,
  clearcoatRoughness: 0.2,
}

const room: StudioPlan = {
  zenith: 0.5,
  horizon: 0.5,
  ground: 0.5,
  colors: { zenith: "rgb(255, 240, 230)", horizon: "rgb(185, 131, 120)", ground: "rgb(74, 47, 43)" },
  cards: [
    { az: -42, el: 48, wide: 40, high: 34, power: 13, color: "rgb(255, 244, 230)", soft: 0.4 },
    { az: 60, el: 12, wide: 14, high: 80, power: 3.5, color: "rgb(255, 233, 220)", soft: 0.3 },
  ],
}

type Stage = { readonly ratio: number; readonly bpm: number }
type Set = { readonly acting: Acting; readonly thing: Group; readonly free: () => void }

function onSkin(solid: Solid, own: Matrix4, { box }: Cropped["upright"], pixels: Cropped["pixels"]) {
  const body = new Mesh(solid.meshes[0])
  body.applyMatrix4(own)
  body.updateMatrixWorld(true)
  const ray = new Raycaster()
  return ([across, down]: Lacing["from"], over: number): Vector3 | null => {
    const tall = pixels.height / pixels.width
    const at = new Vector3((across - box.x) / box.half, (box.y - down * tall) / box.half, 0).applyMatrix4(own)
    ray.set(new Vector3(at.x, at.y, 60), new Vector3(0, 0, -1))
    const [met] = ray.intersectObject(body)
    return met === undefined ? null : at.setZ(met.point.z + over)
  }
}

function setOf(shot: Shot, { ratio, bpm }: Stage, { pixels, upright, solid }: Cropped): Set {
  const plan = planOf(shot)
  const beats = beatsOf(shot)
  const second = bpm / 60
  const { body: stood } = upright
  const nod = stood.right - stood.left > stood.high - stood.low ? nods.wide : nods.tall
  const lean = plan.lean === null ? upright.lean + nod * radians : plan.lean * radians
  const { body } = standingOf(pixels, pixels, lean)
  const shape = (body.right - body.left) / (body.high - body.low)
  const tall = Math.min(biggest.tall, biggest.wide / shape) * plan.size
  const size = { tall, half: (shape * tall) / 2 }
  const low = tall < size.half * flattest
  const opening = {
    tall: low ? size.half * flattest : tall,
    half: low ? size.half * looser : Math.max(size.half, tall * slimmest),
  }
  const own = ownPlace({ body, lean }, tall)

  const motion = motionOf(beats, second)
  const field = fieldOf(size, ratio)
  const strands = strandsIn(plan, beats, opening, field)
  const { line, weave } = weaverOf(strands, opening, motion, second)
  const yarn = yarnOf(strands, line, plan.colors, plan.seed)
  const held = new Group()
  held.rotation.order = "YXZ"
  let lace: Lace | null = null
  let near: readonly [number, number] | null = null
  if (plan.lace !== null) {
    const skinAt = onSkin(solid, own, upright, pixels)
    const [from, to] = [skinAt(plan.lace.from, 0), skinAt(plan.lace.to, 0.14)]
    if (from !== null && to !== null) {
      lace = laceOf(plan.lace.color, from, to, beats, second)
      held.add(lace.thing)
      near = [from.x + 1.5, from.y]
    }
  }
  const thing = new Group()
  thing.scale.setScalar(unit)
  thing.add(yarn.thing, held)
  const eye = cameraOf(beats, field, near, ratio, unit)

  const [at, turned, angles] = [new Vector3(), new Quaternion(), new Euler(0, 0, 0, "YXZ")]
  const scale = new Vector3(unit, unit, unit)
  const place = new Matrix4()
  function stand(beat: number): Matrix4 {
    const jolt = spring((beat - beats.pull) / second, 3.6, 0.25)
    const away = 1 - smooth(span(beat, beats.through - 1.3 * beats.early, beats.through + 1.2 * beats.late))
    at.set(
      0.3 * Math.sin(beat * 0.35) + 0.25 * jolt,
      0.25 * Math.sin(beat * 0.5) - 2 * away + 0.3 * jolt,
      motion.deep(beat),
    )
    angles.set(0.25 * away, (plan.turn + 8 * away) * radians, 0.22 * away + 0.03 * jolt)
    held.position.copy(at)
    held.rotation.copy(angles)
    return place.compose(at.multiplyScalar(unit), turned.setFromEuler(angles), scale).multiply(own)
  }

  const lamp = (at_: Vector3, wide: number, strength: number, color: string, degrees: number, more: Partial<Lamp>) => ({
    at: at_.multiplyScalar(unit),
    toward: new Vector3(),
    wide: wide * unit,
    power: strength * unit * unit,
    color: new Color(color),
    degrees,
    soft: 0.6,
    near: 20 * unit,
    far: 140 * unit,
    bias: 0.002,
    ...more,
  })
  const key = lamp(new Vector3(-46, 70, 60), 6, 17_500, "rgb(255, 240, 222)", 24, {
    toward: new Vector3(0, 0, -2 * unit),
    far: 220 * unit,
    bias: 0.001,
  })
  const behind = lamp(new Vector3(16, 26, -58), 4, 26_000, "rgb(255, 217, 194)", 26, {})
  const rig: Rig = {
    room,
    strength: (beat) => power * motion.light(beat),
    lamps: (beat) => [
      { ...key, power: key.power * motion.light(beat) },
      { ...behind, power: behind.power * motion.glow(beat) },
    ],
    softness: 6,
    bias: 0.002,
    film: { contrast: 0.3, colour: 1.04, edges: 0.12, grain: 0.02 },
  }

  return {
    thing,
    acting: {
      most: 1,
      under: null,
      leaves: 0,
      ground: dark,
      stops: {},
      rig,
      pose(beat, moment, put) {
        weave(beat)
        yarn.show(spunBy(beat, motion.tight(beat)))
        const now = stand(beat)
        lace?.pose(beat)
        if (moment.when !== "between") put(now, 0)
      },
      eye,
      reach: () => ({
        at: new Vector3(0, 0, -2 * unit),
        radius: Math.max(shaded.least, field.top * shaded.seen) * unit,
      }),
    },
    free() {
      yarn.free()
      lace?.free()
    },
  }
}

function actOf(cropped: Cropped): Act & { readonly free: () => void } {
  const thing = new Group()
  let now: { readonly key: string; readonly set: Set } | null = null
  const drop = () => {
    now?.set.thing.removeFromParent()
    now?.set.free()
    now = null
  }
  return {
    thing,
    lying: null,
    on(shot, film) {
      const key = JSON.stringify([shot.beats, shot.set, film])
      if (now?.key === key) return now.set.acting
      drop()
      const set = setOf(shot, film, cropped)
      thing.add(set.thing)
      now = { key, set }
      return set.acting
    },
    free: drop,
  }
}

export async function threadOf(material: Material, sources: Sources): Promise<Solid> {
  const cropped = await croppedOf(material, sources, shine)
  const { free, ...act } = actOf(cropped)
  return {
    ...cropped.solid,
    act,
    free() {
      free()
      cropped.solid.free()
    },
  }
}
