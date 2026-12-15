import { counts } from "../../tree/index.js"
import { pieceOf, type Laying } from "./studio-floors.js"
import { clamp, frac, hash, noise, smooth } from "./studio-noise.js"

type Relief = readonly [number, number]

const zellige = counts({
  long: 2,
  grout: 0.007,
  soft: 0.006,
  dark: 0.26,
  tone: 0.6,
  mottle: 0.24,
  mottleRate: 2,
  fleck: 0.05,
  fleckRate: 11,
  thin: 0.05,
  thinBand: 0.05,
  pool: 0.14,
  pillow: 0.025,
  pillowBand: 0.06,
  tilt: 0.05,
  wave: 0.018,
  waveRate: 2,
  sink: 0.02,
  chip: 0.03,
  chipRate: 6,
  seedTone: 19,
  seedAlong: 29,
  seedAcross: 31,
  spread: 1000003,
})

const flute = counts({ fluted: 0.16, reeded: 0.24, flat: 0.06, line: 0.2, edge: 0.08, squeeze: 0.97 })

export function zelligeRelief(col: number, row: number, laying: Laying, units: number): Relief {
  const p = pieceOf(col, row, laying === "grid" ? 1 : zellige.long, laying, false, units)
  const key = Math.floor(p.id * zellige.spread)
  const pick = (seed: number) => hash(key, seed, seed) - 1 / 2
  const edge = p.edge + noise(col, row, zellige.chipRate, zellige.chipRate, units) * zellige.chip
  const joint = 1 - smooth(clamp((edge - zellige.grout) / zellige.soft))
  const thin = 1 - smooth(clamp(edge / zellige.thinBand))
  const pillow = smooth(clamp(edge / zellige.pillowBand))
  const mottle = noise(col, row, zellige.mottleRate, zellige.mottleRate, units)
  const fleck = noise(col, row, zellige.fleckRate, zellige.fleckRate, units)
  const wave = noise(col + p.id * units, row, zellige.waveRate, zellige.waveRate, units)
  const tilt = pick(zellige.seedAlong) * (p.along - 1 / 2) + pick(zellige.seedAcross) * (p.across - 1 / 2)
  return [
    pick(zellige.seedTone) * zellige.tone +
      mottle * zellige.mottle +
      fleck * zellige.fleck +
      thin * zellige.thin -
      Math.max(0, -wave) * zellige.pool -
      joint * zellige.dark,
    pillow * zellige.pillow + tilt * zellige.tilt + wave * zellige.wave - joint * zellige.sink,
  ]
}

export function fluteRelief(col: number, reeded: boolean): Relief {
  const across = (frac(col) * 2 - 1) * flute.squeeze
  const arc = Math.sqrt(1 - across * across)
  const line = 1 - smooth(clamp((1 - Math.abs(across)) / flute.edge))
  return [-line * flute.line - (reeded ? 0 : arc * flute.flat), reeded ? arc * flute.reeded : -arc * flute.fluted]
}
