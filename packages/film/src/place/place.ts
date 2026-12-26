import {
  CanvasTexture,
  Color,
  DataTexture,
  Group,
  LinearFilter,
  Mesh,
  MirroredRepeatWrapping,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
} from "three"
import { heldAt, type Material } from "../film.js"
import { pixelsIn } from "../photo/picture.js"
import { type Solid, solidOf } from "../photo/solid.js"
import { allOf, type Sources, wholeOf } from "../photo/sources.js"
import { textureOf } from "../photo/skins.js"
import type { Act } from "../stage/act.js"
import type { Air } from "../light/air.js"
import { airOf } from "./air.js"
import { averageOf, groundAt } from "./colours.js"
import { type Dust, dustOf } from "./dust.js"
import { fallenAt, placedAt, liftedBy, standing as still, turnedAt } from "./fall.js"
import { exposedAt, focusedAt, hunted, heldBy } from "./hand.js"
import { behindOf } from "./filled.js"
import { type Depths, depthsIn } from "./depth.js"
import { type Sight, sightAt } from "./flight.js"
import { bordered, levelAround, sheetOf } from "./land.js"
import { type Plan, planOf, type Props } from "./plan.js"
import { postOf } from "./post.js"
import { type Standing, standAt } from "./standing.js"
import { radians } from "../pose/numbers.js"
import { eyeMoved, groundSkin, heavenSkin, sunPower } from "./surface.js"

const sharpest = 3072
const smallest = 384
const airPixels = 256
const heaven = 0.9
const nearGround = 0.6
const settling = 0.02
const reachAround = 1.6
const calmLens = 0.2
const phoneLens = 0.8
const dustPale = 0.35
const mostAway = 6

export type Place = { readonly photo: Material; readonly props: Props }

const sized = ({ width, height }: ImageBitmap, long: number) => {
  const scale = Math.min(1, long / Math.max(width, height))
  return [Math.round(width * scale), Math.round(height * scale)] as const
}

function drawn(photo: ImageBitmap): CanvasTexture<OffscreenCanvas> {
  const canvas = new OffscreenCanvas(...sized(photo, sharpest))
  const pen = canvas.getContext("2d")!
  pen.imageSmoothingQuality = "high"
  pen.drawImage(photo, 0, 0, canvas.width, canvas.height)
  const texture = textureOf(canvas)
  texture.wrapS = texture.wrapT = MirroredRepeatWrapping
  texture.anisotropy = 16
  return texture
}

function upright(data: Uint8ClampedArray, wide: number, high: number): Uint8Array {
  const turned = new Uint8Array(data.length)
  for (let row = 0; row < high; row++)
    turned.set(data.subarray(row * wide * 4, (row + 1) * wide * 4), (high - 1 - row) * wide * 4)
  return turned
}

