import * as hb from "harfbuzzjs"

export type FaceFile = {
  readonly family: string
  readonly weights: readonly number[]
  readonly bytes: Uint8Array<ArrayBuffer>
}
type Traced = { readonly lines: Float32Array; readonly glyphOf: Uint16Array }
export type Shaped = {
  readonly fine: Traced
  readonly coarse: Traced
  readonly glyphs: number
  readonly left: number
  readonly right: number
  readonly top: number
  readonly bottom: number
}
export type Cut = {
  readonly family: string
  readonly weight: number
  readonly ascent: number
  readonly descent: number
  readonly shape: (text: string) => Shaped | null
}
export type Placed = { readonly size: number; readonly tracking: number; readonly x: number; readonly y: number }

const opticalSize = 32
const fine = 5
const coarse = 2
const fineFrom = 26

type Spot = readonly [number, number]

function outline(path: string, bends: number): number[] {
  const out: number[] = []
  let [at, start]: [Spot, Spot] = [
    [0, 0],
    [0, 0],
  ]
  const line = (to: Spot) => {
    out.push(at[0], at[1], to[0], to[1])
    at = to
  }
  for (const [, kind, numbers] of path.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
    const n = (numbers!.match(/-?[\d.]+/g) ?? []).map(Number)
    if (kind === "M") at = start = [n[0]!, n[1]!]
    else if (kind === "L") line([n[0]!, n[1]!])
    else if (kind === "Z") line(start)
    else {
      const spots = [at, ...Array.from({ length: n.length / 2 }, (_, i): Spot => [n[2 * i]!, n[2 * i + 1]!])]
      const shares =
        kind === "Q"
          ? (t: number) => [(1 - t) ** 2, 2 * t * (1 - t), t * t]
          : (t: number) => [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3]
      for (let step = 1; step <= bends; step += 1) {
        const own = shares(step / bends)
        line([0, 1].map((axis) => own.reduce((sum, each, i) => sum + each * spots[i]![axis]!, 0)) as unknown as Spot)
      }
    }
  }
  return out
}

export function cutsOf({ family, weights, bytes }: FaceFile): Cut[] {
  const face = new hb.Face(new hb.Blob(bytes))
  const em = face.upem
  const axes = Object.keys(face.getAxisInfos())
  return weights.map((weight): Cut => {
    const font = new hb.Font(face)
    const own = Object.entries({ wght: weight, opsz: opticalSize }).filter(([tag]) => axes.includes(tag))
    if (own.length > 0) font.setVariations(own.map(([tag, value]) => new hb.Variation(tag, value)))
    const glyphs = new Map<number, readonly [number[], number[]]>()
    const known = new Map<string, Shaped | null>()
    const shape = (text: string): Shaped | null => {
      const buffer = new hb.Buffer()
      buffer.addText(text)
      buffer.guessSegmentProperties()
      hb.shape(font, buffer)
      const positions = buffer.getGlyphPositions()
      const traced = [0, 1].map(() => ({ lines: [] as number[], glyphOf: [] as number[] }))
      let pen = 0
      let [left, right, top, bottom] = [Infinity, -Infinity, -Infinity, Infinity]
      for (const [index, { codepoint }] of buffer.getGlyphInfos().entries()) {
        if (codepoint === 0) return null
        let path = glyphs.get(codepoint)
        if (path === undefined) {
          const drawn = font.glyphToPath(codepoint)
          glyphs.set(codepoint, (path = [outline(drawn, fine), outline(drawn, coarse)]))
        }
        const { xAdvance, xOffset, yOffset } = positions[index]!
        for (const [kind, own] of path.entries()) {
          const { lines, glyphOf } = traced[kind]!
          for (let at = 0; at < own.length; at += 2) {
            const x = (pen + xOffset + own[at]!) / em
            const y = (yOffset + own[at + 1]!) / em
            lines.push(x, y)
            if (at % 4 === 0) glyphOf.push(index)
            if (kind === 1) continue
            left = Math.min(left, x)
            right = Math.max(right, x)
            top = Math.max(top, y)
            bottom = Math.min(bottom, y)
          }
        }
        pen += xAdvance
      }
      const [close, rough] = traced.map(({ lines, glyphOf }) => ({
        lines: Float32Array.from(lines),
        glyphOf: Uint16Array.from(glyphOf),
      }))
      if (close!.lines.length === 0) return null
      return { fine: close!, coarse: rough!, glyphs: positions.length, left, right, top, bottom }
    }
    const { ascender, descender } = font.hExtents()
    return {
      family,
      weight,
      ascent: ascender / em,
      descent: -descender / em,
      shape: (text) => {
        let own = known.get(text)
        if (own === undefined) known.set(text, (own = shape(text)))
        return own
      },
    }
  })
}

function filled(at: number, low: number, top: number): number {
  if (at >= top) return at - (low + top) / 2
  return at <= low ? 0 : (at - low) ** 2 / (2 * (top - low))
}

export function inked(shaped: Shaped, { size, tracking, x, y }: Placed, w: number, h: number, out: Float32Array) {
  const { lines, glyphOf } = size < fineFrom ? shaped.coarse : shaped.fine
  out.fill(0, 0, w * h)
  for (let each = 0; each < glyphOf.length; each += 1) {
    const move = x + glyphOf[each]! * tracking
    let [x0, y0, x1, y1] = [
      move + lines[each * 4]! * size,
      y - lines[each * 4 + 1]! * size,
      move + lines[each * 4 + 2]! * size,
      y - lines[each * 4 + 3]! * size,
    ]
    if (y0 === y1) continue
    let way = 1
    if (y0 > y1) {
      ;[x0, y0, x1, y1] = [x1, y1, x0, y0]
      way = -1
    }
    const slope = (x1 - x0) / (y1 - y0)
    let own = y0 < 0 ? x0 - y0 * slope : x0
    for (let row = Math.max(0, Math.floor(y0)); row < Math.min(h, Math.ceil(y1)); row += 1) {
      const high = Math.min(row + 1, y1) - Math.max(row, y0)
      const next = own + slope * high
      const deep = high * way
      const [from, to] = own < next ? [own, next] : [next, own]
      own = next
      const [low, top] = [Math.max(0, Math.min(w, from)), Math.max(0, Math.min(w, to))]
      const start = row * w
      let [passed, before] = [0, 0]
      for (let column = Math.floor(low); column < Math.min(w, Math.ceil(top) + 1); column += 1) {
        const upTo = filled(column + 1, low, top)
        const covered = upTo - passed
        passed = upTo
        out[start + column]! += deep * (covered - before)
        before = covered
      }
    }
  }
  for (let row = 0; row < h; row += 1) {
    let sum = 0
    for (let at = row * w; at < (row + 1) * w; at += 1) {
      sum += out[at]!
      out[at] = Math.min(1, Math.abs(sum))
    }
  }
}
