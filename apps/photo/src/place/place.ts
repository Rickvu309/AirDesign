import { fineDepth, finer } from "./edges.ts"
import { type Kinds, openSky } from "./kinds.ts"
import { compass, type Light, sunAt } from "./light.ts"
import { monumentOf, settled } from "./monument.ts"
import { keysOf, type Move, type Standing } from "./moves.ts"
import type { Reading } from "./read.ts"
import { type Shade, shadeOf } from "./shade.ts"
import { scaleOf, type Space, spaceOf } from "./space.ts"
import { degrees, type Floor, floorOf, type Spot, spotsOf, type Thing } from "./spots.ts"
import { sunSeen } from "./sun.ts"
import { type Reason, type Size, whyNoSpot, whyNotHere } from "./verdict.ts"
import { filmWide, smearedOf, viewOf } from "./view.ts"

export type PlaceAsk = {
  readonly thing: Thing
  readonly size: Size
  readonly move: Move
  readonly ratio: number
  readonly sun?: Sun | undefined
}
export type Sun = "soft" | readonly [turn: number, high: number]
export type Props = Readonly<Record<string, string | number>>
export type Placed =
  | {
      readonly works: true
      readonly props: Props
      readonly depth: { readonly rgb: Uint8Array; readonly width: number; readonly height: number }
    }
  | { readonly works: false; readonly why: Reason; readonly instead: Size | null }

const surely = 0.75
const horizon = 300
const nearest = 0.3
const steepest = 0.7
const lowly = 0.1
const mostGrown = 3.2
const peopleFill = 0.004
const ways = ["right", "left", "above", "below", "back", "ahead"] as const

type Lit = Light & { readonly trusted: boolean }

function sunIn(space: Space, { rgb, light }: Reading, sky: Uint8Array, told: Sun | undefined): Lit {
  if (told === "soft") return { ...light, trusted: false }
  if (told !== undefined) return { ...light, sun: sunAt(told), hard: Math.max(3, light.hard), trusted: true }
  const seen = sunSeen(space, rgb, sky)
  const against = seen !== undefined && light.sure > 0.6 && seen[0] * light.sun[0] + seen[2] * light.sun[2] < 0
  if (seen !== undefined && !against && light.hard > 0.8)
    return { ...light, sun: seen, hard: Math.max(3, light.hard), trusted: true }
  return { ...light, trusted: light.sure >= surely && !against }
}

function levelled(space: Space, floor: Floor, { ground, alive }: Kinds, { spot, tall }: Standing) {
  const low = (each: number) => space.at[each * 3 + 1]! - spot.at[1] < tall * lowly
  const brush = (each: number) => {
    const up = Math.max(1, Math.round((space.focal * tall * lowly * 2) / space.far[each]!)) * space.wide
    const rises = each >= up && !low(each - up) && space.far[each - up]! < space.far[each]! * 1.15
    return low(each) && space.at[each * 3 + 1]! - spot.at[1] > -tall * lowly && !rises && alive[each]! < 0.3
  }
  const reach = Math.max(0.6, tall * 2.6)
  const mask = new Uint8Array(floor.mask)
  const far = space.far.map((own, each) => {
    const [x, y, z] = [space.at[each * 3]!, space.at[each * 3 + 1]!, space.at[each * 3 + 2]!]
    const share = spot.at[1] / y
    const off = Math.hypot(x * share - spot.at[0], z * share - spot.at[2])
    const flat = floor.mask[each] === 1 || ground[each]! > 0.5 || brush(each)
    if (!flat || y > -0.01 || off > reach || Math.abs(Math.log(share)) > steepest) return own
    mask[each] = 1
    return own * share ** Math.min(1, (reach - off) / reach / 0.3)
  })
  return { mask, far }
}

function depthPicture(far: Float32Array, lit: Float32Array, { wide, high }: Reading) {
  const [width, height] = [wide * finer, high * finer]
  const rgb = new Uint8Array(far.length * 3)
  for (const [at, metres] of far.entries()) {
    const share = 1 - Math.min(1, Math.max(0, Math.log(metres / nearest) / Math.log(horizon / nearest)))
    const step = Math.round(share * 65_535)
    const own = Math.floor(at / width / finer) * wide + Math.floor((at % width) / finer)
    rgb.set([step >> 8, step & 255, Math.round(lit[own]! * 255)], at * 3)
  }
  return { rgb, width, height }
}

const written = (values: readonly number[], digits = 3) =>
  values.map((value) => Number(value.toFixed(digits))).join(" ")
const rounded = (value: number, digits = 3) => Number(value.toFixed(digits))

function lightProps(shade: Shade, light: Light, spot: Spot): Props {
  const shadow = shade.white * shade.dark
  const inSun = shade.dark < 0.93 && (!shade.found || spot.lit > 0.5)
  const [red, , blue] = light.tint
  return {
    sun: written(compass(light.sun), 1),
    soft: shade.hard > 3 ? 0.012 : shade.hard > 1 ? 0.04 : 0.09,
    tint: written([Math.min(1.25, red ** 0.4), 1, Math.max(0.6, blue ** 0.4)]),
    sunlight: inSun ? rounded(shade.white - shadow) : 0,
    skylight: rounded(shadow),
    shade: written([...shade.tone, shade.cool]),
    ...Object.fromEntries(ways.map((way, at) => [way, written(light.around[at]!)])),
  }
}

