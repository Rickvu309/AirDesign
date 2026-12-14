import { pathSegments } from "@airdesign/doom"
import { rates } from "./rates.js"
import { black, white } from "./sample-art.js"

type Pt = readonly [number, number]
type Box = { readonly w: number; readonly h: number }
type Mark = { readonly name: string; readonly d: string }
type Colour = `#${string}` | `{${string}}`
export type Palette = {
  readonly base: Colour
  readonly accent: Colour
  readonly shadow: Colour
  readonly rim: Colour
  readonly skyTop: Colour
  readonly skyBottom: Colour
}
export type FxStroke = {
  readonly name: string
  readonly d: string
  readonly fill: "ink" | "paper"
  readonly color: Colour
  readonly opacity: number
  readonly blur?: number
}

const grain = (i: number) => {
  const n = Math.sin(i * rates.grainSlope) * rates.grainScale
  return n - Math.floor(n)
}
const num = (v: number) => {
  const t = (Math.round(v * rates.roundHundred) / rates.roundHundred).toString()
  return t.startsWith("0.") ? t.slice(1) : t.startsWith("-0.") ? `-${t.slice(2)}` : t
}
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]]
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]]
const mul = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k]
const len = (a: Pt) => Math.hypot(a[0], a[1])
const unit = (a: Pt): Pt => {
  const l = len(a) || 1
  return [a[0] / l, a[1] / l]
}
const perp = (a: Pt): Pt => [-a[1], a[0]]
const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const at = (c: Pt, angle: number, radius: number): Pt => [
  c[0] + Math.cos(angle) * radius,
  c[1] + Math.sin(angle) * radius,
]

function poly(points: readonly Pt[]): string {
  if (points.length < rates.minRing) return ""
  return `${points.map((p, i) => `${i === 0 ? "M" : "L"}${num(p[0])} ${num(p[1])}`).join("")}Z`
}

function circle(c: Pt, r: number): string {
  const k = r * rates.circleKappa
  const [x, y] = c
  const arc = (a: number, b: number, c1: number, d: number, u: number, v: number) =>
    `C${num(x + a)} ${num(y + b)} ${num(x + c1)} ${num(y + d)} ${num(x + u)} ${num(y + v)}`
  return `M${num(x + r)} ${num(y)}${arc(r, k, k, r, 0, r)}${arc(-k, r, -r, k, -r, 0)}${arc(-r, -k, -k, -r, 0, -r)}${arc(k, -r, r, -k, r, 0)}Z`
}

function ribbon(spine: readonly Pt[], widthAt: (t: number) => number): string {
  if (spine.length < 2) return ""
  const left: Pt[] = []
  const right: Pt[] = []
  for (let i = 0; i < spine.length; i++) {
    const prev = spine[Math.max(0, i - 1)]!
    const next = spine[Math.min(spine.length - 1, i + 1)]!
    const n = unit(perp(sub(next, prev)))
    const w = widthAt(spine.length === 1 ? 0 : i / (spine.length - 1)) / 2
    left.push(add(spine[i]!, mul(n, w)))
    right.push(add(spine[i]!, mul(n, -w)))
  }
  return poly([...left, ...right.toReversed()])
}

function tube(spine: readonly Pt[], width: number): string {
  let d = ""
  for (let i = 0; i < spine.length - 1; i++) {
    const a = spine[i]!
    const b = spine[i + 1]!
    const n = mul(unit(perp(sub(b, a))), width / 2)
    d += poly([add(a, n), add(b, n), sub(b, n), sub(a, n)])
  }
  return d
}

function bow(a: Pt, b: Pt, bend: number, steps: number): Pt[] {
  const n = unit(perp(sub(b, a)))
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    return add(lerp(a, b, t), mul(n, Math.sin(t * Math.PI) * bend))
  })
}

function jag(a: Pt, b: Pt, steps: number, amp: number, seed: number): Pt[] {
  const out = [a]
  for (let i = 1; i < steps; i++) {
    const t = i / steps
    const kick = (grain(seed + i * rates.jagStride) - rates.half) * amp * (rates.jagFloor + Math.sin(t * Math.PI))
    out.push(add(lerp(a, b, t), mul(unit(perp(sub(b, a))), kick)))
  }
  out.push(b)
  return out
}

const pointsOf = (d: string): Pt[] =>
  pathSegments(d).flatMap((s) => (s.kind === "close" ? [] : [[s.to.x, s.to.y] as Pt]))

