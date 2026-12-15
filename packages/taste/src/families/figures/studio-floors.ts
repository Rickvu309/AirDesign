import { counts } from "../../tree/index.js"
import { clamp, hash, noise, smooth, tau, wrap } from "./studio-noise.js"

export const layings = ["grid", "bond", "herringbone"] as const
export type Laying = (typeof layings)[number]

type Relief = readonly [number, number]

const seeds = counts({ row: 7, flat: 1, upright: 2, plank: 3, pinhole: 5, chip: 11, speck: 13, spread: 17 })
const grainOf = counts({
  lines: 16,
  drift: 3,
  bend: 0.25,
  sway: 0.5,
  wobble: 0.5,
  wobbleAcross: 2,
  sharp: 3,
  ring: 0.34,
  vary: 0.9,
  streak: 0.3,
  streakAcross: 3,
  fibre: 0.14,
  fibreAlong: 1,
  fibreAcross: 32,
  broad: 0.14,
  depth: 0.003,
  groove: 0.002,
})
const plank = counts({ length: 8, short: 4, lines: 10, tone: 0.34, seam: 0.008, soft: 0.012, dark: 0.55, depth: 0.03 })
const ceramic = counts({
  long: 2,
  grout: 0.006,
  soft: 0.008,
  dark: 0.42,
  tone: 0.1,
  glaze: 0.05,
  depth: 0.02,
  wave: 0.002,
})
const concrete = counts({
  broad: 0.3,
  middle: 0.16,
  middleRate: 4,
  fine: 0.1,
  fineRate: 16,
  holes: 40,
  share: 0.07,
  pore: 0.16,
  soft: 0.06,
  low: 0.25,
  span: 0.5,
  hole: 0.45,
  grit: 0.004,
  depth: 0.01,
})
const terrazzo = counts({
  bigOdds: 0.9,
  bigLeast: 0.3,
  bigSpread: 0.14,
  smallRate: 2,
  smallOdds: 0.75,
  smallLeast: 0.22,
  smallSpread: 0.16,
  jitter: 0.62,
  lobe: 0.14,
  facet: 0.08,
  turns: 7,
  oval: 2,
  facets: 3,
  low: 0.3,
  squash: 0.45,
  corner: 0.72,
  soft: 0.04,
  matrix: 0.04,
  matrixRate: 4,
  depth: 0.001,
})
const chipTones = Object.values(counts({ coal: -0.78, slate: -0.58, pebble: -0.34, shell: 0.2, chalk: 0.3 }))
const quartz = counts({
  rate: 3,
  fineRate: 7,
  spot: 0.32,
  soft: 0.12,
  speck: 0.5,
  fine: 0.34,
  bright: 0.9,
  glint: 0.35,
  cloud: 0.06,
  cloudRate: 0.5,
  low: 0.2,
  span: 0.6,
  depth: 0.001,
  share: 0.7,
  least: 0.45,
  warp: 0.7,
  warpRate: 0.5,
})

export type Piece = { readonly id: number; readonly along: number; readonly across: number; readonly edge: number }

export function pieceOf(
  col: number,
  row: number,
  length: number,
  laying: Laying,
  random: boolean,
  units: number,
): Piece {
  const edgeOf = (along: number, across: number) => Math.min(across, 1 - across, along, length - along)
  if (laying === "herringbone") {
    const x = Math.floor(col),
      y = Math.floor(row)
    const d = wrap(x - y, 2 * length)
    if (d < length) {
      const x0 = x - d
      const along = col - x0,
        across = row - y
      return { id: hash(wrap(x0, units), wrap(y, units), seeds.flat), along, across, edge: edgeOf(along, across) }
    }
    const y0 = y - (2 * length - 1 - d)
    const along = row - y0,
      across = col - x
    return { id: hash(wrap(x, units), wrap(y0, units), seeds.upright), along, across, edge: edgeOf(along, across) }
  }
  const j = Math.floor(row)
  const offset =
    laying === "grid" ? 0 : random ? hash(wrap(j, units), 0, seeds.row) * length : (wrap(j, 2) * length) / 2
  const i = Math.floor((col + offset) / length)
  const along = col + offset - i * length,
    across = row - j
  return { id: hash(wrap(i, units / length), wrap(j, units), seeds.plank), along, across, edge: edgeOf(along, across) }
}

function grain(along: number, across: number, lines: number, units: number): Relief {
  const v =
    across * lines +
    noise(along, across, grainOf.bend, grainOf.sway, units) * grainOf.drift +
    noise(along, across, 1, grainOf.wobbleAcross, units) * grainOf.wobble
  const ring =
    ((1 + Math.cos(tau * v)) / 2) ** grainOf.sharp *
    (1 + noise(along, v / lines, grainOf.bend, lines, units) * grainOf.vary * 2)
  const fibre = noise(along, across, grainOf.fibreAlong, grainOf.fibreAcross, units)
  const streak = noise(along, across, grainOf.bend, grainOf.streakAcross, units)
  const broad = noise(along, across, grainOf.bend, grainOf.bend, units)
  return [
    broad * grainOf.broad + streak * grainOf.streak + fibre * grainOf.fibre - ring * grainOf.ring,
    fibre * grainOf.depth - ring * grainOf.groove,
  ]
}

export const woodRelief = (col: number, row: number, units: number) => grain(col, row, grainOf.lines, units)

