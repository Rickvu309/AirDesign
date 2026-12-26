import {
  Box3,
  BoxGeometry,
  BufferAttribute,
  Color,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  type PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
} from "three"
import type { Act, Acting } from "./act.js"
import { type Actor, beatsIn, type Film, framesIn, heldAt, ratioOf, type Shot } from "../film.js"
import { type Moment, type Size, type Stage } from "../light/show.js"
import { lightOf } from "../light/daylight.js"
import type { Card } from "../photo/skins.js"
import type { Solid } from "../photo/solid.js"
import { coverOf, type Eye, eyeOf, stepBack } from "../pose/eye.js"
import { clamp, dice, radians, smooth } from "../pose/numbers.js"
import { type Pose, poseOf, opensOnto, standsUp } from "../pose/pose.js"
import { spot } from "../pose/patterns.js"
import { roundSheet } from "../round/stage.js"
import { type Crowd, crowdOf, startsAgain } from "./crowd.js"
import { details } from "./detail.js"
import { groundOf, hangGround, lay as layGround, wallBehind } from "./ground.js"
import { type Side, sideSeen } from "./around.js"
import { type Box, seenBy } from "./seen.js"
import { type Sign, signOf } from "./sign.js"
import { standingLetters } from "./standing.js"
import { type Thing, titleOf } from "./title.js"
import type { Letters } from "../letters/letters.js"

export type Cast = Solid & {
  readonly sides?: readonly Side[]
  readonly whole?: Cast
  readonly wear: readonly Color[]
  readonly play: (seconds: number) => Promise<void>
  readonly rest: () => void
}
export type CastFor = (actor: Actor) => Cast | undefined
export type Hit = { readonly slot: number }

const slabs = 8
const mostSliced = 400
const everywhere = 9
const mostSided = 60
const crowdsHeld = 64
type Held = Crowd & { readonly slot: number; readonly cast: Cast }

type Staged = Pick<Film, "bpm" | "fps" | "shape">