function farthest(points: readonly Pt[]): { a: Pt; b: Pt; span: number } | undefined {
  let best = 0
  let pair: { a: Pt; b: Pt; span: number } | undefined
  for (let i = 0; i < points.length; i++)
    for (let j = i + 1; j < points.length; j++) {
      const span = len(sub(points[i]!, points[j]!))
      if (span > best) {
        best = span
        pair = { a: points[i]!, b: points[j]!, span }
      }
    }
  return pair
}

const bladeName = (name: string) => name === "Katana" || name.toLowerCase().includes("sword")

function bladeOf(marks: readonly Mark[]): { a: Pt; b: Pt; span: number } | undefined {
  let best: { a: Pt; b: Pt; span: number } | undefined
  for (const mark of marks) {
    if (!bladeName(mark.name)) continue
    const pair = farthest(pointsOf(mark.d))
    if (pair !== undefined && (best === undefined || pair.span > best.span)) best = pair
  }
  return best
}

const paint = (name: string, d: string, color: Colour, opacity: number, blur?: number): FxStroke | undefined =>
  d === "" ? undefined : { name, d, fill: "paper", color, opacity, ...(blur === undefined ? {} : { blur }) }

const keep = (marks: readonly (FxStroke | undefined)[]): FxStroke[] => marks.filter((m) => m !== undefined)

function packed(name: string, d: string, color: Colour, opacity: number, blur?: number): FxStroke[] {
  const parts: string[] = []
  let cur = ""
  for (const piece of d.split(/(?=M)/)) {
    if (piece === "") continue
    if (cur.length + piece.length > rates.pathSplit && cur !== "") {
      parts.push(cur)
      cur = ""
    }
    cur += piece
  }
  if (cur !== "") parts.push(cur)
  return keep(parts.map((part) => paint(name, part, color, opacity, blur)))
}

function streakField(
  box: Box,
  name: string,
  color: Colour,
  opacity: number,
  band: number,
  count: number,
  share: number,
  seed: number,
): FxStroke[] {
  const dir: Pt = [Math.cos(-rates.streakAngle), Math.sin(-rates.streakAngle)]
  const across = perp(dir)
  const span = Math.hypot(box.w, box.h)
  let d = ""
  for (let i = 0; i < count; i++) {
    if (grain(seed + i) > share) continue
    const t = (i + rates.half) / count
    const jitter = (grain(seed + i + rates.jitterSeed) - rates.half) * (span / count)
    const origin = add([box.w / 2, box.h / 2], mul(across, (t - rates.half) * span * rates.streakSpread + jitter))
    const length = span * (rates.streakLength + grain(seed + i + rates.lengthSeed) * rates.lengthSpread)
    const slide = (grain(seed + i + rates.slideSeed) - rates.half) * span * rates.streakSlide
    const a = add(origin, mul(dir, slide - length / 2))
    const b = add(a, mul(dir, length))
    d += ribbon([a, b], () => band * (rates.bandFloor + grain(seed + i + rates.bandSeed) * rates.bandSpread))
  }
  return packed(name, d, color, opacity)
}

function streaks(box: Box, palette: Palette): FxStroke[] {
  const wide = box.w
  const tall = box.h
  const band = Math.max(rates.streakMin, Math.min(wide, tall) * rates.streakWeight)
  return [
    ...streakField(
      box,
      "Streak shade",
      palette.shadow,
      rates.half,
      band * rates.shadeWeight,
      rates.shadeCount,
      rates.shadeRatio,
      rates.shadeSeed,
    ),
    ...streakField(box, "Streak", palette.rim, rates.rimOpacity, band, rates.rimCount, rates.rimRatio, rates.rimSeed),
    ...streakField(
      box,
      "Streak hot",
      white,
      rates.hotOpacity,
      band * rates.hotWeight,
      rates.hotCount,
      rates.hotRatio,
      rates.hotSeed,
    ),
    ...streakField(
      box,
      "Streak front",
      white,
      rates.frontOpacity,
      band * rates.frontWeight,
      rates.frontCount,
      rates.frontRatio,
      rates.frontSeed,
    ),
  ]
}

