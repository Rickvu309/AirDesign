import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import { number } from "./scene.js"
import { exact, fail, isRecord, listed } from "./scene-read.js"
import {
  concreteRelief,
  layings,
  plankRelief,
  quartzRelief,
  terrazzoRelief,
  tileRelief,
  woodRelief,
  type Laying,
} from "./studio-floors.js"
import { fluteRelief, zelligeRelief } from "./studio-glazes.js"
import { clamp, frac, hash, mix, noise as periodic, smooth, tau, wrap } from "./studio-noise.js"

const finishes = {
  wood: counts({ red: 0.24, green: 0.083, blue: 0.032, roughness: 0.46, coat: 0.22 }),
  stone: counts({ red: 0.34, green: 0.29, blue: 0.23, roughness: 0.83 }),
  marble: counts({ red: 0.74, green: 0.73, blue: 0.69, roughness: 0.27, coat: 0.38 }),
  carbon: counts({ red: 0.045, green: 0.055, blue: 0.068, roughness: 0.36, metalness: 0.55, coat: 0.34 }),
  knurl: counts({ red: 0.54, green: 0.57, blue: 0.6, roughness: 0.37, metalness: 1 }),
  grille: counts({ red: 0.24, green: 0.26, blue: 0.29, roughness: 0.39, metalness: 0.76 }),
  fabric: counts({ red: 0.071, green: 0.17, blue: 0.26, roughness: 0.91 }),
  leather: counts({ red: 0.19, green: 0.052, blue: 0.018, roughness: 0.54 }),
  frosted: counts({ red: 0.66, green: 0.84, blue: 0.91, roughness: 0.55, transmission: 0.59 }),
  sandblasted: counts({ red: 0.5, green: 0.52, blue: 0.56, roughness: 0.66, metalness: 1 }),
  galvanized: counts({ red: 0.51, green: 0.57, blue: 0.63, roughness: 0.46, metalness: 1 }),
  planks: counts({ red: 0.45, green: 0.27, blue: 0.13, roughness: 0.5, coat: 0.15 }),
  tile: counts({ red: 0.8, green: 0.79, blue: 0.76, roughness: 0.22, coat: 0.4 }),
  concrete: counts({ red: 0.36, green: 0.35, blue: 0.33, roughness: 0.86 }),
  terrazzo: counts({ red: 0.74, green: 0.71, blue: 0.66, roughness: 0.32, coat: 0.25 }),
  quartz: counts({ red: 0.82, green: 0.81, blue: 0.78, roughness: 0.2, coat: 0.45 }),
  zellige: counts({ red: 0.72, green: 0.75, blue: 0.71, roughness: 0.18, coat: 0.5 }),
  fluted: counts({ red: 0.84, green: 0.95, blue: 1, roughness: 0.06, transmission: 0.88 }),
  reeded: counts({ red: 0.84, green: 0.95, blue: 1, roughness: 0.06, transmission: 0.88 }),
}

type Kind = keyof typeof finishes
export type Pattern = { kind: Kind; pitch: number; strength: number; bump: number; laying?: Laying }

const laid: readonly string[] = ["tile", "planks", "zellige"]
const bending: readonly string[] = ["fluted", "reeded"]

export function patternSpec(raw: unknown, name: string): Pattern {
  const label = name + " pattern"
  if (!isRecord(raw)) return fail("studio", label + " needs an object with a kind")
  exact(
    raw,
    "studio",
    ["kind", "pitch", "strength", "bump", "laying"],
    label + " takes kind, pitch, strength, bump and laying",
  )
  if (typeof raw.kind !== "string" || !Object.hasOwn(finishes, raw.kind))
    return fail("studio", label + " kind is " + listed(Object.keys(finishes)))
  if (raw.laying !== undefined && !laid.includes(raw.kind))
    return fail("studio", label + " laying is for tile, zellige and planks; drop laying")
  if (raw.laying !== undefined && !layings.some((each) => each === raw.laying))
    return fail("studio", label + " laying is " + listed(layings))
  const unit = number(0, 1)
  return {
    kind: raw.kind as Kind,
    pitch: raw.pitch === undefined ? 1 : number(figureFacts.smallest, figureFacts.reach)(raw.pitch, label + " pitch"),
    strength: raw.strength === undefined ? 1 : unit(raw.strength, label + " strength"),
    bump: raw.bump === undefined ? 1 : unit(raw.bump, label + " bump"),
    ...(laid.includes(raw.kind) && {
      laying: (raw.laying as Laying | undefined) ?? (raw.kind === "planks" ? "bond" : "grid"),
    }),
  }
}

