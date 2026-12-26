import {
  Color,
  Euler,
  Group,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  OrthographicCamera,
  Quaternion,
  Vector2,
  Vector3,
  WebGLRenderTarget,
} from "three"
import type { Material, Shot } from "../film.js"
import { standingOf } from "../leap/standing.js"
import type { Shine } from "../light/evened.js"
import type { Before, Rig } from "../light/rig.js"
import type { StudioPlan } from "../light/studio.js"
import { type Cropped, croppedOf, ownPlace } from "../photo/cropped.js"
import { frontOf } from "../photo/front.js"
import type { Solid } from "../photo/solid.js"
import type { Sources } from "../photo/sources.js"
import { mix, radians, smooth, span } from "../pose/numbers.js"
import type { Act, Acting } from "../stage/act.js"
import { crowdOf } from "../stage/crowd.js"
import { ballsOf, countsOf, floatOf, spreadOf } from "./balls.js"
import { type Body, cameraOf, fieldOf, viewsOf } from "./camera.js"
import { glassOf } from "./glass.js"
import { beatsOf, planOf } from "./plan.js"

const unit = 0.05
const biggest = { tall: 15, wide: 25 }
const wideLean = 6
const usualLean = -13
const radius = 12
const opens = 0.24
const apart = 1
const whole = 2
const framed = 1.12
const pictureSide = 1024

const shine: Shine = {
  gain: 1.1,
  hold: 0.6,
  colour: 1.3,
  glow: 0.03,
  leak: 0.5,
  roughness: 0.3,
  specularIntensity: 0.5,
  clearcoat: 0.7,
  clearcoatRoughness: 0.06,
  behind: { from: [0.688, 0.688, -0.688], color: [0.3, 0.19, 0.2], even: 0.2 },
}

const hex = (color: Color) => color.getStyle()

function roomIn({ deep, mid, pale }: Readonly<Record<"deep" | "mid" | "pale", Color>>): StudioPlan {
  const white = new Color("white")
  return {
    zenith: 0.7,
    horizon: 0.7,
    ground: 0.7,
    colors: {
      zenith: hex(pale.clone().lerp(white, 0.4)),
      horizon: hex(mid.clone().lerp(pale, 0.35)),
      ground: hex(deep.clone().lerp(mid, 0.3)),
    },
    cards: [
      { az: -38, el: 48, wide: 30, high: 30, power: 9, soft: 0.2 },
      { az: 150, el: 30, wide: 60, high: 60, power: 4, color: hex(pale.clone().lerp(white, 0.4)), soft: 0.5 },
    ],
  }
}

const targetOf = (width: number, height: number, samples: number) =>
  new WebGLRenderTarget(width, height, {
    type: HalfFloatType,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    samples,
  })

type Stage = { readonly ratio: number; readonly bpm: number }
type Set = { readonly acting: Acting; readonly thing: Group; readonly free: () => void }

