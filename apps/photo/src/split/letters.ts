import type { Ink } from "./ink.ts"
import type { Bitmap, Rgb } from "./kinds.ts"
import { type Cut, inked, type Placed, type Shaped } from "./faces.ts"
import { Known, mark } from "./known.ts"

export type Look = Placed & { readonly text: string; readonly cut: Cut; readonly wrong: number; readonly colour: Rgb }
export type Shown = {
  readonly cover: Float32Array
  readonly w: number
  readonly h: number
  readonly sum: number
  readonly ink: Ink
  readonly mark: string
}

export const rim = 2
const paper = new Float32Array(1 << 20)
const roomy = 0.03
const brightest = 1.35
const usual = 1.1

export function shownIn({ rgb, width, height }: Bitmap, ink: Ink): Shown | null {
  const { box, behind, colour } = ink
  const [w, h] = [box.w + 2 * rim, box.h + 2 * rim]
  if (w * h > paper.length) return null
  const way = colour.map((each, part) => each - behind[part]!)
  const long = way.reduce((sum, each) => sum + each * each, 0)
  const cover = new Float32Array(w * h)
  let sum = 0
  for (let row = 0; row < h; row += 1)
    for (let column = 0; column < w; column += 1) {
      const [x, y] = [box.x - rim + column, box.y - rim + row]
      if (x < 0 || y < 0 || x >= width || y >= height) continue
      const at = (y * width + x) * 3
      let share = 0
      for (let part = 0; part < 3; part += 1) share += way[part]! * (rgb[at + part]! - behind[part]!)
      const own = Math.min(1.1, Math.max(0, share / long))
      cover[row * w + column] = own
      sum += own
    }
  return { cover, w, h, sum, ink, mark: [box.x, box.y, box.w, ...behind, ...colour, mark(cover)].join(" ") }
}

type Match = { readonly wrong: number; readonly gain: number }

function matched({ cover, w, h, sum }: Shown, shaped: Shaped, placed: Placed): Match {
  inked(shaped, placed, w, h, paper)
  let [own, both] = [0, 0]
  for (let at = 0; at < w * h; at += 1) {
    own += paper[at]! * paper[at]!
    both += paper[at]! * cover[at]!
  }
  const gain = own === 0 ? 1 : Math.min(brightest, Math.max(1, both / own))
  let off = 0
  for (let at = 0; at < w * h; at += 1) off += Math.abs(cover[at]! - gain * paper[at]!)
  return { wrong: off / sum + Math.max(0, gain - usual) * 0.4, gain }
}

type Within = { readonly sizes?: readonly number[]; readonly quick?: boolean }
const looksKnown = new Known<Cut, Look | null>(2_000)

export function lookOf(shown: Shown, cut: Cut, text: string, within: Within = {}): Look | null {
  const key = JSON.stringify([shown.mark, within.quick === true, within.sizes ?? [], text])
  const known = looksKnown.get(cut, key)
  return known === undefined ? looksKnown.keep(cut, key, fitted(shown, cut, text, within)) : known
}

function fitted(shown: Shown, cut: Cut, text: string, { sizes, quick = false }: Within): Look | null {
  const shaped = cut.shape(text)
  if (shaped === null) return null
  const { ink } = shown
  const { box } = ink
  const first = box.h / (shaped.top - shaped.bottom)
  let best: (Placed & Match) | null = null
  const attempt = (size: number, dx: number, dy: number, more: number) => {
    const wide = (shaped.right - shaped.left) * size
    const tracking = shaped.glyphs > 1 ? (box.w - 0.5 + more - wide) / (shaped.glyphs - 1) : 0
    const x = rim + 0.25 + dx - shaped.left * size
    const placed = { size, tracking, x, y: Math.round(rim + box.h + shaped.bottom * size) + dy }
    const own = matched(shown, shaped, placed)
    const wrong = own.wrong + 2 * Math.max(0, Math.abs(tracking / size) - roomy)
    if (best === null || wrong < best.wrong) best = { ...placed, ...own, wrong }
    return wrong
  }
  const pick = (choices: readonly number[], cost: (choice: number) => number) =>
    choices.map((choice) => [cost(choice), choice] as const).reduce((a, b) => (b[0] < a[0] ? b : a))[1]
  const tries = sizes ?? [-0.08, -0.04, 0, 0.04].map((by) => first * (1 + by))
  let size = pick(tries, (each) => Math.min(attempt(each, 0, 0, 0), attempt(each, 0, -1, 0)))
  if (!quick) refine()
  function refine() {
    const dy = pick([0, -1, 1, -0.5], (each) => attempt(size, 0, each, 0))
    const dx = pick([0, -0.5, 0.5], (each) => attempt(size, each, dy, 0))
    const more = pick([0, -0.6, 0.6], (each) => attempt(size, dx, dy, each))
    if (sizes === undefined) size = pick([size, 0.98 * size, 1.02 * size], (each) => attempt(each, dx, dy, more))
  }
  const found = best as (Placed & Match) | null
  if (found === null) return null
  const colour = ink.colour.map((each, part) => {
    const own = ink.behind[part]! + (each - ink.behind[part]!) * found.gain
    return Math.round(Math.min(255, Math.max(0, own)))
  }) as unknown as Rgb
  const { gain: _, ...rest } = found
  return { ...rest, text, x: found.x + box.x - rim, y: found.y + box.y - rim, cut, colour }
}

const solid = 0.45
const empty = 0.12
const slight = 0.08

export function strayIn({ cover, w, h, ink }: Shown, look: Look): number {
  const { box } = ink
  inked(look.cut.shape(look.text)!, { ...look, x: look.x - box.x + rim, y: look.y - box.y + rim }, w, h, paper)
  const alone = (own: Float32Array, other: Float32Array, at: number) => {
    if (own[at]! < solid) return false
    for (const row of [-w, 0, w])
      for (const column of [-1, 0, 1]) if ((other[at + row + column] ?? 0) > empty) return false
    return true
  }
  let count = 0
  for (let at = 0; at < w * h; at += 1) if (alone(cover, paper, at) || alone(paper, cover, at)) count += 1
  return count / look.size ** 2
}

const other = new Float32Array(1 << 20)

export function apartIn({ cover, w, h, ink }: Shown, look: Look, rival: Look): readonly [number, number] {
  const { box } = ink
  const drawn = (own: Look, on: Float32Array) =>
    inked(own.cut.shape(own.text)!, { ...own, x: own.x - box.x + rim, y: own.y - box.y + rim }, w, h, on)
  drawn(look, paper)
  drawn(rival, other)
  let [mine, theirs] = [0, 0]
  for (let at = 0; at < w * h; at += 1) {
    const share = Math.abs(paper[at]! - other[at]!)
    if (share < slight) continue
    mine += share * Math.abs(cover[at]! - paper[at]!)
    theirs += share * Math.abs(cover[at]! - other[at]!)
  }
  return [mine, theirs]
}
