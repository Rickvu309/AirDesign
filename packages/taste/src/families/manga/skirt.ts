import { combinePaths } from "@airdesign/doom"
import { counts } from "../../tree/index.js"
import { mangaFacts as f } from "./facts.js"
import { type Bottom } from "./garments.js"
import { type Stroke } from "./ink.js"
import { across, darker, fine, grown, lerp, quad, union, unitOf, within } from "./outline.js"
import { type Skeleton, sides } from "./skeleton.js"
import { type Vec3, type View, apply, flat, plus, project, scaled } from "./view.js"

const k = counts({
  half: 0.5,
  drop: 0.35,
  room: 0.22,
  depth: 0.8,
  tuck: 0.93,
  band: 0.52,
  bandDeep: 0.34,
  lift: 0.06,
  knee: 1.02,
  sag: 0.3,
  lap: 0.32,
  hug: 0.6,
  upright: 0.3,
  seen: 0.35,
  hipsIn: 0.08,
  turned: 0.15,
  pleat: 0.15,
  traced: 8,
})

type Skirt = Extract<Bottom, { kind: "skirt" }>

export function skirtOf(skirt: Skirt, skeleton: Skeleton, view: View, light: number | undefined, hips: string) {
  const j = skeleton.joints
  const girth = skeleton.build.girth
  const waist = lerp(j.pelvis.at, j.spine.at, skirt.waist)
  const x = apply(j.pelvis.turn, [1, 0, 0])
  const z = apply(j.pelvis.turn, [0, 0, 1])
  const bones = sides.map((s) => {
    const [hip, knee] = [j[`${s}Hip`].at, j[`${s}Knee`].at]
    const bone: Vec3 = [knee[0] - hip[0], knee[1] - hip[1], knee[2] - hip[2]]
    const tilt = 1 - Math.abs(bone[1]) / (Math.hypot(...bone) || 1)
    const level = Math.max(0, (tilt - k.upright) / (1 - k.upright))
    const reach = skirt.length + (k.knee - skirt.length) * level
    return { at: lerp(hip, knee, reach), front: apply(j[`${s}Hip`].turn, [0, 0, 1]), level }
  })
  const [left, right] = [bones[0]!, bones[1]!]
  const hem = scaled(plus(left.at, right.at), k.half)
  const level = (left.level + right.level) * k.half
  const axisLength = Math.hypot(waist[0] - hem[0], waist[1] - hem[1], waist[2] - hem[2]) || 1
  const spread = Math.hypot(left.at[0] - right.at[0], left.at[1] - right.at[1], left.at[2] - right.at[2]) / 2
  const drop = Math.min(1, axisLength / (skeleton.build.thigh * skirt.length + girth * k.drop))
  const rx = Math.max(skirt.flare * girth * drop, spread + girth * k.room)
  const rz = girth * (skirt.flare * k.depth + (k.lap - skirt.flare * k.depth) * level)
  const count = skirt.pleats * 2
  const pleated = (skirt.tuck ?? k.tuck) < 1
  const rim = Array.from({ length: count + 1 }, (_, i) => {
    const a = (i / count) * Math.PI * 2
    const [c, s] = [Math.cos(a), Math.sin(a)]
    const inner = pleated && i % 2 === 1
    const tuck = inner ? (skirt.tuck ?? k.tuck) : 1
    const share = (c + 1) * k.half
    const centre = lerp(right.at, left.at, share)
    const front = lerp(right.front, left.front, share)
    const top = plus(waist, plus(scaled(x, c * girth * k.band), scaled(z, s * girth * k.bandDeep)))
    const sag: Vec3 = [0, -girth * k.sag * level, 0]
    const under = s < 0 ? 1 - level : 1
    const out = plus(scaled(x, c * (rx - spread) * tuck * (1 - level * k.hug)), scaled(front, s * under * rz * tuck))
    const hang = plus(plus(centre, out), sag)
    const low = inner ? lerp(hang, top, k.lift) : hang
    const [, , facing] = project(plus(scaled(x, c), scaled(z, s)), view)
    return { top: flat(top, view), low: flat(low, view), facing, normal: [c, s] as const }
  })
  const panels = rim.slice(0, -1).map((at, i) => ({ at, next: rim[i + 1]!, i }))
  const seen = panels.filter(({ at, next }) => at.facing + next.facing > -k.seen)
  const band = flat(waist, view)
  const spine = flat(j.spine.at, view)
  const below = across(band, unitOf([band[0] - spine[0], band[1] - spine[1]], [0, 1]), flat(j.pelvis.at, view))
  const cone = union(panels.map(({ at, next }) => quad([at.top, next.top, next.low, at.low])))
  const d = union([
    ...seen.map(({ at, next }) => quad([at.top, next.top, next.low, at.low])),
    within(within(grown(hips, -girth * k.hipsIn), below), cone),
  ])
  const strokes: Stroke[] = [{ name: "Skirt", d, fill: skirt.paint, stroke: "ink" }]
  if (light !== undefined) {
    const rad = (light * Math.PI) / f.halfTurn
    const dark = panels
      .filter(({ at, next }) => at.facing + next.facing > 0)
      .filter(({ at, next }) => {
        const [c, s] = [(at.normal[0] + next.normal[0]) / 2, (at.normal[1] + next.normal[1]) / 2]
        const [nx] = project(plus(scaled(x, c), scaled(z, s)), view)
        return nx * Math.cos(rad) < -k.turned
      })
      .map(({ at, next }) => quad([at.top, next.top, next.low, at.low]))
    const shade = dark.length === 0 ? "" : combinePaths("intersect", [union(dark), d], fine)
    if (shade.length > k.traced) strokes.push({ name: "Skirt shadow", d: shade, fill: darker(skirt.paint) })
  }
  for (const { at } of panels.filter(({ at, i }) => pleated && i % 2 === 1 && at.facing > k.pleat))
    strokes.push({ name: "Pleat", d: `M${at.top.join(" ")}L${at.low.join(" ")}`, stroke: "ink" })
  return strokes
}
