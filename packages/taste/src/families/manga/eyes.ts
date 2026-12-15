import type { Stroke } from "./ink.js"
import type { Flat } from "./view.js"
import { mangaFacts as facts } from "./facts.js"
import { fill, line } from "./head-art.js"
import art from "./face.json" with { type: "json" }
const { acting, styles, lid: lidShape, iris: irisArt } = art
type Beat = keyof typeof acting

const coordinates = (point: Flat, scale: number) => point.map((value) => Math.round(value * scale) / scale).join(" ")
const pair = (point: Flat) => coordinates(point, facts.thousandths)
export const warp = (d: string, move: (x: number, y: number) => Flat, scale: number = facts.thousandths) =>
  d.replace(
    /(^|[A-Z ])(-?[.0-9]+) (-?[.0-9]+)/g,
    (_, lead: string, x: string, y: string) => lead + coordinates(move(Number(x), Number(y)), scale),
  )

const oval = (x: number, y: number, w: number, h: number, n = irisArt.steps) =>
  Array.from({ length: n }, (_, i): Flat => [
    x + w * Math.cos((i * 2 * Math.PI) / n),
    y + h * Math.sin((i * 2 * Math.PI) / n),
  ])

function insideLids(shape: Flat[], rim: readonly Flat[]) {
  let points = shape
  for (const [i, [x, y]] of rim.entries()) {
    if (points.length <= 2) return ""
    const [u, v] = rim[(i + 1) % rim.length]!
    const edge = ([a, b]: Flat) => (u - x) * (b - y) - (v - y) * (a - x)
    const cut: Flat[] = []
    let prev = points.at(-1)!
    let a = edge(prev)
    for (const p of points) {
      const b = edge(p)
      if (a < 0 !== b < 0) {
        const t = a / (a - b)
        cut.push([prev[0] + t * (p[0] - prev[0]), prev[1] + t * (p[1] - prev[1])])
      }
      if (b >= 0) cut.push(p)
      prev = p
      a = b
    }
    points = cut
  }
  return points.length <= 2 ? "" : `M${points.map(pair).join("L")}Z`
}

function arc(a: Flat, b: Flat, c: Flat, d: Flat) {
  return (t: number): Flat => {
    const s = 1 - t
    const degree = facts.third
    const at = (i: 0 | 1) => s * s * s * a[i] + s * s * t * degree * b[i] + s * t * t * degree * c[i] + t * t * t * d[i]
    return [at(0), at(1)]
  }
}

const scowl = (beat: Beat) => ["angry", "furious", "determined"].includes(beat)

export function eyebrow(
  beat: Beat,
  outline = "M-.62 .02Q-.34 -.12 -.04 -.03L.42 .0Q.54 .08 .36 .14Q.02 .08 -.2 .07Q-.4 .05 -.62 .02Z",
  shape?: { readonly bulk: number; readonly angle: number; readonly drop: number; readonly span: number },
) {
  const { angle, brow: height } = acting[beat]
  const mad = scowl(beat)
  const a = ((angle + (shape?.angle ?? 0)) * Math.PI) / facts.halfTurn
  const bulk = (mad ? lidShape.heavy : lidShape.fine) * (shape?.bulk ?? 1)
  const span = shape?.span ?? 1
  const drop = shape?.drop ?? 0
  return fill(
    "Brow",
    warp(outline, (x, y) => {
      const u = x * span
      return [u * Math.cos(a) - y * Math.sin(a), u * Math.sin(a) + y * Math.cos(a) * bulk - height + drop]
    }),
  )
}