export const patternFinish = ({ kind }: Pattern) => ({ metalness: 0, coat: 0, transmission: 0, ...finishes[kind] })

const grid = counts({
  steps: 16,
  repeats: 16,
  channels: 3,
  cubic: 3,
  bias: 0.5,
  depth: 0.99,
  cutoff: 0.001,
  minimum: 4,
  fade: 8,
  corners: 4,
})
const flakes = counts({
  seedX: 7,
  seedY: 23,
  shade: 53,
  tilt: 81,
  grain: 7,
  speck: 0.3,
  slope: 0.079,
  depth: 0.007,
  warp: 0.08,
})
const hide = counts({
  warp: 0.32,
  sharp: 5,
  tone: 0.26,
  speck: 0.36,
  crease: 0.42,
  depth: 0.038,
  round: 0.05,
  pores: 0.012,
})
const marble = counts({
  tilt: 0.25,
  warp: 0.74,
  second: 0.47,
  third: 0.25,
  fine: 5,
  edge: 0.05,
  fleck: 12,
  dust: 0.067,
  shade: 0.34,
  vein: 0.42,
  thin: 26,
  depth: 0.012,
  relief: 0.0015,
})
const stone = counts({
  warmth: 0.58,
  grain: 7,
  coarse: 0.68,
  fine: 0.85,
  pore: 0.28,
  contrast: 6,
  slope: 0.055,
  depth: 0.025,
})
const dust = counts({ fine: 7, coarse: 3, blend: 0.58, frost: 0.46, blast: 0.62, frostDepth: 0.041, blastDepth: 0.024 })
const grille = counts({ opening: 0.39, rim: 12, shade: 0.986, depth: 0.055 })
const knurl = counts({ shine: 1.55, shade: 0.36, depth: 0.36 })
const weave = counts({
  twill: 4,
  threads: 3,
  carbon: 0.54,
  fabric: 0.14,
  sheen: 0.13,
  strand: 0.72,
  shade: 0.54,
  resin: 0.027,
  yarn: 0.065,
  depth: 0.004,
  heather: 0.2,
  blotch: 0.25,
  blotchTone: 0.12,
  slub: 0.125,
  slubTone: 0.16,
  seed: 9,
})
const { repeats, channels } = grid
const noise = (x: number, y: number, rate: number, across = rate, period: number = repeats) =>
  periodic(x, y, rate, across, period)
const broadNoise = (x: number, y: number, rate: number, across = rate) => noise(x, y, rate, across, repeats / 2)

function cells(x: number, y: number, leather: boolean) {
  let first = Infinity,
    second = Infinity,
    tone = 0,
    slope = 0
  for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) {
    for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++) {
      const u = wrap(i, repeats),
        v = wrap(j, repeats)
      const du = x - i - hash(u, v, flakes.seedX),
        dv = y - j - hash(u, v, flakes.seedY)
      const d = du * du + dv * dv
      if (d < first) {
        second = first
        first = d
        tone = hash(u, v, flakes.shade) - grid.bias
        slope = du * tone + dv * (hash(u, v, flakes.tilt) - grid.bias)
      } else if (d < second) second = d
    }
  }
  const fleck = noise(x, y, flakes.grain)
  if (!leather) return [tone + fleck * flakes.speck, slope * flakes.slope + fleck * flakes.depth] as const
  const crease = smooth(clamp(1 - (Math.sqrt(second) - Math.sqrt(first)) * hide.sharp))
  return [
    tone * hide.tone + fleck * hide.speck - crease * hide.crease,
    -crease * hide.depth - first * hide.round + fleck * hide.pores,
  ] as const
}