export function placedIn(reading: Reading, photoWide: number, { thing, size, move, ratio, sun }: PlaceAsk): Placed {
  const { wide, high, camera, kinds, depth } = reading
  const least = [...depth].sort((one, other) => one - other)[Math.floor(depth.length * 0.02)]! * 0.5
  const atScale = (scale: number) =>
    spaceOf({ wide, high, far: depth.map((value) => Math.min(horizon, Math.max(least, value) * scale)) }, camera)
  const { scale, on } = scaleOf(atScale(1), kinds)
  const sky = openSky(kinds.sky, wide)
  const standing = atScale(scale)
  const space = { ...standing, far: standing.far.map((far, at) => (sky[at] === 1 ? horizon : far)) }
  const firm = kinds.ground.map((ground, at) =>
    ground + (thing.table ? kinds.table[at]! : 0) > Math.max(kinds.water[at]! * 1.2, kinds.alive[at]!, 0.3) ? 1 : 0,
  )
  const [level, floor] = [floorOf(space), floorOf(space, Uint8Array.from(firm))]
  const light = sunIn(space, reading, sky, sun)
  const read = shadeOf(space, floor, reading.rgb, light)
  const shade = light.trusted ? read : { ...read, dark: Math.max(read.dark, 0.95), hard: Math.min(read.hard, 0.3) }
  const asked = { photoWide, ratio, kinds }

  const big = monumentOf(space, floor, thing, kinds.sky, ratio)
  const real =
    size === "monument"
      ? undefined
      : spotsOf(space, floor, thing, { lit: shade.lit, table: kinds.table })
          .map((spot) => ({ spot, view: viewOf(space, spot, thing, asked) }))
          .sort(
            (one, other) => other.spot.score * Math.exp(-other.view.cost) - one.spot.score * Math.exp(-one.view.cost),
          )[0]
  const levels = [...level.mask.keys()].filter((at) => level.mask[at] === 1)
  const missing = whyNoSpot({
    size,
    thing,
    on,
    tilt: camera.tilt * degrees,
    level: level.share,
    water: levels.filter((at) => kinds.water[at]! > 0.5).length / Math.max(1, levels.length),
    ground: floor.share,
    spot: size === "monument" ? big?.spot : real?.spot,
    monument: big !== undefined,
  })
  const instead = size === "true" && big !== undefined ? "monument" : null
  if (missing !== undefined) return { works: false, why: missing, instead }
  const inPhoto = (tall: number, { far }: Spot) => (tall / far) * (space.focal / high)
  const stand: Standing =
    real === undefined
      ? { ...big!, high: inPhoto(big!.tall, big!.spot) }
      : {
          ...real,
          tall: thing.tall,
          wide: (thing.wide / real.spot.far) * (space.focal / wide),
          high: inPhoto(thing.tall, real.spot),
        }
  if (real !== undefined) {
    const smeared = smearedOf(space, floor, real.view, asked)
    const why = whyNotHere(real.spot, { ...real.view, smeared })
    if (why !== undefined) return { works: false, why, instead }
  }
  const calm = big === undefined || real !== undefined ? space : { ...space, far: settled(space, floor, big) }
  const under = levelled(calm, floor, kinds, stand)
  const far = fineDepth(under.far, reading, reading.fine, under.mask)
  const keys = keysOf(space, stand, ratio, move)
  const grown = (mm: number) => (filmWide(ratio) * mm) / 36 / ((space.focal / wide) * photoWide)
  const closest = Math.max(...keys.map(({ mm }) => mm))
  if (real === undefined && (grown(keys.at(-1)!.mm) > mostGrown || grown(closest) > mostGrown * 1.4))
    return { works: false, why: "small-photo", instead: null }
  const near = Math.hypot(...stand.spot.at) * 1.5
  const people = kinds.alive.filter((alive, at) => alive > 0.6 && space.far[at]! < near).length / kinds.alive.length
  const views = keys.map(({ at, eye, look, mm }, index) => [
    `view${String(index + 1)}`,
    `${String(at)} ${written([...eye, ...look])} ${written([mm], 1)}`,
  ])
  return {
    works: true,
    props: {
      up: written(space.up, 4),
      lens: rounded(space.focal / wide, 4),
      depths: `${String(nearest)} ${String(horizon)}`,
      spot: written(stand.spot.at),
      tall: rounded(stand.tall),
      ...lightProps(shade, light, stand.spot),
      light: light.trusted ? "read" : "unsure",
      people: people > peopleFill ? "near" : "none",
      ...(Object.fromEntries(views) as Props),
    },
    depth: depthPicture(far, shade.lit, reading),
  }
}