function pictured(data: Uint8ClampedArray, wide: number, high: number): DataTexture {
  const texture = new DataTexture(upright(data, wide, high), wide, high)
  texture.magFilter = LinearFilter
  texture.minFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

function coarse({ wide, high, far }: Depths): Pick<Depths, "wide" | "high" | "far"> {
  const step = Math.max(1, Math.round(Math.max(wide, high) / smallest))
  const [w, h] = [Math.floor(wide / step), Math.floor(high / step)]
  return {
    wide: w,
    high: h,
    far: Float32Array.from({ length: w * h }, (_, at) => {
      const row = Math.floor(at / w) * step + (step >> 1)
      return far[row * wide + (at % w) * step + (step >> 1)]!
    }),
  }
}

const greyed = ({ lit }: Depths): Uint8ClampedArray =>
  Uint8ClampedArray.from({ length: lit.length * 4 }, (_, at) => (at % 4 === 3 ? 255 : lit[at >> 2]! * 255))

type Land = {
  readonly thing: Group
  readonly moved: { value: number }
  readonly lifted: { value: Vector3 }
  readonly passing: (near: boolean) => void
  readonly free: () => void
}

type Product = { readonly standing: Standing; readonly glow: Color; readonly thin: boolean }

function landOf(photo: ImageBitmap, depths: Depths, plan: Plan, { standing, glow, thin }: Product): Land {
  const ratio = photo.width / photo.height
  const small = coarse(depths)
  const hidden = behindOf(small, pixelsIn(photo, small.wide, small.high).data)
  const maps = {
    photo: drawn(photo),
    hidden: pictured(hidden.colours, small.wide, small.high),
    lit: pictured(greyed(depths), depths.wide, depths.high),
  }
  maps.hidden.colorSpace = SRGBColorSpace
  const moved = { value: 0 }
  const lifted = { value: new Vector3() }
  const lit = { plan, maps, footing: standing, ratio, thin, moved, lifted, glow }
  const far = levelAround(depths, plan, plan.spot, plan.tall * reachAround)
  const sky = new Mesh(new SphereGeometry(plan.far * heaven, 48, 32), heavenSkin(plan, maps.photo, ratio))
  sky.renderOrder = -1
  const front = new Mesh(sheetOf(bordered({ ...depths, far }, plan, plan.spot.y), plan, true), groundSkin("photo", lit))
  const behind = new Mesh(sheetOf({ ...small, far: hidden.far }, plan, false), groundSkin("hidden", lit))
  const post = postOf(plan, maps.photo)
  const all = [sky, front, behind, ...(post === null ? [] : [post])]
  for (const each of all) each.frustumCulled = false
  behind.renderOrder = 1
  front.receiveShadow = behind.receiveShadow = true
  return {
    thing: new Group().add(...all),
    moved,
    lifted,
    passing(near) {
      if (post !== null) post.visible = near
    },
    free() {
      for (const { geometry, material } of all) {
        geometry.dispose()
        material.dispose()
      }
      for (const map of Object.values(maps)) map.dispose()
    },
  }
}

type Playing = {
  readonly land: Land
  readonly plan: Plan
  readonly standing: Standing
  readonly dust: Dust
  readonly air: Air
}

function actOf({ land, plan, standing, dust, air }: Playing): Act {
  const { spot, tall, sun, views, metre, lands, hand, turns } = plan
  const { place, half, along } = standing
  const size = Math.max(tall, half * 2) * reachAround
  const chest = spot.clone().setY(spot.y + tall / 2)
  const upwards = new Vector3(0, 1, 0)
  const focusIn = ({ eye, look }: Pick<Sight, "eye" | "look">, on: Vector3) =>
    Math.max(nearGround, on.clone().sub(eye).dot(look.clone().sub(eye).normalize()))
  return {
    thing: land.thing,
    lying: null,
    on(shot, { ratio, bpm }) {
      const second = bpm / 60
      const sinceLanding = (beat: number) => (lands === null ? Infinity : (beat - lands) / second)
      const seenAt = (beat: number) => sightAt(views, heldAt(shot, beat) / shot.beats)
      const fallen = (beat: number) => {
        const falling = lands === null ? still : fallenAt(sinceLanding(beat), metre, tall)
        return turns === null ? falling : { ...falling, turn: falling.turn + turnedAt(beat, turns) }
      }
      return {
        most: 1,
        under: null,
        leaves: 0,
        pose(beat, moment, put) {
          const falling = fallen(beat)
          land.lifted.value.copy(liftedBy(sun.toward, falling))
          dust.at(sinceLanding(beat))
          land.passing(beat < (lands ?? shot.beats / 2))
          if (moment.when !== "between") put(placedAt(place, spot, along, sun.toward, falling), 0)
        },
        eye(beat) {
          const seen = seenAt(beat)
          const since = sinceLanding(heldAt(shot, beat))
          const time = beat / second
          const speed = seen.eye.distanceTo(seenAt(beat - second * 0.1).eye) / metre / 0.1
          const { eye, look, up } =
            hand > 0 ? heldBy(seen, metre, { time, since, speed, much: hand }) : { ...seen, up: upwards }
          land.moved.value = eyeMoved(seen.eye, tall * settling * 20)
          const onProduct = focusIn({ eye, look }, chest)
          return {
            at: eye,
            look,
            up,
            degrees: (2 * Math.atan(18 / seen.mm / ratio)) / radians,
            focus: hand > 0 ? focusedAt(Math.max(nearGround, eye.distanceTo(look)), onProduct, since) : onProduct,
            step: 1,
            lens: calmLens + phoneLens * hand * hunted(since),
            exposure: exposedAt(time, since, hand),
          }
        },
        reach(beat) {
          const away = liftedBy(sun.toward, fallen(heldAt(shot, beat))).clampLength(0, tall * mostAway)
          const at = spot.clone().addScaledVector(away, 0.5)
          return { at: at.setY(at.y + tall * 0.42), radius: size + away.length() / 2 }
        },
        light: {
          lamp: { toward: () => sun.toward, wide: sun.wide, power: sunPower(plan), tint: sun.tint },
          sky: 1,
          window: () => ({ open: 0, at: 0 }),
          air,
          farthest: plan.far,
        },
      }
    },
  }
}

export async function placeOf(material: Material, sources: Sources, { photo: from, props }: Place): Promise<Solid> {
  const { depth } = from.made ?? {}
  if (depth === undefined) throw new Error("nobody has read how deep this place is")
  const { cut } = material.made ?? {}
  const solid = await solidOf(material, sources, "alone")
  try {
    const [photo, near, own] = await allOf<readonly [ImageBitmap, ImageBitmap, ImageBitmap]>(
      [
        wholeOf(from, sources),
        sources.image(depth),
        cut === undefined ? wholeOf(material, sources) : sources.image(cut),
      ],
      (each) => each.close(),
    )
    const plan = planOf(props)
    const depths = depthsIn(pixelsIn(near, near.width, near.height), plan)
    const standing = standAt(solid, plan.spot, plan.views.at(-1)!.eye, plan.tall)
    const small = pixelsIn(photo, ...sized(photo, airPixels))
    const glow = averageOf(pixelsIn(own, ...sized(own, airPixels)))
    const land = landOf(photo, depths, plan, { standing, glow, thin: solid.form === "flat" })
    const dust = dustOf(plan.spot, standing.half, plan.metre, groundAt(small, plan).lerp(new Color(1, 1, 1), dustPale))
    land.thing.add(dust.thing)
    const air = airOf(small, plan)
    for (const picture of [photo, near, own]) picture.close()
    return {
      ...solid,
      act: actOf({ land, plan, standing, dust, air }),
      free() {
        land.free()
        dust.free()
        air.texture.dispose()
        solid.free()
      },
    }
  } catch (error) {
    solid.free()
    throw error
  }
}