function relief(kind: Kind, col: number, row: number, laying: Laying, units: number): readonly [number, number] {
  switch (kind) {
    case "wood":
      return woodRelief(col, row, units)
    case "planks":
      return plankRelief(col, row, laying, units)
    case "tile":
      return tileRelief(col, row, laying, units)
    case "concrete":
      return concreteRelief(col, row, units)
    case "terrazzo":
      return terrazzoRelief(col, row, units)
    case "quartz":
      return quartzRelief(col, row, units)
    case "zellige":
      return zelligeRelief(col, row, laying, units)
    case "fluted":
    case "reeded":
      return fluteRelief(col, kind === "reeded")
    case "marble": {
      const cloud =
        broadNoise(col, row, grid.bias) +
        broadNoise(col, row, 1) * marble.second +
        broadNoise(col, row, 2) * marble.third +
        broadNoise(col, row, marble.fine) * marble.edge +
        broadNoise(col, row, marble.fleck) * marble.dust
      const vein = Math.sin(Math.PI * (row / 2 + col * marble.tilt + cloud * marble.warp))
      const line = (1 + marble.thin * vein * vein) ** -1
      return [cloud * marble.shade - marble.vein * line, cloud * marble.depth - line * marble.relief]
    }
    case "stone": {
      const grit = noise(col, row, stone.grain),
        sand = noise(col, row, 2)
      const value = noise(col, row, grid.bias) * stone.warmth + sand * stone.coarse + grit * stone.fine
      return [
        value - clamp((-grit - stone.pore) * stone.contrast) * stone.warmth,
        sand * stone.slope + grit * stone.depth,
      ]
    }
    case "galvanized":
    case "leather": {
      const warp = kind === "leather" ? hide.warp : flakes.warp
      return cells(col + noise(col, row, 2) * warp, row + noise(row, col, 2) * warp, kind === "leather")
    }
    case "frosted":
    case "sandblasted": {
      const grit = noise(col, row, dust.fine) + noise(col, row, dust.coarse) * dust.blend
      return kind === "frosted"
        ? [grit * dust.frost, grit * dust.frostDepth]
        : [grit * dust.blast, grit * dust.blastDepth]
    }
    case "grille": {
      const u = frac(col + Math.floor(row) / 2) - grid.bias,
        v = frac(row) - grid.bias
      const hole = smooth(clamp((grille.opening - Math.sqrt(u * u + v * v)) * grille.rim))
      return [-grille.shade * hole, -grille.depth * hole]
    }
    case "knurl": {
      const ridge = Math.min(Math.abs(frac(col + row) - grid.bias), Math.abs(frac(col - row) - grid.bias))
      return [ridge * knurl.shine - knurl.shade, ridge * knurl.depth]
    }
    case "fabric":
    case "carbon": {
      const carbon = kind === "carbon"
      const over = wrap(Math.floor(col) - Math.floor(row), carbon ? weave.twill : 2) < (carbon ? 2 : 1)
      const across = over ? col : row
      const strand = Math.sin(Math.PI * frac(across))
      const thread = Math.cos(tau * across * weave.threads)
      const tone = (over ? 1 : -1) * (carbon ? weave.carbon : weave.fabric) + thread * weave.sheen
      const yarn = carbon
        ? 0
        : (hash(wrap(Math.floor(across), units), Number(over), weave.seed) - grid.bias) * weave.heather +
          noise(col, row, weave.blotch, weave.blotch, units) * weave.blotchTone +
          noise(col, row, weave.slub, 1, units) * weave.slubTone
      return [
        tone + yarn + strand * weave.strand - weave.shade,
        strand * (carbon ? weave.resin : weave.yarn) + thread * weave.depth,
      ]
    }
  }
}