function swooshes(box: Box, palette: Palette): FxStroke[] {
  const wide = box.w
  const tall = box.h
  const span = Math.hypot(wide, tall)
  const across = perp([Math.cos(-rates.swooshAngle), Math.sin(-rates.swooshAngle)])
  const spines = [0, 1].map((copy) => {
    const lift = (copy === 0 ? -rates.swooshLiftA : rates.swooshLiftB) * span
    const a = add(
      [
        wide * (copy === 0 ? -rates.swooshStartOut : rates.swooshStartIn),
        tall * (rates.swooshStartY + copy * rates.swooshStartStep),
      ],
      mul(across, lift * rates.swooshLiftRatio),
    )
    const b = add(
      [
        wide * (copy === 0 ? rates.swooshEndOut : rates.swooshEndIn),
        tall * (rates.swooshEndY + copy * rates.swooshEndStep),
      ],
      mul(across, lift * rates.swooshEndLift),
    )
    return bow(a, b, span * (copy === 0 ? rates.swooshBendA : -rates.swooshBendB), rates.bowSteps)
  })
  const brush = (spine: readonly Pt[], share: number, seed: number) =>
    ribbon(
      spine,
      (t) =>
        span *
        share *
        Math.sin(Math.PI * t) ** rates.brushPower *
        (rates.brushFloor +
          rates.brushWave * Math.sin(t * Math.PI * (rates.waveCount + (seed % rates.waveCount)) + seed)),
    )
  return spines.flatMap((spine, i) => [
    ...packed(
      "Swoosh glow",
      brush(spine, rates.swooshGlowRatio, i * rates.swooshSeed),
      palette.rim,
      rates.swooshGlowOpacity,
      span * rates.swooshGlowBlur,
    ),
    ...packed(
      "Swoosh",
      brush(spine, rates.swooshBodyRatio, i * rates.swooshSeed + rates.swooshSeedStep),
      palette.rim,
      rates.swooshBodyOpacity,
    ),
    ...packed(
      "Swoosh core",
      brush(spine, rates.swooshCoreRatio, i * rates.swooshSeed + rates.swooshCoreSeed),
      white,
      rates.swooshCoreOpacity,
    ),
  ])
}

function slash(line: { a: Pt; b: Pt; span: number }, palette: Palette): FxStroke[] {
  const way = unit(sub(line.b, line.a))
  const lead = line.span * rates.slashLead
  const a = add(line.a, mul(way, -lead))
  const b = add(line.b, mul(way, lead))
  const reach = len(sub(b, a))
  const taper = (share: number, seed: number) => (t: number) =>
    reach *
    share *
    Math.sin(Math.PI * t) ** rates.taperPower *
    (rates.taperFloor + grain(seed + Math.floor(t * rates.taperSteps)) * rates.half)
  return keep([
    paint(
      "Slash glow",
      ribbon(bow(a, b, reach * rates.slashGlowBow, rates.slashSteps), taper(rates.slashGlowThick, 2)),
      palette.accent,
      rates.slashGlowOpacity,
      reach * rates.slashGlowBlur,
    ),
    paint(
      "Slash",
      ribbon(bow(a, b, reach * rates.slashBodyBow, rates.slashSteps), taper(rates.slashBodyThick, rates.slashBodySeed)),
      palette.accent,
      rates.slashBodyOpacity,
    ),
    paint(
      "Slash core",
      ribbon(
        bow(line.a, line.b, 0, rates.slashCoreSteps),
        (t) => reach * rates.slashCoreThick * Math.sin(Math.PI * t) ** rates.slashCorePower,
      ),
      white,
      rates.slashCoreOpacity,
    ),
  ])
}

