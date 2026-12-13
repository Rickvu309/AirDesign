import art from "./art.json" with { type: "json" }
import { type Paint, type Stroke, evened, hull, loop, taper } from "./ink.js"
import { type Flat, type Vec3, type View, apply, flat, turnOf } from "./view.js"

const hair = art.hair
const inks = { black: "ink", white: "paper", tone: "tone", shade: "shade" } satisfies Record<string, Paint>

export type HairStyle = keyof typeof hair.styles
export type HairInk = keyof typeof inks
export const hairStyles = Object.keys(hair.styles) as readonly HairStyle[]
export const hairInks = Object.keys(inks) as readonly HairInk[]
export type HairArt = { readonly behind: readonly Stroke[]; readonly front: readonly Stroke[] }

const ring = (count: number) => Array.from({ length: count }, (_, i) => (i / count) * Math.PI * 2)
const shell = (grow: number) => {
  const { rings, bands, across, up, deep, lift, back } = hair.shell
  return ring(rings).flatMap((a) =>
    bands.map((b): Vec3 => {
      const c = Math.cos(b)
      return [Math.cos(a) * across * grow * c, lift + Math.sin(b) * up * grow, Math.sin(a) * deep * grow * c + back]
    }),
  )
}

export function drawHair(style: HairStyle, colour: HairInk, view: View): HairArt {
  const s = hair.styles[style]
  const fill = inks[colour]
  const seen = (p: Vec3): Flat => flat(p, view)
  const facing = (n: Vec3) => apply(turnOf(view), n)[2]
  const { mass: m, crown: c, bangs: b, locks: l } = hair
  const mass: Vec3[] = shell(m.grow).filter(([, up]) => up > m.floor)
  for (const a of ring(m.ring)) {
    const [across, deep] = [Math.cos(a), Math.sin(a)]
    if (deep > m.front) continue
    const flare = s.spread + (s.ends < m.long ? m.flare : 0)
    mass.push(
      [across * flare, s.ends, deep * flare * m.depth + m.back],
      [across * flare * m.mid, (s.ends + m.midDrop) / 2, deep * flare + m.midBack],
    )
  }
  const back: Stroke = { name: "Hair back", d: loop(evened(hull(mass.map(seen)))), fill, stroke: "ink" }
  const crown = shell(c.grow).filter(
    ([across, up, deep]) =>
      up > c.floor || (deep < c.nape && up > c.low && facing([across, 0, deep + c.lean]) > c.least),
  )
  const cap: Stroke = { name: "Hair", d: loop(evened(hull(crown.map(seen)))), fill, stroke: "ink" }
  const clump = (name: string, path: readonly Vec3[], lines: readonly number[]): readonly Stroke[] => {
    const middle = path[Math.floor(path.length / 2)]!
    if (facing([middle[0], 0, middle[2]]) < hair.hidden) return []
    return [{ name, d: taper(path.map(seen), lines), fill, stroke: "ink" }]
  }
  const bangs = Array.from({ length: s.count }, (_, i) => {
    const t = ((i / (s.count - 1)) * 2 - 1) * b.reach
    const [across, deep] = [Math.sin(t), Math.cos(t)]
    const drop = s.bangs + Math.abs(t) * b.fan + (i % 2) * b.step
    const at = ([wide = 0, up = 0, far = 0]: readonly number[]): Vec3 => [across * wide, up, deep * far]
    const [tipWide = 0, tipFar = 0] = b.tip
    return clump("Bangs", [at(b.root), at(b.bend), [across * tipWide, drop, deep * tipFar]], b.lines)
  })
  const locks = [1, -1].map((side) =>
    clump(
      "Hair lock",
      l.path.map(([wide = 0, up = 0, far = 0], i, all): Vec3 => [
        side * wide,
        i === all.length - 1 ? s.locks : up,
        far,
      ]),
      l.lines,
    ),
  )
  return { behind: [back], front: [cap, ...locks.flat(), ...bangs.flat()] }
}
