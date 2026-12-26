import { Vector3 } from "three"
import type { CameraFrame, Shot } from "../film.js"
import type { Glyph, Letters } from "../letters/letters.js"
import { letterDepth } from "../letters/solid.js"
import { stepBack, viewDegrees } from "../pose/eye.js"
import { mix, radians } from "../pose/numbers.js"

export type Thing = { readonly wide: number; readonly high: number; readonly deep: number }
type Placed = { readonly glyph: Glyph; readonly x: number; readonly up: number }
export type Title = {
  readonly cap: number
  readonly at: Vector3
  readonly az: number
  readonly lies: boolean
  readonly deep: number
  readonly letters: readonly Placed[]
  readonly thing: { readonly at: Vector3; readonly size: number } | null
}

const pitch = 1.14
const taller = 1.1
const aside = 0.1
const sink = 0.012
const leastFloor = 0.3
const least = 0.3
const margin = 0.45
const clear = 0.12
const lowestPaint = 0.12
const overshoot = 0.06
const headroom = 0.95
const widestThing = 1.2
const settling = 12
export const bend = 1.5
const farRound = 140
export const circled = ({ floor, camera: { from, to } }: Shot) => floor && Math.abs(to.az - from.az) > farRound
const upright = new Vector3(0, 1, 0)

const paintedAhead = (floor: boolean, foot: number) => {
  const low = Math.min(bend * 0.9, Math.max(0, bend - Math.max(lowestPaint, foot)))
  return sink + (floor ? bend - Math.sqrt(bend ** 2 - low ** 2) : 0)
}

function nearestFloor({ el, far, mm, y }: CameraFrame, step: number, ratio: number): number {
  const down = el * radians + (viewDegrees(mm, ratio) * radians) / 2
  const rise = far * step * Math.sin(el * radians) + y
  return down > 0 ? far * step * Math.cos(el * radians) - rise / Math.tan(down) : -Infinity
}

function blockOf(text: string, letters: Letters, thing: Thing | null, tall = taller) {
  const lines = text.split("\n")
  const room = thing === null ? 0 : (thing.wide / thing.high) * tall + 2 * aside
  let gap: { readonly x: number; readonly up: number } | null = null
  const rows = lines.map((line, row) => {
    const up = (lines.length - 1 - row) * pitch
    const cut = thing === null || gap !== null ? -1 : line.indexOf("_")
    const before = letters.line(cut < 0 ? line : line.slice(0, cut))
    const after = cut < 0 ? null : letters.line(line.slice(cut + 1))
    const start = before.wide + room
    const wide = after === null ? before.wide : start + after.wide
    if (after !== null) gap = { x: before.wide + room / 2 - wide / 2, up }
    const placed = [
      ...before.glyphs.map((glyph) => ({ glyph, x: glyph.from, up })),
      ...(after?.glyphs ?? []).map((glyph) => ({ glyph, x: start + glyph.from, up })),
    ]
    return {
      wide,
      low: Math.min(before.low, after?.low ?? 0),
      placed: placed.map((each) => ({ ...each, x: each.x - wide / 2 })),
    }
  })
  return {
    wide: Math.max(0.01, ...rows.map(({ wide }) => wide)),
    low: rows.at(-1)!.low < -overshoot ? -rows.at(-1)!.low : 0,
    high: 1 + (lines.length - 1) * pitch,
    letters: rows.flatMap(({ placed }) => placed),
    gap: gap as { readonly x: number; readonly up: number } | null,
  }
}

type Asked = {
  readonly shot: Shot
  readonly az: number
  readonly near: number
  readonly across: (away: number) => number
  readonly floorAt: number
  readonly top: (away: number) => number
}

function askedOf(shot: Shot, ratio: number): Asked {
  const ends = [shot.camera.from, shot.camera.to]
  const step = stepBack(shot, ratio)
  return {
    shot,
    az: ((ends[0]!.az + ends[1]!.az) / 2) * radians,
    near: Math.min(...ends.map(({ far }) => far)) * step,
    across: (away) =>
      Math.min(
        ...ends.map(
          ({ far, mm }) => 2 * Math.tan((viewDegrees(mm, ratio) * radians) / 2) * ratio * (far * step + away),
        ),
      ),
    top: (away) =>
      Math.min(
        ...ends.map(({ el, far, mm, y }) => {
          const [out, rise] = [far * step * Math.cos(el * radians) + away, far * step * Math.sin(el * radians)]
          return y + rise + out * Math.tan((viewDegrees(mm, ratio) * radians) / 2 - el * radians)
        }),
      ),
    floorAt: Math.min(...ends.map((view) => nearestFloor(view, step, ratio))),
  }
}

const turns = new Set<string>(["spin", "flip", "roll", "orbit", "turn", "shake", "wave"])

function reachOf({ actors: [{ move, size, turn }] }: Shot, az: number, thing: Thing | null): number {
  if (thing === null || turns.has(move.how)) return 0.95 * size
  const seen = turn * radians - az
  const ahead = (thing.deep * Math.abs(Math.cos(seen)) + thing.wide * Math.abs(Math.sin(seen))) / 2
  return Math.min(0.95, ahead + clear) * size
}