type Layout = { readonly steps: number; readonly units: number; readonly fade: number; readonly centred?: true }
const plain: Layout = counts({ steps: grid.steps, units: grid.repeats, fade: 1 })
const layouts: Partial<Record<Kind, Layout>> = {
  marble: counts({ steps: 32, units: 8, fade: 1 }),
  wood: { ...counts({ steps: 64, units: 8, fade: 4 }), centred: true },
  planks: { ...counts({ steps: 32, units: 16, fade: 4 }), centred: true },
  tile: { ...counts({ steps: 64, units: 8, fade: 4 }), centred: true },
  concrete: { ...counts({ steps: 32, units: 8, fade: 4 }), centred: true },
  terrazzo: { ...counts({ steps: 32, units: 8, fade: 4 }), centred: true },
  quartz: { ...counts({ steps: 32, units: 8, fade: 4 }), centred: true },
  fabric: { ...counts({ steps: 16, units: 32, fade: 32 }), centred: true },
  zellige: { ...counts({ steps: 64, units: 8, fade: 4 }), centred: true },
  fluted: { ...counts({ steps: 32, units: 16, fade: 4 }), centred: true },
  reeded: { ...counts({ steps: 32, units: 16, fade: 4 }), centred: true },
}

type Level = { readonly tile: Float32Array; readonly side: number }
type Tiled = { readonly levels: readonly Level[]; readonly pitchSteps: number; readonly fade: number }

function shrunk({ tile, side }: Level): Level {
  const half = side / 2
  const out = new Float32Array(half * half * channels)
  for (let row = 0; row < half; row++)
    for (let col = 0; col < half; col++)
      for (let k = 0; k < channels; k++) {
        const at = (x: number, y: number) => tile[(x + y * side) * channels + k]!
        const [x, y] = [col * 2, row * 2]
        out[(col + row * half) * channels + k] =
          (at(x, y) + at(x + 1, y) + at(x, y + 1) + at(x + 1, y + 1)) / grid.corners
      }
  return { tile: out, side: half }
}

const tiles = new Map<string, Tiled>()
function tileOf(kind: Kind, laying: Laying) {
  const key = kind + " " + laying
  const found = tiles.get(key)
  if (found) return found
  const layout = layouts[kind] ?? plain
  const pitchSteps = layout.steps
  const side = layout.steps * layout.units
  const mask = side - 1
  const tile = new Float32Array(side * side * channels)
  const heights = new Float32Array(side * side)
  let total = 0
  for (let i = 0; i < heights.length; i++) {
    const [tone, height] = relief(
      kind,
      (i % side) / pitchSteps,
      Math.floor(i / side) / pitchSteps,
      laying,
      layout.units,
    )
    tile[i * channels] = Math.max(-grid.depth, tone)
    total += tile[i * channels]!
    heights[i] = height
  }
  if (layout.centred)
    for (let i = 0; i < heights.length; i++)
      tile[i * channels] = Math.max(-grid.depth, tile[i * channels]! - total / heights.length)
  const at = (col: number, row: number) => heights[(col & mask) + (row & mask) * side]!
  for (let row = 0; row < side; row++)
    for (let col = 0; col < side; col++) {
      const i = (col + row * side) * channels
      tile[i + 1] = ((at(col - 1, row) - at(col + 1, row)) * pitchSteps) / 2
      tile[i + 2] = ((at(col, row - 1) - at(col, row + 1)) * pitchSteps) / 2
    }
  const levels: Level[] = [{ tile, side }]
  while (levels.at(-1)!.side > 1) levels.push(shrunk(levels.at(-1)!))
  const map = { levels, pitchSteps, fade: layout.fade }
  tiles.set(key, map)
  return map
}