function bolt(from: Pt, to: Pt, palette: Palette, seed: number): FxStroke[] {
  const reach = len(sub(to, from))
  const spine = jag(from, to, rates.boltSteps, reach * rates.boltAmp, seed)
  const soft = jag(from, to, rates.boltSoftSteps, reach * rates.boltSoftAmp, seed + rates.boltSoftSeed)
  const side = unit(perp(sub(to, from)))
  const forks = [rates.forkA, rates.forkB, rates.forkC].map((t, i) => {
    const atSpine = spine[Math.min(spine.length - 1, Math.round(t * (spine.length - 1)))] ?? from
    const end = add(
      atSpine,
      add(
        mul(unit(sub(to, from)), reach * rates.forkReach),
        mul(side, reach * (i === 1 ? -rates.forkSide : rates.forkOpen + i * rates.forkStep)),
      ),
    )
    return jag(atSpine, end, rates.forkSteps, reach * rates.forkAmp, seed + rates.forkSeed + i)
  })
  return [
    ...packed(
      "Bolt glow",
      [soft, ...forks].map((each) => tube(each, Math.max(rates.boltGlowFloor, reach * rates.boltGlowTube))).join(""),
      palette.rim,
      rates.boltGlowOpacity,
      Math.max(rates.boltBlurFloor, reach * rates.boltBlurRatio),
    ),
    ...packed(
      "Bolt",
      [spine, ...forks].map((each) => tube(each, Math.max(rates.boltBodyFloor, reach * rates.boltBodyTube))).join(""),
      palette.rim,
      rates.boltBodyOpacity,
    ),
    ...packed(
      "Bolt core",
      [spine, ...forks].map((each) => tube(each, Math.max(rates.boltCoreFloor, reach * rates.boltCoreTube))).join(""),
      white,
      rates.boltCoreOpacity,
    ),
  ]
}

function debris(tip: Pt, along: Pt, palette: Palette): FxStroke[] {
  let dark = ""
  let hot = ""
  const span = Math.max(len(along), rates.debrisSpan)
  for (let i = 0; i < rates.shardCount; i++) {
    const place = add(
      tip,
      at(
        [0, 0],
        grain(i + rates.placeSeed) * Math.PI * 2,
        span * (rates.placeMin + grain(i + rates.placeSpanSeed) * rates.placeSpread),
      ),
    )
    const rot = grain(i + rates.rotSeed) * Math.PI * 2
    const long = span * (rates.shardMin + grain(i + rates.shardSeed) * rates.shardSpread)
    const slim = long * (rates.slimMin + grain(i + rates.slimSeed) * rates.slimSpread)
    const shard = poly([
      at(place, rot, long),
      at(place, rot + rates.tipAngle, slim),
      at(place, rot + Math.PI, slim * rates.tailRatio),
      at(place, rot - rates.backAngle, slim * rates.backRatio),
    ])
    if (i % rates.emberEvery === 0) hot += shard
    else dark += shard
  }
  return keep([
    paint("Debris", dark, black, rates.debrisOpacity),
    paint("Ember", hot, palette.accent, rates.emberOpacity),
  ])
}

function burst(tip: Pt, palette: Palette, reach: number): FxStroke[] {
  let rim = ""
  let hot = ""
  const count = rates.rayCount
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (grain(i) - rates.half) * rates.angleJitter
    const inner = reach * (rates.innerMin + grain(i + rates.innerSeed) * rates.innerSpread)
    const outer = reach * (rates.outerMin + grain(i + rates.outerSeed) * rates.outerSpread)
    const spread = rates.spreadMin + grain(i + rates.spreadSeed) * rates.spreadStep
    rim += poly([at(tip, angle - spread, inner), at(tip, angle, outer), at(tip, angle + spread, inner)])
    hot += poly([
      at(tip, angle - spread * rates.hotRayThick, inner),
      at(tip, angle, outer * rates.hotRayReach),
      at(tip, angle + spread * rates.hotRayThick, inner),
    ])
  }
  return [
    ...packed("Burst", rim, palette.rim, rates.burstRimOpacity),
    ...packed("Burst", hot, white, rates.burstHotOpacity),
  ]
}

function flash(tip: Pt, palette: Palette, reach: number): FxStroke[] {
  const spikes = Array.from({ length: rates.spikeCount }, (_, i) => {
    const angle = -Math.PI / 2 + (i / rates.spikeCount) * Math.PI * 2
    const arm =
      reach *
      (i % 2 === 0
        ? rates.half + grain(i) * rates.evenSpread
        : rates.oddArm + grain(i + rates.oddSeed) * rates.oddSpread)
    return poly([
      at(tip, angle - rates.spikeAngle, reach * rates.spikeInner),
      at(tip, angle, arm),
      at(tip, angle + rates.spikeAngle, reach * rates.spikeInner),
    ])
  }).join("")
  const points: Pt[] = []
  for (let i = 0; i < rates.starPoints; i++)
    points.push(
      at(
        tip,
        -Math.PI / 2 + (i * Math.PI) / rates.starStep,
        reach * (i % 2 === 0 ? rates.longPoint : rates.shortPoint),
      ),
    )
  return [
    ...packed(
      "Flash glow",
      circle(tip, reach * rates.flashDisc),
      palette.accent,
      rates.flashOpacity,
      reach * rates.flashBlur,
    ),
    ...packed("Flash", poly(points) + spikes, white, rates.starOpacity),
  ]
}

