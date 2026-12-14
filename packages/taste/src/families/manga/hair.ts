import { warp } from "./eyes.js"
import { clamp, headFrame, mix } from "./head-view.js"
import { mangaFacts as f } from "./facts.js"
import { backPart, band, comb, crown, cuts, knot, ridge, rig as art, stubble } from "../hair/art.js"
import { type Paint, type Stroke, inkLine } from "./ink.js"
import { type Flat, type View, about, apply } from "./view.js"

const { scalp, fringe, nape, tie, turn: angles } = art
const inks = { black: "ink", white: "paper", tone: "tone", shade: "shade" } satisfies Record<string, Paint>

export type HairStyle = keyof typeof cuts
export type HairInk = keyof typeof inks
export const hairStyles = Object.keys(cuts) as readonly HairStyle[]
export const hairInks = Object.keys(inks) as readonly HairInk[]
export const headwearNames = ["none", "helmet"] as const
export type Headwear = (typeof headwearNames)[number]
type Cut = HairStyle | "helmet"
const shells = {
  helmet: {
    back: "M-45 2Q-49 -54 0 -58Q49 -54 45 2Q45 12 40 14L-40 14Q-45 12 -45 2Z",
    glint: "",
    loose: "",
    fringe: "L36 -13Q0 -21 -36 -13L-37 -10",
    seams: "M-36 -26Q0 -36 36 -26L35 -14Q0 -23 -35 -14Z",
    fly: "",
  },
}
export type HairArt = { readonly behind: readonly Stroke[]; readonly front: readonly Stroke[] }

type MapPoint = (x: number, y: number) => Flat
const inHeads = (n: number) => Math.round((n / scalp.span) * f.thousandths) / f.thousandths

function drawing(lean: number) {
  const roll = about.z(lean)
  return (path: string, place: MapPoint) =>
    warp(path, (a, b) => {
      const [x, y] = place(a, b)
      const [u, v] = apply(roll, [x, y, 0])
      return [u / scalp.span, v / scalp.span]
    })
}

function locks(fill: Paint, d: string, seams: string, fly: string, name = "Hair"): Stroke[] {
  if (!d) return []
  const strokes: Stroke[] = [{ name, d, fill }]
  const [word] = name.split(" ")
  if (seams) strokes.push({ name: `${word} strands`, d: seams, fill: fill === "ink" ? "paper" : "ink" })
  const edge = fill === "ink" ? fly : d + fly
  if (edge) strokes.push(inkLine(`${word} outline`, edge, inHeads(fill === "ink" ? art.line.fly : art.line.edge)))
  return strokes
}

function ties(style: Cut, view: View, flow: number, fill: Paint) {
  const draw = drawing(view.lean)
  const yaw = about.y(view.turn)
  const pitch = about.x(view.tilt)
  const swing = about.z(-flow)
  const tied = (lock: Omit<typeof art.tail, "outline" | "seams" | "fly"> & typeof knot, sign = 1) => {
    const height = lock.level + (style === "twinTails" ? sign * yaw[0][2] * tie.stagger : 0)
    const [x, , z] = apply(yaw, [lock.root * sign, 0, lock.depth])
    const side = style === "braid" || x < 0 ? 1 : -1
    const [, y] = apply(pitch, [0, height, -z * tie.depth])
    const drift = lock.spread * (1 - clamp(Math.abs(x) / lock.centre))
    const place = (u: number, v: number): Flat => {
      if (style === "bun") return [x + u * art.knot.scale, y + v * art.knot.scale]
      const length = v - lock.level
      const offset = (u - lock.root + drift * clamp(length / tie.drop)) * side
      if (style === "braid") {
        const [dx, dy] = apply(swing, [offset, length, 0])
        return [x + dx, y + dy]
      }
      const free = Math.max(0, length - tie.knot)
      const bend = clamp(free / tie.bend) * free
      return [x + offset + swing[0][1] * bend, y + length + ((swing[1][1] - 1) * bend) / 2]
    }
    return locks(fill, draw(lock.outline, place), draw(lock.seams, place), draw(lock.fly, place), "Hair tie")
  }
  if (style === "braid") return tied(art.plait)
  if (style === "bun") return tied({ ...art.knot, ...knot })
  if (style === "ponytail") return tied(art.pony)
  if (style === "twinTails") return [...tied(art.tail), ...tied(art.tail, -1)]
  return []
}