export function patternOf(pattern: Pattern, center: Point, axes: readonly [Point, Point, Point], size: Point) {
  const { kind, pitch, strength, bump, laying = "grid" } = pattern
  const { levels, pitchSteps, fade: fadeUnits } = tileOf(kind, laying)
  const top = levels.length - 1
  const [a, b, c] = axes
  const [sx, sy, sz] = size
  const xy = pitch * Math.min(sx, sy),
    xz = pitch * Math.min(sx, sz),
    yz = pitch * Math.min(sy, sz)
  const span = Math.max(xy, xz, yz) * fadeUnits
  const rate = pitchSteps / pitch
  const result = { x: 0, y: 0, z: 0, tone: 1 }
  const gradient = new Float64Array(channels)
  function read(u: number, v: number, weight: number, along: number, across: number, level: number) {
    const { tile, side } = levels[level]!
    const mask = side - 1
    const shrink = 2 ** level
    const [lu, lv] = [u / shrink, v / shrink]
    const x = Math.floor(lu),
      y = Math.floor(lv)
    const left = x & mask,
      right = (x + 1) & mask
    const top = (y & mask) * side,
      bottom = ((y + 1) & mask) * side
    const sample = (k: number) =>
      weight *
      mix(
        mix(tile[(top + left) * channels + k]!, tile[(top + right) * channels + k]!, lu - x),
        mix(tile[(bottom + left) * channels + k]!, tile[(bottom + right) * channels + k]!, lu - x),
        lv - y,
      )
    result.tone += sample(0) * strength
    gradient[along] = gradient[along]! + sample(1)
    gradient[across] = gradient[across]! + sample(2)
  }
  function plane(u: number, v: number, weight: number, along: number, across: number, pixels: number) {
    if (weight < grid.cutoff) return
    const level = Math.min(top, Math.max(0, Math.log2(pitchSteps / pixels)))
    const low = Math.floor(level)
    const blend = level - low
    if (!blend) return read(u, v, weight, along, across, low)
    read(u, v, weight * (1 - blend), along, across, low)
    read(u, v, weight * blend, along, across, low + 1)
  }
  const sample = (
    x: number,
    y: number,
    z: number,
    scale: number,
    facing: number,
    nx: number,
    ny: number,
    nz: number,
  ) => {
    const fade = (step: number) => smooth(clamp((step * fadeUnits * scale * facing - grid.minimum) / grid.fade))
    const pixels = (step: number) => step * scale * Math.max(facing, grid.cutoff)
    const dx = x - center[0],
      dy = y - center[1],
      dz = z - center[2]
    const local = (axis: Point) => (dx * axis[0] + dy * axis[1] + dz * axis[2]) * rate
    const weight = (axis: Point, s: number) => {
      const square = ((nx * axis[0] + ny * axis[1] + nz * axis[2]) * s) ** 2
      return (square * square) ** 2
    }
    const u = local(a) / sx,
      v = local(b) / sy,
      w = local(c) / sz
    const wa = weight(a, sx),
      wb = weight(b, sy),
      wc = weight(c, sz)
    const total = wa + wb + wc || 1
    result.tone = 1
    gradient.fill(0)
    plane(u, v, (wc / total) * fade(xy), 0, 1, pixels(xy))
    plane(u, w, (wb / total) * fade(xz), 0, 2, pixels(xz))
    plane(v, w, (wa / total) * fade(yz), 1, 2, pixels(yz))
    const slope = (k: number) => (a[k]! * gradient[0]! + b[k]! * gradient[1]! + c[k]! * gradient[2]!) * bump
    const gx = slope(0),
      gy = slope(1),
      gz = slope(2)
    const normal = 1 - (gx * nx + gy * ny + gz * nz)
    const tx = nx * normal + gx,
      ty = ny * normal + gy,
      tz = nz * normal + gz
    const inv = 1 / Math.sqrt(tx * tx + ty * ty + tz * tz)
    result.x = tx * inv
    result.y = ty * inv
    result.z = tz * inv
    return result
  }
  return {
    sample,
    visible: (scale: number) => span * scale > grid.minimum,
    ...(bending.includes(kind) && { bend: span / fadeUnits }),
  }
}