function lying({ shot, az, across, floorAt }: Asked, letters: Letters, thing: Thing | null, wallAt: number): Title {
  const { word } = shot
  const { wide, high, letters: placed } = blockOf(word.text, letters, null)
  const reach = reachOf(shot, az, thing)
  const room = floorAt - reach
  const ahead = room > leastFloor
  const widest = (away: number) => (across(away) * word.size * 0.94) / wide
  const cap = ahead
    ? Math.min(widest(-reach), room / (high + margin))
    : Math.min(widest(reach), Math.max(0.1, wallAt - bend * 0.8 - reach) / high)
  const out = ahead ? reach + cap * (high - 0.5) : -reach
  const at = new Vector3(word.x ?? 0, 0.003, out + (word.y ?? 0)).applyAxisAngle(upright, az)
  return { cap, at, az, lies: true, deep: 1, letters: placed, thing: null }
}

function standing({ shot, az, near, across, top }: Asked, letters: Letters, thing: Thing | null): Title {
  const { word, floor, camera, actors } = shot
  const { from, to } = camera
  const { wide, high, low, letters: placed, gap } = blockOf(word.text, letters, thing)
  const back = gap === null ? 0.6 * actors[0].size : 0
  const share = across(back) * word.size
  const raised = word.y ?? 0
  const widest = share / (wide + letterDepth * (share / Math.max(0.1, near + back)))
  const middle = (from.y + to.y) / 2
  const room = floor ? top(back) * headroom - raised : (top(back) - middle) * 2 * headroom
  const cap = room > least ? Math.min(widest, room / (high + low)) : widest
  const toward = mix(from.az, to.az, 0.72) * radians
  const foot = (floor ? low * cap : middle - (cap * (high - low)) / 2) + raised
  const at = new Vector3(word.x ?? 0, 0, 0)
    .applyAxisAngle(upright, az)
    .add(new Vector3((from.x + to.x) / 2 - Math.sin(toward) * back, foot, -Math.cos(toward) * back))
  const title = { cap, at, az, lies: false, deep: 1, letters: placed }
  if (gap === null || thing === null) return { ...title, thing: null }
  const stands = new Vector3(gap.x * cap, gap.up * cap, (cap * letterDepth) / 2).applyAxisAngle(upright, az).add(at)
  return { ...title, thing: { at: stands, size: (cap * taller) / thing.high } }
}

function painted({ shot, az, near, across }: Asked, letters: Letters, thing: Thing | null, wallAt: number): Title {
  const { word, floor, camera } = shot
  const { from, to } = camera
  const middle = new Vector3((from.x + to.x) / 2, (from.y + to.y) / 2, 0)
  const ahead = paintedAhead(floor, middle.y - 0.6 + (word.y ?? 0))
  const aside = Math.min(wallAt * 0.9, (across(wallAt) * word.size) / 2 + Math.abs(word.x ?? 0))
  const back = circled(shot) ? Math.sqrt((wallAt - ahead) ** 2 - aside ** 2) : wallAt - ahead
  const el = ((from.el + to.el) / 2) * radians
  const eye = new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
    .multiplyScalar(near)
    .add(middle)
  const nearer = near / (near + back)
  const inFront = (y: number) => mix(eye.y, y, nearer)

  function sized(tall: number, closer = 1) {
    const seen = thing === null ? null : { ...thing, wide: thing.wide * closer }
    const block = blockOf(word.text, letters, seen, tall)
    const cap = (across(back) * word.size) / block.wide
    const foot = Math.max(floor ? lowestPaint : -Infinity, middle.y - (cap * block.high) / 2) + (word.y ?? 0)
    const at = new Vector3(word.x ?? 0, 0, 0)
      .applyAxisAngle(upright, az)
      .add(new Vector3(middle.x - Math.sin(az) * back, foot, -Math.cos(az) * back))
    const { gap } = block
    const base = gap === null || !floor ? 0 : inFront(foot + gap.up * cap)
    return { block, cap, at, tall: taller + base / (cap * nearer) }
  }

  const alone = blockOf(word.text, letters, null).wide
  const tallest = thing === null ? taller : Math.max(taller, (widestThing * alone * thing.high) / thing.wide)
  let made = sized(taller)
  let stood = taller
  for (let round = 0; round < settling; round++) {
    stood = Math.min(tallest, made.tall)
    const half = thing === null ? 0 : (thing.deep * made.cap * stood * nearer) / thing.high / 2
    made = sized(stood, near / Math.max(near / 2, near - half))
  }
  const { block, cap, at } = made
  const title = { cap, at, az, lies: false, deep: sink / letterDepth / cap, letters: block.letters }
  const { gap } = block
  if (gap === null || thing === null) return { ...title, thing: null }
  const stands = new Vector3(gap.x * cap, gap.up * cap, 0).applyAxisAngle(upright, az).add(at)
  stands.sub(eye).multiplyScalar(nearer).add(eye)
  if (floor) stands.y = 0
  return { ...title, thing: { at: stands, size: (cap * stood * nearer) / thing.high } }
}

export function titleOf(
  shot: Shot,
  letters: Letters,
  thing: Thing | null,
  ratio: number,
  wallAt: number,
): Title | null {
  const { place, text, make } = shot.word
  if ((place !== "behind" && place !== "floor") || text.trim() === "") return null
  const asked = askedOf(shot, ratio)
  if (place === "floor") return lying(asked, letters, thing, wallAt)
  return make === "painted" ? painted(asked, letters, thing, wallAt) : standing(asked, letters, thing)
}