export function drawHair(style: Cut, colour: HairInk, view: View, flow = 0): HairArt {
  const cut = style === "helmet" ? shells.helmet : cuts[style]
  const title = style === "helmet" ? "Helmet" : "Hair"
  const fill = inks[colour]
  const {
    turn: angle,
    side,
    tilt,
    across: span,
    nod,
    pitch,
    ear: [earX, earY],
  } = headFrame(view)
  const lean = view.lean + side * nod
  const draw = drawing(lean)
  const profile = Math.min(1, angle / f.rightAngle)
  const rear = clamp((angle - f.rightAngle) / (angles.back - f.rightAngle))
  const width = 1 + span * scalp.profileGain
  const sweep = about.z(-flow)
  const crest: MapPoint = (x, y) => [x * width, y]
  const near = earX * scalp.span + scalp.clearance * Math.min(1, angle / angles.earSpan)
  const centre = fringe.profile * profile
  const far = scalp.temple + fringe.farGain * profile
  const across: MapPoint = (x, y) => {
    const u = side * x
    const at = mix(centre, u < 0 ? near : far, Math.abs(u) / scalp.temple)
    const hidden = clamp((u - fringe.hide) / fringe.fade) * clamp((angle - angles.hide) / angles.fade)
    const drop = mix(y, Math.min(y, -fringe.raise), hidden)
    const depth =
      mix(fringe.depth, fringe.sideDepth, clamp((Math.abs(u) - fringe.side) / fringe.falloff)) *
      clamp((y + fringe.crown) / fringe.rise)
    return [side * at, drop + depth * pitch]
  }
  const backAt: MapPoint = (x, y) => {
    const length = Math.max(0, y - (style === "long" ? nape.long : nape.short))
    const narrow = (style === "short" || style === "messyMedium" ? nape.spikes : nape.curtains) * (profile - rear)
    const shift = narrow * clamp((y + nape.root) / nape.fall)
    return [
      x * width * (1 - shift) - side * nape.reach * shift + sweep[0][1] * length,
      y + (sweep[1][1] - 1) * length * nape.lift,
    ]
  }
  const pair = (path: string) => draw(path, backAt) + draw(path, (x, y) => backAt(-x, y))
  const tied = ties(style, { ...view, tilt, lean }, flow, fill)
  const back = (light = "") =>
    locks(fill, draw(cut.back, backAt), pair(cut.glint) + light, pair(cut.loose), `${title} back`)
  const shine =
    colour === "black" ? draw(band, (x, y) => crest(x, y - (style === "undercut" ? scalp.glintLift : 0))) : ""
  const front: Stroke[] = []
  if (angle >= angles.back) {
    const lower = "Q41 30 23 37L23 33Q17 40 8 42L10 38Q-5 43 -20 38L-17 41Q-42 32 -41 1Z"
    const cropped = style === "undercut"
    const rearCap = draw(crown + lower, crest)
    const rearSeams =
      style === "helmet" ? draw(ridge, crest) : draw(ridge + backPart, crest) + draw(backPart, (x, y) => crest(-x, y))
    if (style === "long" || style === "bob") {
      return { behind: back(rearSeams + shine), front: [] }
    }
    const hair = cropped ? draw("M-40 -14Q-37 -53 1 -55Q34 -57 40 -16Q0 -9 -40 -14Z", crest) : rearCap
    if (cropped) front.push(...locks("tone", rearCap, draw(stubble, crest) + draw(stubble, (x, y) => crest(-x, y)), ""))
    const seams = cropped ? draw(ridge, crest) : rearSeams
    front.push(...back(), ...locks(fill, hair, seams + shine, "", title), ...tied)
    return { behind: [], front }
  }
  const travel = clamp((angle - angles.showEar) / angles.earSpan)
  const nearEar = earX * scalp.span + scalp.clearance
  const ear = (x: number, y: number): Flat => {
    const height = mix(1, earY * scalp.span + y - scalp.earLevel, travel)
    const edge = -scalp.edge * width
    const reach = Math.max(nearEar - edge, scalp.temple)
    return [side * Math.max(edge, nearEar - reach * (1 - x / scalp.span)), height]
  }
  const right =
    side > 0 && travel > 0
      ? draw("Q80 -7 65 -2Q45 4 63 16L73 22L63 19Q64 27 78 34Q35 35 20 26L22 30Q-2 23 0 1", ear)
      : ""
  const bridge = (edge: string) =>
    draw(crown, crest) +
    (side < 0 && travel > 0
      ? draw("Q-2 23 22 30L20 26Q35 35 78 34Q64 27 63 19L73 22L63 16Q45 4 65 -2Q80 -7 100 1", ear)
      : "") +
    draw(edge, across) +
    right +
    "Z"
  if (style === "undercut") {
    const shave = "L37 1L33 5L27 -17Q6 -25 -19 -21L-27 -17L-33 5L-37 1"
    const grain = draw(stubble, (x, y) => [side * mix(-scalp.edge * width, nearEar, (x + scalp.edge) / scalp.edge), y])
    front.push(...locks("tone", bridge(shave), grain, ""))
  }
  const cap =
    style === "undercut"
      ? draw("M-40 -18Q-28 -56 5 -54L20 -55L17 -50Q31 -44 43 -31L36 -29L44 -16", crest) + draw(cut.fringe, across) + "Z"
      : bridge("L37 -10" + cut.fringe)
  const strands =
    profile > angles.comb && style !== "undercut" && style !== "helmet"
      ? draw(comb, crest)
      : draw(ridge, crest) + draw(cut.seams, across)
  const wisps = draw(cut.fly, across)
  front.push(...locks(fill, cap, strands + shine, wisps, title))
  return { behind: [...tied, ...back()], front }
}