function eyes(marks: readonly Mark[], palette: Palette, box: Box): FxStroke[] {
  const wide = box.w
  const out: FxStroke[] = []
  for (const mark of marks) {
    if (mark.name !== "Iris") continue
    const pts = pointsOf(mark.d)
    if (pts.length === 0) continue
    const xs = pts.map((p) => p[0])
    const ys = pts.map((p) => p[1])
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
    if (span < rates.eyeMin || span > wide * rates.eyeMax) continue
    const c: Pt = [xs.reduce((s, v) => s + v, 0) / xs.length, ys.reduce((s, v) => s + v, 0) / ys.length]
    const glow = paint(
      "Eye bloom",
      circle(c, span * rates.bloomReach),
      palette.rim,
      rates.bloomOpacity,
      span * rates.bloomBlur,
    )
    const core = paint("Eye core", circle(c, span * rates.coreReach), white, rates.coreOpacity)
    if (glow !== undefined) out.push(glow)
    if (core !== undefined) out.push(core)
  }
  return out
}

const fallback = (box: Box) => {
  const wide = box.w
  const tall = box.h
  const a: Pt = [wide * rates.fallbackX, tall * rates.fallbackY]
  const b: Pt = [wide * rates.fallbackEndX, tall * rates.fallbackEndY]
  return { a, b, span: len(sub(b, a)) }
}

function centroid(marks: readonly Mark[]): Pt | undefined {
  let sx = 0
  let sy = 0
  let n = 0
  for (const mark of marks) {
    if (bladeName(mark.name)) continue
    for (const p of pointsOf(mark.d)) {
      sx += p[0]
      sy += p[1]
      n += 1
    }
  }
  return n === 0 ? undefined : [sx / n, sy / n]
}

export function colourFx(
  marks: readonly Mark[],
  palette: Palette,
  kinds: readonly string[],
  box: Box,
): readonly FxStroke[] {
  const asked = new Set(kinds)
  if (asked.size === 0) return []
  const wide = box.w
  const tall = box.h
  const line = bladeOf(marks) ?? fallback(box)
  const center = centroid(marks)
  const tip = center === undefined || len(sub(line.a, center)) >= len(sub(line.b, center)) ? line.a : line.b
  const along = sub(tip, tip === line.a ? line.b : line.a)
  const fromAbove = tip[1] > tall * rates.skySplit
  const sky: Pt = fromAbove
    ? [
        Math.max(
          wide * rates.skyEdge,
          Math.min(wide * rates.skyFar, tip[0] + (grain(2) - rates.half) * wide * rates.skyJitter),
        ),
        tall * rates.skyHigh,
      ]
    : [tip[0] < wide * rates.half ? wide * rates.skySideFar : wide * rates.skySideNear, tall * rates.skyLow]
  const out: FxStroke[] = []
  if (asked.has("burst")) out.push(...burst(tip, palette, Math.max(line.span, Math.min(wide, tall) * rates.burstReach)))
  if (asked.has("streak")) out.push(...streaks(box, palette))
  if (asked.has("swoosh")) out.push(...swooshes(box, palette))
  if (asked.has("slash")) out.push(...slash(line, palette))
  if (asked.has("bolt")) out.push(...bolt(sky, tip, palette, rates.boltSeed))
  if (asked.has("flash"))
    out.push(...flash(tip, palette, Math.max(line.span * rates.flashReach, Math.min(wide, tall) * rates.flashFloor)))
  if (asked.has("debris")) out.push(...debris(tip, along, palette))
  if (asked.has("eyes")) out.push(...eyes(marks, palette, box))
  return out.filter((stroke) => stroke.d.length <= rates.pathLimit)
}

const behind = new Set(["Burst", "Swoosh glow", "Swoosh", "Streak shade", "Streak", "Streak hot"])

export function ordered<F extends { readonly name: string }, D extends { readonly name: string }>(
  fx: readonly F[],
  drawn: readonly D[],
): readonly (F | D)[] {
  const back = fx.filter((stroke) => behind.has(stroke.name))
  return [...back, ...drawn, ...fx.filter((stroke) => !behind.has(stroke.name))]
}
