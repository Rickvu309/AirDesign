import {
  BoxGeometry,
  Color,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  type PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
} from "three"
import { type Actor, beatsIn, type Film, type Material, type Shot } from "../film.js"
import { type Moment, type Size, smallPicture, type Stage } from "../light/show.js"
import { aim } from "../light/studio.js"
import type { Solid } from "../photo/solid.js"
import { eyeOf } from "../pose/eye.js"
import { clamp, dice, mix, radians } from "../pose/numbers.js"
import { type Pose, poseOf, standsUp } from "../pose/pose.js"
import { spot } from "../pose/patterns.js"
import { type Crowd, crowdOf } from "./crowd.js"
import { groundOf } from "./ground.js"
import { signOf } from "./sign.js"

export type Cast = Solid & { readonly wear: readonly Color[] }
export type Box = { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
export type Hit = { readonly slot: number; readonly index: number }

const slabs = 8
const mostSliced = 400
const everywhere = 9
const crowdsHeld = 32
const levels = [6, 60, 1500]
const card = 2.3

const levelFor = (count: number, fine: boolean) => {
  const found = levels.findIndex((most) => count <= most)
  return Math.max(fine ? 0 : 1, found < 0 ? levels.length : found)
}

type Held = Crowd & { readonly slot: number; readonly cast: Cast }

type Staged = Pick<Film, "bpm" | "fps" | "material">

export function openSet(castIn: (material: Material) => Cast | undefined) {
  const scene = new Scene()
  const ground = groundOf()
  const sign = signOf()
  const edge = new MeshBasicMaterial({ color: new Color(0.6, 0.59, 0.57) })
  const cards = new Map<number, Mesh>()
  const crowds = new Map<string, Held>()
  const face = new PlaneGeometry(2, 2).rotateY(Math.PI / 2)
  scene.add(ground, sign.mesh)
  const place = new Matrix4()
  const shift = new Vector3()
  const scale = new Vector3()
  const corner = new Vector3()
  const tint = new Color()
  const flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2)
  const here = spot()
  let wide = 1
  let fine = true
  let materials: readonly Material[] = []

  const castOf = (id: string) => {
    const material = materials.find((each) => each.id === id)
    return material && castIn(material)
  }

  function crowdFor(slot: number, id: string, cast: Cast, level: number | "flesh", need: number): Crowd {
    const key = `${slot}|${id}|${level}`
    const found = crowds.get(key)
    if (found !== undefined && found.cast === cast && found.room >= need) return found
    if (found !== undefined) drop(key, found)
    const [geometry, surface, shade] =
      level === "flesh" ? [face, cast.flesh, cast.fleshShade] : [cast.meshes[level]!, cast.skin, cast.skinShade]
    const made = { ...crowdOf(geometry, surface, shade, 2 ** Math.ceil(Math.log2(Math.max(8, need)))), slot, cast }
    crowds.set(key, made)
    scene.add(made.mesh)
    return made
  }

  function drop(key: string, crowd: Held) {
    scene.remove(crowd.mesh)
    crowd.free()
    crowds.delete(key)
  }

  function slice(actor: Actor, cast: Cast, pose: Pose, skin: Crowd, flesh: Crowd) {
    const from = cast.box.min.x
    const each = (cast.box.max.x - from) / slabs
    for (let slab = 0; slab < slabs; slab++) {
      const out = (slab - (slabs - 1) / 2) * each * pose.spread * 0.9 * here.size
      shift.set(out, 0, 0).applyQuaternion(here.turn).add(here.at)
      place.compose(shift, here.turn, scale.setScalar(here.size))
      const near = slab === 0 ? -everywhere : from + slab * each
      const far = slab === slabs - 1 ? everywhere : from + (slab + 1) * each
      skin.put(place, near, far)
      if (actor.move.amount === 0) continue
      if (slab > 0) flesh.put(place, near, 0)
      if (slab < slabs - 1) flesh.put(place, far, 0)
    }
  }

  function dress({ clone }: Actor, { wear }: Cast, index: number): Color | undefined {
    if (index === 0 || wear.length === 0 || dice(index, 21) >= clone.dress) return undefined
    return tint.copy(wear[Math.floor(dice(index, 22) * wear.length)]!)
  }

  function act(shot: Shot, actor: Actor, slot: number, beat: number, ratio: number) {
    const cast = castOf(actor.cast)
    if (cast === undefined) return
    const pose = poseOf(shot, actor, beat, {
      ratio,
      foot: cast.foot,
      tall: cast.tall,
      high: cast.top - cast.foot,
      fit: cast.fit,
    })
    if (pose.count === 0) return
    const sliced = actor.form === "cuts" && pose.most <= mostSliced
    const parts = sliced ? pose.most * slabs : pose.most
    const skin = crowdFor(slot, actor.cast, cast, levelFor(sliced ? pose.count * 3 : pose.count, fine), parts)
    const flesh = sliced ? crowdFor(slot, actor.cast, cast, "flesh", parts * 2) : null
    for (let index = 0; index < pose.count; index++) {
      pose.place(index, here)
      wide = Math.max(wide, Math.hypot(here.at.x - actor.x, here.at.y - actor.y, here.at.z * 0.8) + 1.3 * actor.size)
      if (flesh !== null) slice(actor, cast, pose, skin, flesh)
      else {
        place.compose(
          here.at,
          here.turn,
          scale.set(
            here.size / Math.sqrt(here.tall),
            here.size * here.tall,
            (here.size * pose.swell) / Math.sqrt(here.tall),
          ),
        )
        skin.put(place, -everywhere, everywhere, dress(actor, cast, index))
      }
    }
    if (pose.print) lay(slot, actor, cast, pose.empty)
  }

  function lay(slot: number, actor: Actor, cast: Cast, empty: number) {
    let print = cards.get(slot)
    if (print === undefined) {
      print = new Mesh(new BoxGeometry(card, card, 0.012))
      print.castShadow = true
      print.receiveShadow = true
      print.quaternion.copy(flat)
      cards.set(slot, print)
      scene.add(print)
    }
    print.visible = true
    print.material = [edge, edge, edge, edge, cast.print, edge]
    cast.gone.value = empty
    print.scale.setScalar(actor.size)
    print.position.set(actor.x, actor.y + 0.004, actor.z ?? 0)
  }

  function pose(shot: Shot, beat: number, ratio: number, moment: Moment) {
    if (moment.when === "between") {
      for (const crowd of crowds.values()) crowd.between(moment.share)
      return
    }
    for (const crowd of crowds.values()) crowd.begin()
    for (const print of cards.values()) print.visible = false
    wide = 2.6
    shot.actors.forEach((actor, slot) => {
      act(shot, actor, slot, beat, ratio)
    })
    for (const crowd of crowds.values()) crowd.end(moment)
  }

  function hangGround({ actors: [lead], camera: { from, to }, light, floor, ground: colour }: Shot, up: boolean) {
    ground.visible = floor
    ground.material.color.set(colour).multiplyScalar(0.12)
    ground.material.opacity = mix(0.5, 0.72, light.hard)
    const az = ((from.az + to.az) / 2) * radians
    const { how } = lead.clone
    const off =
      how === "one"
        ? 1.17 * lead.size
        : how === "word"
          ? 0.5
          : how === "swarm"
            ? 7
            : how === "sphere" || how === "spiral"
              ? 3.4
              : 0.62
    ground.rotation.set(up ? 0 : -Math.PI / 2, up ? az : 0, 0)
    ground.position.set(up ? -Math.sin(az) * off : 0, 0, up ? -Math.cos(az) * off : 0)
  }

  function stageFor(film: Staged, shot: Shot, { width, height }: Size): Stage {
    const ratio = width / height
    fine = height > smallPicture
    materials = film.material
    for (const [key, crowd] of crowds) {
      if (crowds.size <= crowdsHeld) break
      drop(key, crowd)
    }
    const [lead] = shot.actors
    const cast = castOf(lead.cast)
    const high = cast === undefined ? 1.05 : (cast.top - cast.foot) * cast.fit * lead.size
    const beatOf = (frame: number) => clamp(beatsIn(film, frame), 0, shot.beats)
    const heldOf = (frame: number) => Math.min(beatOf(frame), shot.freeze ?? shot.beats)
    const looking = new Vector3()
    let far = 5
    hangGround(shot, standsUp(shot))
    return {
      scene,
      ground: shot.ground,
      pose(frame, moment) {
        if (moment.when !== "between") sign.write(shot, beatOf(frame))
        pose(shot, heldOf(frame), ratio, moment)
      },
      eye: (frame) => eyeOf(shot, beatOf(frame), ratio, high),
      seen(camera, eye) {
        looking.copy(eye.look).multiplyScalar(0.5)
        far = eye.focus
        sign.hang(shot, camera, eye.focus, eye.step, ratio)
      },
      reach: () => ({ at: looking, radius: Math.min(wide, far * 1.5 + 2) * 1.05 }),
      lamp: { toward: aim(shot.light.az, shot.light.el), wide: mix(0.24, 0.03, shot.light.hard) },
    }
  }

  function boxes(shot: Shot, camera: PerspectiveCamera): (Box | null)[] {
    return shot.actors.map((_, slot) => {
      const low = new Vector2(Infinity, Infinity)
      const top = new Vector2(-Infinity, -Infinity)
      for (const { mesh, slot: owner, cast } of crowds.values()) {
        if (owner !== slot || !mesh.visible || mesh.material === cast.flesh) continue
        for (let index = 0; index < mesh.count; index += Math.max(1, Math.floor(mesh.count / 120))) {
          mesh.getMatrixAt(index, place)
          for (let at = 0; at < 8; at++) {
            const { min, max } = cast.box
            corner.set(at & 1 ? max.x : min.x, at & 2 ? max.y : min.y, at & 4 ? max.z : min.z)
            corner.applyMatrix4(place).project(camera)
            if (corner.z > 1) continue
            low.min(new Vector2(corner.x, corner.y))
            top.max(new Vector2(corner.x, corner.y))
          }
        }
      }
      if (top.x < low.x) return null
      return { x: (low.x + 1) / 2, y: (1 - top.y) / 2, width: (top.x - low.x) / 2, height: (top.y - low.y) / 2 }
    })
  }

  function pick(camera: PerspectiveCamera, x: number, y: number): Hit | null {
    const ray = new Raycaster()
    ray.setFromCamera(new Vector2(x * 2 - 1, 1 - y * 2), camera)
    const shown = [...crowds.values()].filter(({ mesh, cast }) => mesh.visible && mesh.material !== cast.flesh)
    const [hit] = ray.intersectObjects(shown.map(({ mesh }) => mesh))
    const owner = shown.find(({ mesh }) => mesh === hit?.object)
    return owner === undefined ? null : { slot: owner.slot, index: hit?.instanceId ?? 0 }
  }

  return { stageFor, boxes, pick }
}