export function eye(
  style: keyof typeof styles,
  beat: Beat,
  [gx, gy]: Flat,
  light: number,
  raised: boolean,
  standalone = false,
  shape?: {
    readonly bulk: number
    readonly angle: number
    readonly drop: number
    readonly span: number
    readonly outline?: string
    readonly lash?: number
  },
): Stroke[] {
  const { opening, iris: size } = acting[beat]
  const { open, iris, tall, slant } = styles[style]
  const mad = scowl(beat)
  const wide = ["shocked", "scared", "furious", "surprised"].includes(beat)
  const anxious = ["sad", "scared", "embarrassed", "worried"].includes(beat)
  const brow = eyebrow(raised ? "smile" : beat, shape?.outline, shape)
  if (!opening) {
    const laugh = beat === "laugh"
    return [
      fill(
        "Upper lid",
        laugh
          ? "M-.63 -.02L-.49 .01Q-.11 -.49 .48 .04Q-.01 -.24 -.4 .15L-.57 .19L-.46 .1Z"
          : "M-.61 .18L-.46 .04Q-.31 -.01 -.08 -.03L.48 -.07Q.04 .04 -.38 .15L-.51 .24L-.47 .15Z",
      ),
      brow,
      line(
        "Fold",
        laugh
          ? "M-.46 -.16Q-.24 -.33 -.03 -.28M-.48 .26Q-.35 .28 -.21 .25"
          : "M-.54 -.12L-.18 -.1M-.42 .22L-.14 .14M-.27 .24L.04 .12",
      ),
    ]
  }
  const slope =
    slant + (mad ? lidShape.angry : anxious ? lidShape.anxious : beat === "grin" || beat === "smug" ? lidShape.lift : 0)
  const p = (x: number, y: number): Flat => [x, y + x * slope]
  const at = (x: number, y: number) => pair(p(x, y))
  const stroke = (d: string, shift = 0) => warp(d, (x, y) => p(x, y + shift))
  const aperture = Math.max(lidShape.minOpening, open * opening)
  const lift =
    beat === "smile" || beat === "grin" ? lidShape.smile : beat === "smug" || beat === "sleepy" ? lidShape.drowsy : 0
  const high = Math.max(
    lidShape.minimum,
    wide ? aperture * lidShape.wide : aperture * lidShape.rest - lidShape.mid + lift,
  )
  const low = aperture - high
  const flat = style === "narrow" || style === "sleepy" || mad
  const x1 = flat ? lidShape.flatStart : lidShape.bowStart,
    x2 = flat ? lidShape.flatEnd : lidShape.bowEnd
  const y1 = -high * lidShape.outerRise - lidShape.outerLift,
    y2 = -high * lidShape.innerRise - lidShape.innerLift
  const start = p(lidShape.outer, lidShape.corner),
    end = p(lidShape.inner, lidShape.corner)
  const upper = arc(start, p(x1, y1), p(x2, y2), end)
  const lower = arc(
    end,
    p(lidShape.lowerStart, low * lidShape.lowerRise),
    p(lidShape.lowerEnd, low * lidShape.lowerBow),
    start,
  )
  const rim = [upper, lower].flatMap((fn) =>
    Array.from({ length: lidShape.samples }, (_, j) => fn(j / lidShape.samples)),
  )
  const thick = style === "round" || style === "calm" ? lidShape.thick : lidShape.thin
  const lid = `M${pair(end)}C${at(x2 - lidShape.innerPull, y2 - thick * lidShape.innerInk)} ${at(x1 - lidShape.outerPull, y1 - thick * lidShape.outerInk)} ${stroke(lidShape.wing)}L${pair(start)}C${at(x1, y1)} ${at(x2, y2)} ${pair(end)}Z`
  const lashWeight = shape?.lash ?? lidShape.lashWeight
  const shown = lashWeight >= lidShape.lashOn
  const fan = shown ? stroke(lidShape.fan, -high * lidShape.lashRise) : ""
  const lash = shown
    ? `M${pair(lower(lidShape.lashFrom))}L${at(-lidShape.lashOut, low + lidShape.lashLow)}L${pair(lower(lidShape.lashTo))}Z`
    : ""
  const ticks = shown ? stroke("M-.46 -.04L-.58 -.14M-.32 -.08L-.4 -.16", -high * lidShape.tickRise) : ""
  const fold = stroke(mad || beat === "smug" ? lidShape.crease : lidShape.fold, -high)
  const stress = wide || beat === "sleepy" ? stroke(lidShape.stress, low) : ""
  const bottom = `M${pair(lower(lidShape.lowerCut))}Q${at(0, low * lidShape.lowerPull)} ${pair(lower(lidShape.lowerRun))}M${pair(lower(lidShape.lowerTail))}L${pair(lower(lidShape.lowerTip))}`
  const x = irisArt.centre + gx * irisArt.side
  const resting = wide ? irisArt.wide : ["sad", "embarrassed", "sleepy"].includes(beat) ? irisArt.low : irisArt.rest
  const y = resting + gy * Math.min(irisArt.vertical, aperture * irisArt.range) + x * slope
  return [
    ...(standalone ? [fill("Sclera", "M" + rim.map(pair).join("L") + "Z", "paper")] : []),
    ...openEye(rim, [x, y], [(iris * size) / 2, (tall * size) / 2], light),
    fill("Upper lid", standalone ? lid : lid + fan + lash),
    ...(standalone && fan !== "" ? [fill("Lash tips", fan), ...(lash === "" ? [] : [fill("Lower lash", lash)])] : []),
    ...(ticks === "" ? [] : [line("Lashes", ticks)]),
    brow,
    line("Lower lid", bottom + fold + stress + (mad ? "M.5 -.35Q.53 -.24 .62 -.21" : ""), art.pens.lip),
  ]
}

export function openEye(rim: readonly Flat[], [x, y]: Flat, [rx, ry]: Flat, light: number) {
  const resolution = rim.length ? 1 : 2
  const cut = (shape: Flat[]) => insideLids(shape, rim)
  const ellipse = ([v, a, b]: readonly number[]) =>
    cut(oval(x, y + v! * ry, a! * rx, b! * ry, irisArt.steps * resolution))
  const reflection = ([u, v, a, b, steps]: readonly number[]) =>
    cut(oval(x + light * u! * rx, y + v! * ry, a! * rx, b! * rx, steps! * resolution))
  const crescent = irisArt.crescent.map(([u, v]): Flat => [x + light * rx * u!, y + ry * v!])
  return [
    fill("Iris", cut(oval(x, y, rx, ry, irisArt.steps * resolution))),
    fill("Iris light", ellipse(irisArt.light), "shade"),
    fill("Pupil", ellipse(irisArt.pupil)),
    fill("Catchlight", reflection(irisArt.glint) + reflection(irisArt.spark) + cut(crescent), "paper"),
  ]
}