export function openSet(sign: Sign = signOf()) {
  const scene = new Scene()
  const ground = groundOf()
  const edge = new MeshBasicMaterial({ color: new Color(0.6, 0.59, 0.57) })
  const cards = new Map<number, Mesh>()
  const crowds = new Map<string, Held>()
  const standing = new Map<number, { readonly place: Matrix4; readonly box: Box3 }>()
  const face = new PlaneGeometry(2, 2).rotateY(Math.PI / 2)
  const sheet = roundSheet()
  const standsHere = standingLetters()
  scene.add(ground, sign.mesh, standsHere.group, sheet.mesh)
  const place = new Matrix4()
  const shift = new Vector3()
  const shifted = new Matrix4()
  const scale = new Vector3()
  const corner = new Vector3()
  const tint = new Color()
  const flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2)
  const yaw = new Quaternion()
  const up = new Vector3(0, 1, 0)
  const here = spot()
  let shown: Object3D | null = null
  let wide = 1
  const detail = details()
  let picture: Size = { width: 1, height: 1 }
  let letters: Letters | null = null

  function crowdFor(slot: number, id: string, cast: Cast, level: number | "flesh", need: number): Crowd {
    const key = `${slot}|${id}|${level}`
    const found = crowds.get(key)
    if (found !== undefined && found.cast === cast && found.room >= need) return found
    if (found !== undefined) drop(key, found)
    const geometry = level === "flesh" ? face : cast.meshes[Math.min(level, cast.meshes.length - 1)]!
    const { skin, shade } = level === "flesh" && cast.flesh !== null ? cast.flesh : cast
    const made = {
      ...crowdOf(geometry, skin, shade, 2 ** Math.ceil(Math.log2(Math.max(8, need))), startsAgain),
      slot,
      cast,
    }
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

  function around(crowdsOf: readonly Crowd[], sides: readonly Side[], eye: Vector3, colour?: Color) {
    const gone = place.determinant() === 0
    if (!gone) corner.copy(eye).applyMatrix4(shifted.copy(place).invert())
    const { side, turned } = sideSeen(sides, gone ? 0 : Math.atan2(corner.x, corner.z) / radians)
    for (const [at, { place: own }] of sides.entries()) {
      shifted
        .makeRotationY(turned * radians)
        .premultiply(place)
        .multiply(own)
      crowdsOf[at]!.put(shifted, at < side ? everywhere : -everywhere, at > side ? -everywhere : everywhere, colour)
    }
  }

  function act(shot: Shot, actor: Actor, slot: number, cast: Cast, beat: number, ratio: number, eye: Vector3) {
    const pose = poseOf(shot, actor, beat, {
      ratio,
      foot: cast.foot,
      tall: cast.tall,
      high: cast.top - cast.foot,
      fit: cast.fit,
      sheet: cast.sheet,
      letters,
    })
    if (pose.count === 0) return
    const sliced = actor.form === "cuts" && cast.flesh !== null && pose.most <= mostSliced
    const parts = sliced ? pose.most * slabs : pose.most
    const body = sliced ? cast : (cast.whole ?? cast)
    const sunken = cast.world !== null && pose.rise < 0
    const skins: Crowd[] = []
    const skinAt = (level: number) => {
      const found = (skins[level] ??= crowdFor(slot, actor.cast, body, level, parts))
      found.mesh.castShadow = !sunken
      return found
    }
    const sides = sliced || pose.most > mostSided ? [] : (cast.sides ?? [])
    const sided: Crowd[][] = []
    const sidesAt = (level: number) =>
      (sided[level] ??= sides.map(({ cast: own }, at) => crowdFor(slot, `${actor.cast}/${at}`, own, level, parts)))
    const flesh = sliced ? crowdFor(slot, actor.cast, cast, "flesh", parts * 2) : null
    const window = opensOnto(actor)
    const cover = window ? coverOf(shot, ratio, cast.box.max) : 1
    const deep = window ? stepBack(shot, ratio) : 1
    for (let index = 0; index < pose.count; index++) {
      pose.place(index, here)
      wide = Math.max(wide, Math.hypot(here.at.x - actor.x, here.at.y - actor.y, here.at.z * 0.8) + 1.3 * actor.size)
      place.compose(here.at, here.turn, scale.setScalar(here.size))
      const level = detail.of(slot, index, pose.most, place, cast.box)
      if (flesh !== null) slice(actor, cast, pose, skinAt(level), flesh)
      else {
        place.compose(
          here.at,
          here.turn,
          scale.set(
            (here.size * cover) / Math.sqrt(here.tall),
            here.size * here.tall * cover,
            (here.size * pose.swell * deep) / Math.sqrt(here.tall),
          ),
        )
        if (sides.length > 0) around(sidesAt(level), sides, eye, dress(actor, cast, index))
        else
          skinAt(level).put(place, cast.world !== null ? pose.rise : -everywhere, everywhere, dress(actor, cast, index))
      }
    }
    if (cast.world !== null && pose.rise >= 0) {
      const { min, max } = cast.world
      const box = new Box3(min.clone(), max.clone().setY(Math.max(0.02, max.y * smooth(pose.rise * 1.5))))
      standing.set(slot, { place: place.clone(), box })
    }
    if (pose.print && cast.card !== null) lay(slot, actor, cast.card, pose.empty)
  }

  function lay(slot: number, actor: Actor, { surface, width, height }: Card, empty: number) {
    let print = cards.get(slot)
    if (print === undefined) {
      print = new Mesh(new BoxGeometry(1, 1, 0.012))
      const corners = print.geometry.getAttribute("position").count
      print.geometry.setAttribute("gone", new BufferAttribute(new Float32Array(corners), 1))
      print.castShadow = true
      print.receiveShadow = true
      cards.set(slot, print)
      scene.add(print)
    }
    print.visible = true
    print.material = [edge, edge, edge, edge, surface, edge]
    const gone = print.geometry.getAttribute("gone") as BufferAttribute
    if (gone.getX(0) !== Math.fround(empty)) {
      gone.array.fill(empty)
      gone.needsUpdate = true
    }
    print.scale.set(width * actor.size, height * actor.size, actor.size)
    print.quaternion.copy(flat)
    if (actor.form === "world") print.quaternion.premultiply(yaw.setFromAxisAngle(up, actor.turn * radians))
    print.position.set(actor.x, actor.y + 0.004, actor.z ?? 0)
  }

  function between(share: number) {
    for (const crowd of crowds.values()) crowd.between(share)
  }

  function clear() {
    for (const crowd of crowds.values()) crowd.begin()
    for (const print of cards.values()) print.visible = false
    if (shown !== null) shown.visible = false
    standing.clear()
  }

  function pose(shot: Shot, castFor: CastFor, beat: number, ratio: number, moment: Moment, eye: Eye) {
    if (moment.when === "between") {
      between(moment.share)
      return
    }
    clear()
    detail.begin(moment, eye, picture)
    wide = 2.6
    shot.actors.forEach((actor, slot) => {
      const cast = castFor(actor)
      if (cast !== undefined) act(shot, actor, slot, cast, beat, ratio, eye.at)
    })
    for (const crowd of crowds.values()) crowd.end(moment)
  }

  function perform(
    shot: Shot,
    cast: Cast,
    { thing, lying }: Act,
    acting: Acting,
    eye: Eye,
    beat: number,
    moment: Moment,
  ) {
    const [lead] = shot.actors
    if (moment.when === "between") between(moment.share)
    else {
      clear()
      detail.begin(moment, eye, picture)
      if (thing.parent !== scene) scene.add(thing)
      thing.visible = true
      shown = thing
    }
    if (lying !== null && beat < acting.leaves) {
      lying.mesh.updateWorldMatrix(true, false)
      standing.set(0, { place: lying.mesh.matrixWorld.clone(), box: lying.box })
    }
    acting.pose(beat, moment, (at, index) => {
      const crowd = crowdFor(0, lead.cast, cast, detail.of(0, index, acting.most, at, cast.box), acting.most)
      crowd.put(at, -everywhere, everywhere, dress(lead, cast, index))
    })
    if (moment.when !== "between") for (const crowd of crowds.values()) crowd.end(moment)
  }

  function withThing(shot: Shot, at: Vector3, size: number, thing: Cast): Shot {
    const [lead, ...others] = shot.actors
    const turn = (shot.camera.from.az + shot.camera.to.az) / 2
    const off = ((thing.box.min.x + thing.box.max.x) / 2) * thing.fit * size
    const rests = shot.floor && !standsUp(shot)
    const placed = {
      ...lead,
      size,
      x: at.x - off * Math.cos(turn * radians),
      y: at.y - (rests ? 0 : thing.foot * thing.fit * size),
      z: at.z + off * Math.sin(turn * radians),
      turn: lead.turn + turn,
    }
    return { ...shot, actors: [placed, ...others] }
  }

  function stageFor(
    film: Staged,
    asked: Shot,
    castOf: CastFor,
    spoken: Letters | null,
    { width, height }: Size,
  ): Stage {
    const ratio = width / height
    letters = spoken
    picture = { width, height }
    for (const [key, crowd] of crowds) {
      if (crowds.size <= crowdsHeld) break
      drop(key, crowd)
    }
    const cast = castOf(asked.actors[0])
    const wallAt = wallBehind(asked)
    const ownWay = cast?.act !== undefined || cast?.round !== undefined
    const thing: Thing | null =
      cast === undefined || ownWay || asked.actors[0].clone.how !== "one"
        ? null
        : {
            wide: (cast.box.max.x - cast.box.min.x) * cast.fit,
            high: (cast.top - cast.foot) * cast.fit,
            deep: (cast.box.max.z - cast.box.min.z) * cast.fit,
          }
    const title = letters === null || ownWay ? null : titleOf(asked, letters, thing, ratio, wallAt)
    const shot = cast === undefined || !title?.thing ? asked : withThing(asked, title.thing.at, title.thing.size, cast)
    const castFor: CastFor = (actor) => castOf(actor === shot.actors[0] ? asked.actors[0] : actor)
    const [lead] = shot.actors
    const high = cast === undefined ? 1.05 : (cast.top - cast.foot) * cast.fit * lead.size
    const solid = lead.form === "solid" || lead.form === "cuts"
    const front = cast === undefined || !solid ? 0 : cast.fit * lead.size * 0.9
    const half = (lead.form === "solid" ? cast?.whole : undefined)?.box.getSize(new Vector3()).multiplyScalar(front / 2)
    const near = ({ x, z }: Vector3) =>
      half === undefined ? front * (cast?.box.max.z ?? 0) : Math.hypot(x * half.x, z * half.z)
    const beatOf = (frame: number) => clamp(beatsIn(film, frame), 0, shot.beats)
    const heldOf = (frame: number) => heldAt(shot, beatOf(frame))
    const looking = new Vector3()
    let far = 5
    standsHere.stand(null)
    hangGround(ground, shot, wallAt)
    const lit = lightOf(shot, beatOf)
    const { place: worded, ...word } = shot.word
    const titled: Shot = { ...shot, word: { ...word, place: worded === "none" ? worded : "front" } }
    const photos = shot.actors.map((actor) => castFor(actor)?.round)
    const round = photos.some((photo) => photo !== undefined)
      ? sheet.on({ film, shot, photos, ratio: ratioOf(film.shape) }, { width, height })
      : null
    if (round !== null) {
      ground.visible = false
      const frameAt = (beat: number | undefined) => (beat === undefined ? Infinity : Math.round(framesIn(film, beat)))
      const stops = { beats: Infinity, freeze: frameAt(shot.freeze), thaw: frameAt(shot.thaw) }
      return {
        scene,
        ground: shot.ground,
        pose(frame, moment) {
          const slot = round.pose(heldAt(stops, frame))
          if (moment.when === "between") return
          clear()
          for (const crowd of crowds.values()) crowd.end(moment)
          sign.write(titled, letters, beatOf(frame))
          sheet.mesh.visible = true
          shown = sheet.mesh
          standing.set(slot, { place: sheet.mesh.matrixWorld, box: castFor(shot.actors[slot]!)!.box })
        },
        eye: () => round.eye,
        seen(camera, eye) {
          sign.hang(titled, camera, eye, ratio)
        },
        reach: () => ({ at: looking, radius: 1 }),
        ...lit,
      }
    }
    if (cast?.act !== undefined) {
      const { act } = cast
      const acting = act.on(shot, { ratio, bpm: film.bpm, fps: film.fps })
      let at = 0
      if (acting.under === null) ground.visible = false
      else layGround(ground, shot, acting.under)
      return {
        scene,
        ground: acting.ground ?? shot.ground,
        pose(frame, moment) {
          const beat = beatOf(frame)
          if (moment.when !== "between") {
            if (acting.dress === undefined) sign.write(titled, letters, beat)
            else {
              sign.clear()
              acting.dress(beat)
            }
          }
          perform(
            shot,
            cast,
            act,
            acting,
            acting.eye(beat),
            heldAt({ beats: shot.beats, ...(acting.stops ?? shot) }, beat),
            moment,
          )
        },
        eye(frame) {
          at = beatOf(frame)
          return acting.eye(at)
        },
        seen(camera, eye) {
          sign.hang(titled, camera, eye, ratio)
        },
        reach: () => acting.reach(at),
        ...(acting.open !== undefined && { open: (frame: number) => acting.open!(beatOf(frame)) }),
        ...lit,
        ...acting.light,
        ...(acting.window !== undefined && { window: (frame: number) => acting.window!(beatOf(frame)) }),
        ...(acting.samples !== undefined && { samples: acting.samples }),
        ...(acting.rig !== undefined && {
          rig: {
            ...acting.rig,
            strength: (frame: number) => acting.rig!.strength(beatOf(frame)),
            lamps: (frame: number) => acting.rig!.lamps(beatOf(frame)),
          },
        }),
        ...(acting.plain !== undefined && { plain: (frame: number) => acting.plain!(beatOf(frame)) }),
      }
    }
    standsHere.stand(title)
    const eye = (frame: number) => eyeOf(shot, beatOf(frame), ratio, high, near)
    return {
      scene,
      ground: shot.ground,
      pose(frame, moment) {
        if (moment.when !== "between") {
          sign.write(shot, letters, beatOf(frame))
          standsHere.write(shot, beatOf(frame))
        }
        pose(shot, castFor, heldOf(frame), ratio, moment, eye(frame))
      },
      eye,
      seen(camera, eye) {
        looking.copy(eye.look).multiplyScalar(0.5)
        far = eye.focus
        sign.hang(shot, camera, eye, ratio)
      },
      reach: () => ({ at: looking, radius: Math.min(wide, far * 1.5 + 2) * 1.05 }),
      ...lit,
    }
  }

  function boxes(shot: Shot, camera: PerspectiveCamera): (Box | null)[] {
    return shot.actors.map((_, slot) => {
      const seen = seenBy(camera)
      const land = standing.get(slot)
      if (land !== undefined) seen.hold(land.box, land.place)
      for (const { mesh, shows, slot: owner, cast } of crowds.values()) {
        if (land !== undefined || owner !== slot || !mesh.visible || mesh.material === cast.flesh?.skin) continue
        for (let index = 0; index < mesh.count; index += Math.max(1, Math.floor(mesh.count / 120))) {
          if (!shows(index)) continue
          mesh.getMatrixAt(index, place)
          seen.hold(cast.box, place)
        }
      }
      return seen.box()
    })
  }

  const letterBoxes = (camera: PerspectiveCamera) => [...standsHere.seen(camera), ...sign.seen(camera)]

  function pick(camera: PerspectiveCamera, x: number, y: number): Hit | null {
    const caster = new Raycaster()
    caster.setFromCamera(new Vector2(x * 2 - 1, 1 - y * 2), camera)
    const shown = [...crowds.values()].filter(
      ({ mesh, slot, cast }) => mesh.visible && mesh.material !== cast.flesh?.skin && !standing.has(slot),
    )
    const ownerOf = (object: Object3D) => shown.find(({ mesh }) => mesh === object)
    const hit = caster
      .intersectObjects(shown.map(({ mesh }) => mesh))
      .find(({ object, instanceId = 0 }) => ownerOf(object)?.shows(instanceId))
    const owner = hit === undefined ? undefined : ownerOf(hit.object)
    let found: Hit | null = owner === undefined ? null : { slot: owner.slot }
    let nearest = hit?.distance ?? Infinity
    for (const [slot, { place: at, box }] of standing) {
      const met = caster.ray.clone().applyMatrix4(at.clone().invert()).intersectBox(box, corner)
      const far = met === null ? Infinity : met.applyMatrix4(at).distanceTo(caster.ray.origin)
      if (far >= nearest) continue
      nearest = far
      found = { slot }
    }
    return found
  }

  function forget(cast: Cast) {
    cast.act?.thing.removeFromParent()
    const skins = new Set(
      [cast, cast.whole ?? cast, ...(cast.sides ?? []).map((side) => side.cast)].map(({ skin }) => skin),
    )
    for (const [key, crowd] of crowds) if (skins.has(crowd.cast.skin)) drop(key, crowd)
  }

  return { stageFor, boxes, letterBoxes, pick, forget }
}
