import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"

const named = counts({
  glassRed: 0.84,
  glassGreen: 0.95,
  glassBlue: 1,
  glassRough: 0.08,
  glassClear: 0.9,
  ghostRed: 0.93,
  ghostGreen: 0.91,
  ghostBlue: 0.86,
  ghostRough: 1,
  ghostStrength: 0.62,
  steelRed: 0.51,
  steelGreen: 0.55,
  steelBlue: 0.61,
  steelRough: 0.29,
  chromeRed: 0.78,
  chromeGreen: 0.8,
  chromeBlue: 0.82,
  chromeRough: 0.09,
  aluminumRed: 0.86,
  aluminumGreen: 0.89,
  aluminumBlue: 0.92,
  aluminumRough: 0.38,
  copperRed: 0.95,
  copperGreen: 0.43,
  copperBlue: 0.21,
  copperRough: 0.24,
  brassRed: 0.91,
  brassGreen: 0.61,
  brassBlue: 0.22,
  brassRough: 0.25,
  rubberRed: 0.012,
  rubberGreen: 0.014,
  rubberBlue: 0.018,
  rubberRough: 0.8,
  plasticRed: 0.58,
  plasticGreen: 0.6,
  plasticBlue: 0.62,
  plasticRough: 0.42,
  enamelRed: 0.025,
  enamelGreen: 0.12,
  enamelBlue: 0.21,
  enamelRough: 0.34,
  woodRed: 0.4,
  woodGreen: 0.2,
  woodBlue: 0.08,
  woodRough: 0.52,
  woodCoat: 0.16,
  stoneRed: 0.45,
  stoneGreen: 0.42,
  stoneBlue: 0.38,
  stoneRough: 0.86,
})

type Finish = {
  red: number
  green: number
  blue: number
  metalness: number
  roughness: number
  coat: number
  transmission?: number
  ghost?: number
}

const solid = (red: number, green: number, blue: number, roughness: number, metalness = 0, coat = 0): Finish => ({
  red,
  green,
  blue,
  metalness,
  roughness,
  coat,
})

export const finishes: Readonly<Record<string, Finish>> = {
  glass: {
    ...solid(named.glassRed, named.glassGreen, named.glassBlue, named.glassRough),
    transmission: named.glassClear,
  },
  steel: solid(named.steelRed, named.steelGreen, named.steelBlue, named.steelRough, 1),
  chrome: solid(named.chromeRed, named.chromeGreen, named.chromeBlue, named.chromeRough, 1),
  aluminum: solid(named.aluminumRed, named.aluminumGreen, named.aluminumBlue, named.aluminumRough, 1),
  copper: solid(named.copperRed, named.copperGreen, named.copperBlue, named.copperRough, 1),
  brass: solid(named.brassRed, named.brassGreen, named.brassBlue, named.brassRough, 1),
  rubber: solid(named.rubberRed, named.rubberGreen, named.rubberBlue, named.rubberRough),
  plastic: solid(named.plasticRed, named.plasticGreen, named.plasticBlue, named.plasticRough),
  enamel: { ...solid(named.enamelRed, named.enamelGreen, named.enamelBlue, named.enamelRough), coat: 1 },
  wood: { ...solid(named.woodRed, named.woodGreen, named.woodBlue, named.woodRough), coat: named.woodCoat },
  stone: solid(named.stoneRed, named.stoneGreen, named.stoneBlue, named.stoneRough),
  ghost: {
    ...solid(named.ghostRed, named.ghostGreen, named.ghostBlue, named.ghostRough),
    ghost: named.ghostStrength,
  },
}

type MarkFamily = "brush" | "bead" | "turned" | "mould" | "rubber" | "wood" | "stone"
export type Mark = { family: MarkFamily; strength: number; pixels: number }
export type FinishTune = { roughness?: number; coat?: number; mark: Mark }

const tune = counts({
  steelRough: 0.46,
  steelStrength: 0.1,
  steelPixels: 6,
  aluminumRough: 0.55,
  aluminumStrength: 0.14,
  aluminumPixels: 8,
  copperRough: 0.38,
  copperStrength: 0.09,
  copperPixels: 6,
  brassRough: 0.38,
  brassStrength: 0.12,
  brassPixels: 6,
  plasticCoat: 0.16,
  plasticStrength: 0.14,
  plasticPixels: 16,
  rubberRough: 0.94,
  rubberStrength: 0.16,
  rubberPixels: 9,
  woodStrength: 0.55,
  woodPixels: 18,
  stoneStrength: 0.32,
  stonePixels: 11,
})

const mark = (family: MarkFamily, strength: number, pixels: number): Mark => ({ family, strength, pixels })

const tunes: Readonly<Record<string, FinishTune>> = {
  steel: { roughness: tune.steelRough, mark: mark("brush", tune.steelStrength, tune.steelPixels) },
  aluminum: { roughness: tune.aluminumRough, mark: mark("bead", tune.aluminumStrength, tune.aluminumPixels) },
  copper: { roughness: tune.copperRough, mark: mark("brush", tune.copperStrength, tune.copperPixels) },
  brass: { roughness: tune.brassRough, mark: mark("turned", tune.brassStrength, tune.brassPixels) },
  plastic: { coat: tune.plasticCoat, mark: mark("mould", tune.plasticStrength, tune.plasticPixels) },
  rubber: { roughness: tune.rubberRough, mark: mark("rubber", tune.rubberStrength, tune.rubberPixels) },
  wood: { mark: mark("wood", tune.woodStrength, tune.woodPixels) },
  stone: { mark: mark("stone", tune.stoneStrength, tune.stonePixels) },
}

