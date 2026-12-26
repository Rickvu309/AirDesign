import { holed, mostHoled } from "./body.js"
import { cells, distanceInside } from "./distance.js"

type Span = readonly [from: number, to: number]
export type Outline = {
  readonly top: number
  readonly tall: number
  readonly middle: number
  readonly wide: number
  readonly full: number
  readonly spans: readonly Span[]
}

const sticksOut = 0.08
const leastFilled = 0.9
const smoothing = 6

const filledIn = (line: Uint8Array): Span => [line.indexOf(1), line.lastIndexOf(1) + 1]

function smoothed(spans: readonly Span[]): readonly Span[] {
  let from = spans
  for (let round = 0; round < smoothing; round++) {
    const before = from
    from = before.map((here, at) => {
      const [above, below] = [before[at - 1] ?? here, before[at + 1] ?? here]
      return [(above[0] + 2 * here[0] + below[0]) / 4, (above[1] + 2 * here[1] + below[1]) / 4]
    })
  }
  return from
}

export function outlineIn(mask: Uint8Array): Outline | null {
  const columns = new Uint8Array(cells)
  const rows = new Uint8Array(cells)
  for (const [at, is] of mask.entries()) {
    columns[at % cells] ||= is
    rows[Math.floor(at / cells)] ||= is
  }
  const [top, bottom] = filledIn(rows)
  const [left, right] = filledIn(columns)
  if (top < 0 || holed(mask) > mostHoled) return null
  const reach = Math.max(2, sticksOut * Math.min(right - left, bottom - top))
  const core = distanceInside(Uint8Array.from(distanceInside(mask), (far) => (far > reach ? 0 : 1)))
  const bulk = Uint8Array.from(mask, (is, at) => (is && core[at]! < reach ? 1 : 0))
  const lines = Array.from({ length: bottom - top }, (_, at) =>
    filledIn(bulk.subarray((top + at) * cells, (top + at + 1) * cells)),
  )
  const held = lines.filter(([from]) => from >= 0)
  const spanned = held.reduce((sum, [from, to]) => sum + to - from, 0)
  const [all, kept] = [mask, bulk].map((each) => each.reduce((sum, is) => sum + is, 0)) as [number, number]
  if (kept < leastFilled * all || kept < leastFilled * spanned) return null
  const first = lines.findIndex(([from]) => from >= 0)
  let last = lines[first]!
  const spans = smoothed(lines.map((span) => (last = span[0] < 0 ? last : span)))
  const from = Math.min(...held.map(([start]) => start))
  const to = Math.max(...held.map(([, end]) => end))
  const widths = held.map(([start, end]) => end - start).sort((a, b) => a - b)
  const usual = widths[Math.floor(widths.length * 0.9)]!
  const full = Math.min(1, spanned / (usual * (bottom - top)))
  return { full, top, tall: bottom - top, middle: (from + to) / 2, wide: to - from, spans }
}

export type Edges = readonly [number, number]

export function edgesAt({ spans, middle, tall }: Outline, share: number): Edges {
  const [from, to] = spans[Math.min(spans.length - 1, Math.floor(share * spans.length))]!
  return [(from - middle) / tall, (to - middle) / tall]
}