export function plankRelief(col: number, row: number, laying: Laying, units: number): Relief {
  const length = laying === "herringbone" ? plank.short : plank.length
  const p = pieceOf(col, row, length, laying, true, units)
  const seam = 1 - smooth(clamp((p.edge - plank.seam) / plank.soft))
  const [tone, height] = grain(p.along + p.id * units, p.across, plank.lines, units)
  return [tone + (p.id - 1 / 2) * plank.tone - seam * plank.dark, height - seam * plank.depth]
}

export function tileRelief(col: number, row: number, laying: Laying, units: number): Relief {
  const p = pieceOf(col, row, laying === "grid" ? 1 : ceramic.long, laying, false, units)
  const joint = 1 - smooth(clamp((p.edge - ceramic.grout) / ceramic.soft))
  const glaze = noise(col, row, 1, 1, units)
  return [
    (p.id - 1 / 2) * ceramic.tone + glaze * ceramic.glaze - joint * ceramic.dark,
    glaze * ceramic.wave - joint * ceramic.depth,
  ]
}

export function concreteRelief(col: number, row: number, units: number): Relief {
  const fine = noise(col, row, concrete.fineRate, concrete.fineRate, units)
  const cloud =
    noise(col, row, 1, 1, units) * concrete.broad +
    noise(col, row, concrete.middleRate, concrete.middleRate, units) * concrete.middle +
    fine * concrete.fine
  const [x, y] = [col * concrete.holes, row * concrete.holes]
  const [i, j] = [Math.floor(x), Math.floor(y)]
  const cells = units * concrete.holes
  const [ci, cj] = [wrap(i, cells), wrap(j, cells)]
  const open = hash(ci, cj, seeds.pinhole) < concrete.share
  const cx = concrete.low + hash(ci, cj, seeds.spread) * concrete.span,
    cy = concrete.low + hash(cj, ci, seeds.spread) * concrete.span
  const hole = open ? smooth(clamp((concrete.pore - Math.hypot(x - i - cx, y - j - cy)) / concrete.soft)) : 0
  return [cloud - hole * concrete.hole, fine * concrete.grit - hole * concrete.depth]
}

function chips(col: number, row: number, rate: number, share: number, least: number, spread: number, units: number) {
  const [x, y] = [col * rate, row * rate]
  const cells = units * rate
  for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++)
    for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++) {
      const [ci, cj] = [wrap(i, cells), wrap(j, cells)]
      if (hash(ci, cj, seeds.chip) >= share) continue
      const pick = hash(cj, ci, seeds.chip)
      const cx = i + 1 / 2 + (hash(ci, cj, seeds.spread) - 1 / 2) * terrazzo.jitter,
        cy = j + 1 / 2 + (hash(cj, ci, seeds.spread) - 1 / 2) * terrazzo.jitter
      const turn = pick * tau
      const [dx, dy] = [x - cx, y - cy]
      const u = Math.abs(dx * Math.cos(turn) + dy * Math.sin(turn)),
        v = Math.abs(dy * Math.cos(turn) - dx * Math.sin(turn)) / (1 - terrazzo.squash * hash(ci, cj, seeds.speck))
      const r = least + hash(ci, cj, seeds.row) * spread
      const angle = Math.atan2(v, u) + pick * tau * terrazzo.turns
      const rough =
        1 +
        Math.sin(terrazzo.oval * angle) * terrazzo.lobe +
        Math.sin(terrazzo.facets * angle + pick * tau) * terrazzo.facet
      const d = Math.max(u, v, (u + v) * terrazzo.corner) * rough
      const cover = smooth(clamp((r - d) / terrazzo.soft))
      if (cover > 0) return chipTones[Math.floor(pick * chipTones.length)]! * cover
    }
  return 0
}

export function terrazzoRelief(col: number, row: number, units: number): Relief {
  const matrix = noise(col, row, terrazzo.matrixRate, terrazzo.matrixRate, units) * terrazzo.matrix
  const big = chips(col, row, 1, terrazzo.bigOdds, terrazzo.bigLeast, terrazzo.bigSpread, units)
  const tone =
    big || chips(col, row, terrazzo.smallRate, terrazzo.smallOdds, terrazzo.smallLeast, terrazzo.smallSpread, units)
  return [matrix + tone, tone * terrazzo.depth]
}

export function quartzRelief(col: number, row: number, units: number): Relief {
  const bentCol = col + noise(col, row, quartz.warpRate, quartz.warpRate, units) * quartz.warp,
    bentRow = row + noise(row, col, quartz.warpRate, quartz.warpRate, units) * quartz.warp
  const layer = (rate: number, amount: number, seed: number) => {
    const [x, y] = [bentCol * rate, bentRow * rate]
    const [i, j] = [Math.floor(x), Math.floor(y)]
    const cells = units * rate
    const [ci, cj] = [wrap(i, cells), wrap(j, cells)]
    const cx = quartz.low + hash(ci, cj, seed) * quartz.span,
      cy = quartz.low + hash(cj, ci, seed) * quartz.span
    if (hash(cj, ci, seed ^ seeds.row) > quartz.share) return 0
    const spot = quartz.spot * (quartz.least + (1 - quartz.least) * hash(ci, cj, seed ^ seeds.spread))
    const cover = smooth(clamp((spot - Math.hypot(x - i - cx, y - j - cy)) / quartz.soft))
    const shade = hash(ci, cj, seed + 1)
    const value = shade > quartz.bright ? quartz.glint : (shade - 1 / 2) * 2
    return cover * value * amount
  }
  const cloud = noise(col, row, quartz.cloudRate, quartz.cloudRate, units) * quartz.cloud
  const tone = cloud + layer(quartz.rate, quartz.speck, seeds.speck) + layer(quartz.fineRate, quartz.fine, seeds.chip)
  return [tone, tone * quartz.depth]
}
