import { pathSegments } from "@airdesign/doom"
import { counts } from "../../tree/index.js"
import { mangaFacts as f } from "./facts.js"
import { type Paint, type Piece, type Stroke, loop, mapped } from "./ink.js"
import {
  across,
  capOf,
  closed,
  cut,
  darker,
  eased,
  grown,
  lerp,
  pointsOf,
  shadowOf,
  softened,
  solid,
  union,
  unitOf,
  within,
} from "./outline.js"
import { type Skeleton, sides } from "./skeleton.js"
import { skirtOf } from "./skirt.js"
import { type Flat, type Vec3, type View, apply, flat, plus, project } from "./view.js"

type Top = {
  readonly sleeve: number
  readonly ease: number
  readonly hem: number
  readonly paint: Paint
  readonly tails?: readonly string[]
  readonly open?: readonly string[]
}
export type Bottom =
  | {
      readonly kind: "skirt"
      readonly paint: Paint
      readonly waist: number
      readonly flare: number
      readonly length: number
      readonly pleats: number
      readonly tuck?: number
    }
  | { readonly kind: "trousers"; readonly paint: Paint; readonly ease: number; readonly hem: number }
export type Clothes = { readonly top?: Top; readonly bottom?: Bottom }

const g = counts({
  traced: 8,
  reaching: 0.6,
  aheadNear: 0.3,
  aheadMid: 0.6,
  aheadFar: 0.9,
  shoulder: 0.7,
  cap: 0.17,
  capSpread: 1.3,
  capLift: 0.1,
  capReach: 2.4,
  sleeveShadow: 0.07,
  armShadow: 0.06,
  behind: 0.25,
  hip: 0.3,
  hipLift: 0.2,
  swing: 0.35,
  cuffReach: 0.25,
  upright: 0.5,
  legShadow: 0.09,
  seatIn: 0.1,
  seatClose: 0.05,
  seatShadow: 0.12,
  neckUp: 0.1,
  neckOut: 0.06,
  collar: 10,
  collarWide: 0.15,
  collarTall: 0.12,
  round: 0.1,
  topShadow: 0.2,
  slotHigh: 0.6,
  slotStep: 0.3,
  slotLow: 0.3,
  skirtShade: 0.1,
  hand: 0.01,
})