export const finishTune = (name: string): FinishTune | undefined => tunes[name]

const lattice = counts({
  horizontal: 1597334677,
  vertical: 3812015801,
  mix: 2246822507,
  shift: 16,
  fold: 13,
  range: 4294967296,
  bias: 0.5,
  cubic: 3,
  turn: Math.PI * 2,
  brushBreak: 0.37,
  brushLine: 0.45,
  brushGrit: 0.55,
  brushGritRate: 4,
  brushWander: 0.08,
  turnedSide: 0.72,
  turnedCap: 0.28,
  stoneShift: 0.71,
  beadFine: 1.7,
  beadCross: 2.4,
  beadMix: 0.55,
  turnedGrit: 0.2,
  mouldBroad: 0.35,
  mouldFine: 1.4,
  mouldMix: 0.8,
  rubberFine: 2.2,
  rubberCross: 4,
  rubberMix: 0.7,
  woodBend: 0.15,
  woodAlong: 0.08,
  woodRing: 0.35,
  woodWarp: 2,
  woodFiber: 3,
  woodAcross: 0.4,
  woodFiberMix: 0.45,
  woodRingMix: 0.7,
  stonePore: 1.35,
  stonePoreCut: -0.15,
  stonePoreDepth: 0.22,
  stoneGrit: 0.6,
  stoneFine: 3.1,
})

const fade = (t: number) => t * t * (lattice.cubic - 2 * t)

function hash(ix: number, iy: number) {
  let n = Math.imul(ix, lattice.horizontal) ^ Math.imul(iy, lattice.vertical)
  n = Math.imul(n ^ (n >>> lattice.shift), lattice.mix)
  return ((n ^ (n >>> lattice.fold)) >>> 0) / lattice.range
}

function noise(u: number, v: number) {
  const i = Math.floor(u),
    j = Math.floor(v)
  const t = fade(u - i),
    s = fade(v - j)
  const a = hash(i, j),
    b = hash(i + 1, j),
    c = hash(i, j + 1),
    d = hash(i + 1, j + 1)
  return a + (b - a) * t + (c - a) * s + (a - b - c + d) * t * s - lattice.bias
}

export function markOf(surface: Mark, center: Point, axes: readonly [Point, Point, Point]) {
  const [a, b, c] = axes
  const { family, strength, pixels } = surface
  return (x: number, y: number, z: number, scale: number) => {
    const step = pixels / (scale || 1)
    const dx = x - center[0],
      dy = y - center[1],
      dz = z - center[2]
    const u = (dx * a[0] + dy * a[1] + dz * a[2]) / step
    const v = (dx * b[0] + dy * b[1] + dz * b[2]) / step
    const along = (dx * c[0] + dy * c[1] + dz * c[2]) / step
    let wave = 0
    if (family === "brush") {
      const wander = noise(u * lattice.brushWander, along)
      const line =
        Math.sin((v + wander) * lattice.turn) * Math.cos(v * lattice.turn * lattice.brushBreak + noise(u, along))
      wave = line * lattice.brushLine + noise(v * lattice.brushGritRate, u + along) * lattice.brushGrit
    } else if (family === "bead")
      wave =
        noise(u * lattice.beadFine + along, v * lattice.beadFine) * lattice.beadMix +
        noise(along * lattice.beadCross, u * lattice.beadCross + v) * (1 - lattice.beadMix)
    else if (family === "turned") {
      const axial = Math.sin(along * lattice.turn)
      const face = Math.sin(Math.hypot(u, v) * lattice.turn)
      wave =
        (axial * lattice.turnedSide + face * lattice.turnedCap) * (1 - lattice.turnedGrit) +
        noise(u + along, v) * lattice.turnedGrit
    } else if (family === "mould")
      wave =
        noise(u * lattice.mouldBroad + along, v * lattice.mouldBroad) * lattice.mouldMix +
        noise(u * lattice.mouldFine, along * lattice.mouldFine + v) * (1 - lattice.mouldMix)
    else if (family === "rubber")
      wave =
        noise(u * lattice.rubberFine + along, v * lattice.rubberFine) * lattice.rubberMix +
        noise(along * lattice.rubberCross + v, u * lattice.rubberCross) * (1 - lattice.rubberMix)
    else if (family === "wood") {
      const bend = noise(u * lattice.woodBend, along * lattice.woodAlong)
      const ring = Math.cos((along * lattice.woodRing + bend * lattice.woodWarp) * lattice.turn)
      wave =
        noise(u * lattice.woodFiber, v * lattice.woodAcross) * lattice.woodFiberMix -
        ((ring + 1) / 2) * lattice.woodRingMix
    } else {
      const grit =
        noise(u + along * lattice.stoneShift, v) * lattice.stoneGrit +
        noise(u * lattice.stoneFine, along * lattice.stoneFine + v) * (1 - lattice.stoneGrit)
      const pore = noise(u * lattice.stonePore + v, along * lattice.stonePore)
      wave = grit - (pore < lattice.stonePoreCut ? lattice.stonePoreDepth : 0)
    }
    return 1 + strength * wave
  }
}