function setOf(shot: Shot, { ratio, bpm }: Stage, { pixels, upright, solid }: Cropped): Set {
  const plan = planOf(shot)
  const beats = beatsOf(shot)
  const { burst, come, last, early } = beats
  const second = bpm / 60
  const { body: stood } = standingOf(pixels, pixels, upright.lean)
  const shape = (stood.right - stood.left) / (stood.high - stood.low)
  const tall = Math.min(biggest.tall, biggest.wide / shape) * plan.size
  const body: Body = { tall, half: (shape * tall) / 2 }
  const large = Math.max(body.half, tall / 2)
  const lean = (plan.lean ?? (shape > 1 ? wideLean : usualLean)) * radians
  const own = ownPlace({ body: stood, lean: upright.lean }, tall)
  const field = fieldOf(body, ratio)
  const steady = fieldOf(body, Math.round(ratio * 20) / 20)
  const views = viewsOf(beats, field)
  const balls = ballsOf(plan, beats, body, steady, frontOf(solid.meshes[0]!, own, body))
  const float = floatOf(balls, beats, body, field, plan, second)
  const shown = spreadOf(field, body)
  const glass = glassOf(plan, new Vector2((52 * shown.x) / 19, (30 * shown.y) / 14), unit, countsOf(balls))
  const { uniforms } = glass

  const twin = crowdOf(solid.meshes[0]!, solid.skin, solid.shade, 1)
  twin.begin()
  twin.put(own, -whole, whole)
  twin.end({ when: "alone" })
  twin.mesh.layers.set(apart)
  const thing = new Group()
  thing.scale.setScalar(unit)
  thing.add(glass.far, glass.drop, ...glass.balls, twin.mesh)

  const edge = large * framed * unit
  const front = new OrthographicCamera(-edge, edge, edge, -edge, unit, 200 * unit)
  front.layers.set(apart)
  front.position.z = 80 * unit
  front.updateMatrixWorld()
  let back = targetOf(1, 1, 0)
  const picture = targetOf(pictureSide, pictureSide, 4)

  const held = { at: new Vector3(), angles: new Euler(0, 0, 0, "ZYX"), lean }
  const place = new Matrix4()
  const [turned, moved, scale] = [new Quaternion(), new Vector3(), new Vector3(unit, unit, unit)]
  function stand(beat: number): Matrix4 {
    const since = Math.max(0, beat - burst)
    const seen = beat >= burst
    held.at.set(
      0.25 * Math.sin(beat * 0.5),
      0.3 * Math.sin(beat * 0.62 + 1) + (seen ? 0.9 * Math.exp(-since * 1.5) * Math.sin(since * 5) : 0),
      0,
    )
    held.angles.set(
      0,
      (plan.turn - 9 * smooth(span(beat, burst, last + 2))) * radians,
      lean *
        (seen
          ? 1.25 - 0.45 * smooth(span(beat, burst, last)) + 0.5 * Math.exp(-since * 1.3) * Math.sin(since * 4)
          : 0.5 + 0.25 * Math.sin(beat * 0.7)),
    )
    return place
      .compose(moved.copy(held.at).multiplyScalar(unit), turned.setFromEuler(held.angles), scale)
      .multiply(own)
  }

  let holds = false
  function swell(beat: number) {
    const at = views.dropAt(beat)
    const { drop } = plan
    const since = (beat - burst) / second
    holds = beat > come && since < opens
    const wobble = 0.045 * Math.sin(beat * 3.1) + 0.05 * Math.exp(-Math.max(0, beat - come) * 0.8)
    const grown = 1 + 0.06 * smooth(span(beat, burst - 0.35 * early, burst))
    uniforms.at.value.set(at.x, at.y, at.z)
    uniforms.rad.value.set(drop * (1 + wobble) * grown, drop * (1 - wobble) * grown, drop * grown)
    const lens = 1.5 * drop
    const share = mix(0.8, 0.84, smooth(span(beat, burst - 1.3 * early, burst - 0.3 * early)))
    const fits = Math.min(
      drop / Math.sqrt(Math.max(at.far * at.far - drop * drop, 1)),
      (field.down * large * 2) / tall,
      (field.across * large) / body.half,
    )
    uniforms.zoom.value = lens / (fits * share * Math.max(at.far - lens, 1.4) * 40 * framed)
    uniforms.hole.value = since <= 0 ? -1 : Math.PI * (since / opens) ** 0.9
    const { y } = views.eyeAt(beat)
    uniforms.aim.value.set(at.x / Math.max(at.far, 1), (at.y - y) / Math.max(at.far, 1))
    return at
  }

  function before({ renderer, scene, camera, width, height }: Before): boolean {
    const [wide, high] = [Math.ceil(width / 2), Math.ceil(height / 2)]
    if (back.width !== wide || back.height !== high) {
      back.dispose()
      back = targetOf(wide, high, 0)
    }
    uniforms.back.value = uniforms.thing.value = null
    renderer.setClearColor(0, 0)
    const glassy = [glass.drop, ...glass.balls]
    for (const mesh of glassy) mesh.visible = false
    if (holds) {
      renderer.setRenderTarget(picture)
      renderer.render(scene, front)
    }
    renderer.setRenderTarget(back)
    renderer.render(scene, camera)
    for (const mesh of glassy) mesh.visible = true
    glass.drop.visible = holds
    uniforms.cam.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    uniforms.back.value = back.texture
    uniforms.thing.value = picture.texture
    return true
  }

  const rig: Rig = {
    room: roomIn(plan),
    strength: () => 1,
    lamps: () => [],
    before,
    softness: 6,
    bias: 0.002,
    film: { contrast: 0.3, colour: 1.04, edges: 0.05, grain: 0.02 },
  }

  return {
    thing,
    acting: {
      most: 1,
      under: null,
      leaves: 0,
      ground: hex(plan.deep),
      stops: {},
      rig,
      pose(beat, moment, put) {
        const now = stand(beat)
        float(glass.balls, beat, held, swell(beat))
        if (moment.when !== "between" && beat >= burst) put(now, 0)
      },
      eye: cameraOf(beats, views, plan.drop, ratio, unit),
      reach: () => ({ at: new Vector3(), radius: Math.max(radius, large * 1.3) * unit }),
    },
    free() {
      glass.free()
      twin.free()
      back.dispose()
      picture.dispose()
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

export async function bubblesOf(material: Material, sources: Sources): Promise<Solid> {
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