export function clothe(
  pieces: readonly Piece[],
  skeleton: Skeleton,
  view: View,
  light: number | undefined,
  clothes: Clothes,
): Piece[] {
  let next = pieces.map((piece) => ({ ...piece, strokes: [...piece.strokes] }))
  const index = (name: string) => next.findIndex((piece) => piece.strokes[0]?.name === name)
  const take = (name: string) => next[index(name)]?.strokes[0]?.d ?? ""
  const girth = skeleton.build.girth
  const lit = light !== undefined && Number.isFinite(light)
  const shadow = (name: string, d: string, paint: Paint | undefined, reach: number): Stroke[] => {
    if (!lit || paint === "ink" || paint === "shade") return []
    const shade = shadowOf(d, light, reach)
    return shade.length === 0 ? [] : [{ name, d: shade, fill: darker(paint) }]
  }
  const top = clothes.top
  const bottom = clothes.bottom
  const hipsLoft = take("Hips")
  const caps: string[] = []
  const seat: string[] = []
  const worn: Stroke[] = []
  const seated: number[] = []
  const j = skeleton.joints
  const outline = ["Chest", "Waist", "Hips"].flatMap((name) => [pointsOf(take(name))])
  const inside = ([px, py]: Flat) =>
    outline.some((ring) => {
      let hit = false
      for (let i = 0, k = ring.length - 1; i < ring.length; k = i++) {
        const [a, b] = [ring[i]!, ring[k]!]
        if (a[1] > py !== b[1] > py && px < ((b[0] - a[0]) * (py - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit
      }
      return hit
    })
  const middle = project(j.chest.at, view)[2]
  const ahead = (point: Vec3) => {
    const [px, py, depth] = project(point, view)
    return depth > middle && inside([px, py])
  }
  const beside: number[] = []
  const before: number[] = []
  const hidden: number[] = []
  for (const s of sides) {
    const title = s === "left" ? "Left" : "Right"
    const [upper, fore] = [index(`${title} upper arm`), index(`${title} forearm`)]
    if (upper < 0 || fore < 0) continue
    const bare = union([take(`${title} upper arm`), take(`${title} forearm`)])
    const reaching =
      project(j[`${s}Wrist`].at, view)[2] - project(j[`${s}Shoulder`].at, view)[2] > skeleton.build.upper * g.reaching
    const crossing =
      reaching ||
      [g.aheadNear, g.aheadMid, g.aheadFar].some((t) => ahead(lerp(j[`${s}Elbow`].at, j[`${s}Wrist`].at, t))) ||
      ahead(lerp(j[`${s}Shoulder`].at, j[`${s}Elbow`].at, g.shoulder))
    const cap = capOf(skeleton, view, [`${s}Shoulder`, `${s}Elbow`, "neck"], girth * g.cap, [
      g.capSpread,
      g.capLift,
      g.capReach,
    ])
    const trim = crossing ? "" : cap
    const covered = top === undefined ? bare : eased(bare, top.ease)
    const [shoulderAt, elbowAt] = [flat(j[`${s}Shoulder`].at, view), flat(j[`${s}Elbow`].at, view)]
    const up = j[`${s}Elbow`].at[1] > j[`${s}Shoulder`].at[1]
    const lifted = unitOf([elbowAt[0] - shoulderAt[0], elbowAt[1] - shoulderAt[1]], [0, 1])
    const shoulderCap = within(eased(take(`${title} upper arm`), top?.ease ?? 0), cap)
    caps.push(up ? within(shoulderCap, across(shoulderAt, lifted, elbowAt)) : shoulderCap)
    let arm = cut(bare, trim)
    const own = next[fore]!.strokes
    const strokes: Stroke[] = []
    if (top !== undefined) {
      const [from, to] =
        top.sleeve > 1 ? ([`${s}Elbow`, `${s}Wrist`] as const) : ([`${s}Shoulder`, `${s}Elbow`] as const)
      const t = top.sleeve > 1 ? top.sleeve - 1 : top.sleeve
      const a = flat(lerp(j[from].at, j[to].at, t), view)
      const b = flat(j[to].at, view)
      const bone = unitOf([b[0] - a[0], b[1] - a[1]], [0, 1])
      const sleeve = cut(within(covered, across(a, bone, flat(j[from].at, view))), trim)
      arm = cut(arm, sleeve)
      if (sleeve.length > g.traced) {
        strokes.push({ name: `${title} sleeve`, d: sleeve, fill: top.paint, stroke: "ink" })
        strokes.push(...shadow(`${title} sleeve shadow`, sleeve, top.paint, girth * g.sleeveShadow))
      }
    }
    strokes.unshift({ ...own[0]!, d: arm }, ...shadow(`${title} arm shadow`, arm, own[0]!.fill, girth * g.armShadow))
    const depth = Math.max(next[upper]!.depth, next[fore]!.depth)
    const raise = depth - next[fore]!.depth
    const team = next[fore]!.group
    next = next.map((piece, i) =>
      i !== fore && team !== undefined && piece.group === team ? { ...piece, depth: piece.depth + raise } : piece,
    )
    ;(crossing ? before : beside).push(fore)
    const [wx, wy, wz] = project(j[`${s}Wrist`].at, view)
    if (!crossing && wz < middle - girth * g.behind && inside([wx, wy])) hidden.push(fore)
    next[fore] = { ...next[fore]!, depth, strokes: [...strokes, ...own.slice(1), ...next[upper]!.strokes.slice(1)] }
    const hand = next.findIndex((piece) => piece.strokes.some((each) => each.name === `${title} palm`))
    if (hand >= 0)
      next[hand] = {
        ...next[hand]!,
        strokes: next[hand]!.strokes.map((each) =>
          each.name === `${title} palm` ? { ...each, d: union([each.d, arm]) } : each,
        ),
      }
    const [thigh, shin] = [index(`${title} thigh`), index(`${title} shin`)]
    if (thigh < 0 || shin < 0) continue
    const leg = union([take(`${title} thigh`), take(`${title} shin`)])
    const ends = [`${s}Hip`, `${s}Knee`, "spine"] as const
    const hip = capOf(skeleton, view, ends, girth * g.hip, [1, g.hipLift, g.capReach])
    const [hipAt, kneeAt] = [j[`${s}Hip`].at, j[`${s}Knee`].at]
    const turn = j.pelvis.turn
    const reach = [0, 1, 2].reduce((sum, k) => sum + turn[k]![2] * (kneeAt[k]! - hipAt[k]!), 0)
    const joined = bottom?.kind === "trousers" && reach < skeleton.build.thigh * g.swing
    const legs: Stroke[] = [{ ...next[shin]!.strokes[0]!, d: cut(leg, hip) }]
    const details = [...next[shin]!.strokes.slice(1), ...next[thigh]!.strokes.slice(1)]
    if (bottom?.kind === "trousers") {
      const a = flat(lerp(j[`${s}Knee`].at, j[`${s}Ankle`].at, bottom.hem), view)
      const b = flat(j[`${s}Ankle`].at, view)
      const bone = unitOf([b[0] - a[0], b[1] - a[1]], [0, 1])
      const foot = across(a, bone, flat(j[`${s}Toe`].at, view), girth * g.cuffReach)
      const [knee, ankle] = [flat(j[`${s}Knee`].at, view), flat(j[`${s}Ankle`].at, view)]
      const hipFlat = flat(j[`${s}Hip`].at, view)
      const folded = (knee[0] - hipFlat[0]) * (ankle[0] - knee[0]) + (knee[1] - hipFlat[1]) * (ankle[1] - knee[1]) < 0
      const upright = !folded && Math.hypot(ankle[0] - knee[0], ankle[1] - knee[1]) > skeleton.build.shin * g.upright
      const trouser = upright ? cut(eased(leg, bottom.ease), foot) : eased(leg, bottom.ease)
      legs[0] = { ...legs[0]!, d: cut(legs[0]!.d, trouser) }
      if (joined) {
        seat.push(trouser)
        worn.push(...details)
      } else {
        const open = cut(trouser, within(hip, eased(hipsLoft, bottom.ease)))
        legs.push({ name: `${title} trouser leg`, d: open, fill: bottom.paint, stroke: "ink" })
        legs.push(...shadow(`${title} trouser shadow`, open, bottom.paint, girth * g.legShadow))
      }
    }
    next[shin] = {
      ...next[shin]!,
      depth: Math.max(next[shin]!.depth, next[thigh]!.depth),
      strokes: [...legs, ...(joined ? [] : details)],
    }
    if (joined) seated.push(next[shin]!.depth)
  }
  const hips = index("Hips")
  if (hips >= 0) {
    const own = next[hips]!.strokes
    const trousers = bottom?.kind === "trousers" ? bottom : undefined
    const kept = trousers === undefined ? grown(own[0]!.d, -girth * g.seatIn) : eased(own[0]!.d, trousers.ease)
    const d = solid(closed(union([kept, ...seat]), girth * g.seatClose))
    const paint = trousers?.paint ?? own[0]!.fill
    next[hips] = {
      ...next[hips]!,
      depth: Math.max(next[hips]!.depth, ...seated.map((depth) => depth + f.smallest)),
      strokes: [
        { ...own[0]!, d, ...(paint === undefined ? {} : { fill: paint }) },
        ...(trousers === undefined ? [] : shadow("Seat shadow", d, paint, girth * g.seatShadow)),
        ...own.slice(1),
        ...worn,
      ],
    }
  }
  const chest = index("Chest")
  if (chest >= 0) {
    const pelvis = flat(j.pelvis.at, view)
    const spine = flat(j.spine.at, view)
    const hemAt = flat(lerp(j.pelvis.at, j.spine.at, top?.hem ?? 1), view)
    const lap = within(hipsLoft, across(hemAt, unitOf([pelvis[0] - spine[0], pelvis[1] - spine[1]], [0, 1]), spine))
    const [nx, ny] = flat(plus(j.neck.at, apply(j.neck.turn, [0, girth * g.neckUp, girth * g.neckOut])), view)
    const collar = loop(
      Array.from({ length: g.collar }, (_, i): Flat => {
        const a = (i / g.collar) * Math.PI * 2
        return [nx + Math.cos(a) * girth * g.collarWide, ny + Math.sin(a) * girth * g.collarTall]
      }),
    )
    const whole = softened(
      closed(
        eased(union([take("Chest"), take("Waist"), lap, ...caps, ...(top?.tails ?? []).map(take)]), top?.ease ?? 0),
        girth * g.round,
      ),
      girth * g.round,
    )
    const opened = cut(whole, collar)
    const body =
      pointsOf(opened).length > 0 && pathSegments(opened).filter((each) => each.kind === "move").length === 1
        ? opened
        : whole
    const paint = top?.paint ?? next[chest]!.strokes[0]!.fill
    const strokes: Stroke[] = [
      { ...next[chest]!.strokes[0]!, d: body, ...(paint === undefined ? {} : { fill: paint }) },
    ]
    strokes.push(...shadow("Top shadow", body, paint, girth * g.topShadow))
    const waist = index("Waist")
    const under = bottom?.kind === "trousers" ? index("Hips") : index("Skirt")
    const depth = Math.max(
      next[chest]!.depth,
      waist < 0 ? -Infinity : next[waist]!.depth,
      under < 0 ? -Infinity : next[under]!.depth + f.smallest * 2,
    )
    for (const arm of [...beside, ...before]) {
      const gap = depth - next[arm]!.depth
      const floor = (under < 0 ? depth : Math.min(depth, next[under]!.depth)) - f.smallest
      const lift = hidden.includes(arm)
        ? Math.min(0, floor - next[arm]!.depth)
        : beside.includes(arm)
          ? Math.min(
              depth - f.smallest * (g.slotHigh - g.slotStep * beside.indexOf(arm)),
              Math.max(
                next[arm]!.depth,
                under < 0
                  ? -Infinity
                  : next[under]!.depth + f.smallest * (g.slotLow + g.slotStep * beside.indexOf(arm)),
              ),
            ) - next[arm]!.depth
          : Math.max(0, gap + f.smallest)
      const group = next[arm]!.group
      next = next.map((piece, i) =>
        i === arm || (group !== undefined && piece.group === group) ? { ...piece, depth: piece.depth + lift } : piece,
      )
    }
    next[chest] = {
      ...next[chest]!,
      depth,
      strokes: [
        ...strokes,
        ...[...next[chest]!.strokes.slice(1), ...(waist < 0 ? [] : next[waist]!.strokes.slice(1))].flatMap((each) => {
          if (each.fill === undefined) return [each]
          const kept = within(each.d, body)
          return kept.length > g.traced ? [{ ...each, d: kept }] : []
        }),
      ],
    }
  }
  for (const s of sides) {
    const title = s === "left" ? "Left" : "Right"
    const panel = (top?.open ?? []).find((name) => name.startsWith(title))
    const [at, shin] = [panel === undefined ? -1 : index(panel), index(`${title} shin`)]
    if (at < 0 || shin < 0) continue
    const own = next[at]!.strokes
    next[at] = {
      ...next[at]!,
      depth: Math.min(next[at]!.depth, next[shin]!.depth, hips < 0 ? Infinity : next[hips]!.depth) - f.smallest,
      strokes: [
        own[0]!,
        ...shadow(`${own[0]!.name} shadow`, own[0]!.d, own[0]!.fill, girth * g.legShadow),
        ...own.slice(1),
      ],
    }
  }
  const skirt = index("Skirt")
  if (skirt >= 0 && bottom?.kind === "skirt") {
    const drawn = skirtOf(bottom, skeleton, view, lit ? light : undefined, hipsLoft)
    next[skirt] = { ...next[skirt]!, strokes: [...drawn, ...next[skirt]!.strokes.slice(1)] }
    if (lit) {
      const below = mapped(drawn[0]!.d, (px, py) => [px, py + girth * g.skirtShade])
      for (const s of sides) {
        const shin = index(`${s === "left" ? "Left" : "Right"} shin`)
        if (shin < 0) continue
        const under = within(next[shin]!.strokes[0]!.d, below)
        if (under.length > g.traced)
          next[shin] = {
            ...next[shin]!,
            strokes: [
              next[shin]!.strokes[0]!,
              { name: "Skirt shade", d: under, fill: "shade" },
              ...next[shin]!.strokes.slice(1),
            ],
          }
      }
    }
  }
  for (const s of sides) {
    const fore = next.findIndex((piece) => piece.strokes[0]?.name === `${s === "left" ? "Left" : "Right"} forearm`)
    const team = next[fore]?.group
    if (team === undefined) continue
    const mates = next.filter((piece, i) => i !== fore && piece.group === team)
    const base = Math.min(...mates.map(({ depth }) => depth))
    next = next.map((piece, i) =>
      i !== fore && piece.group === team
        ? { ...piece, depth: next[fore]!.depth + f.smallest * g.hand + piece.depth - base }
        : piece,
    )
  }
  const gone = new Set([
    "Waist",
    ...(top?.tails ?? []),
    ...sides.flatMap((s) => [
      `${s === "left" ? "Left" : "Right"} upper arm`,
      `${s === "left" ? "Left" : "Right"} thigh`,
    ]),
  ])
  next = next.filter((piece) => !gone.has(piece.strokes[0]?.name ?? ""))
  return next
}
