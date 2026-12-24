export type Hole = { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

export function grown(hole: Uint8Array, width: number, height: number, reach: number): Uint8Array {
  const out = Uint8Array.from(hole)
  const spans = Array.from({ length: reach * 2 + 1 }, (_, at) => Math.round(Math.sqrt(reach ** 2 - (at - reach) ** 2)))
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      const at = y * width + x
      if (hole[at] === 0) continue
      const inside =
        x > 0 &&
        x < width - 1 &&
        y > 0 &&
        y < height - 1 &&
        hole[at - 1] === 1 &&
        hole[at + 1] === 1 &&
        hole[at - width] === 1 &&
        hole[at + width] === 1
      if (inside) continue
      for (const [index, span] of spans.entries()) {
        const row = y + index - reach
        if (row < 0 || row >= height) continue
        out.fill(1, row * width + Math.max(0, x - span), row * width + Math.min(width, x + span + 1))
      }
    }
  return out
}

const straight = 1
const diagonal = 1.4
const knight = 2.1969

export function distanceTo(hole: Uint8Array, width: number, height: number): Float32Array {
  const edge = 2
  const wide = width + edge * 2
  const far = new Float32Array(wide * (height + edge * 2)).fill(1e6)
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) if (hole[y * width + x] === 1) far[(y + edge) * wide + x + edge] = 0
  const pass = (at: number, way: number): void => {
    if (far[at] === 0) return
    far[at] = Math.min(
      far[at]!,
      far[at - way]! + straight,
      far[at - way * wide]! + straight,
      far[at - way * (wide + 1)]! + diagonal,
      far[at - way * (wide - 1)]! + diagonal,
      far[at - way * (wide + 2)]! + knight,
      far[at - way * (wide - 2)]! + knight,
      far[at - way * (wide * 2 + 1)]! + knight,
      far[at - way * (wide * 2 - 1)]! + knight,
    )
  }
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) pass((y + edge) * wide + x + edge, 1)
  for (let y = height - 1; y >= 0; y -= 1)
    for (let x = width - 1; x >= 0; x -= 1) pass((y + edge) * wide + x + edge, -1)
  const out = new Float32Array(width * height)
  for (let y = 0; y < height; y += 1)
    out.set(far.subarray((y + edge) * wide + edge, (y + edge) * wide + edge + width), y * width)
  return out
}

function squared(hole: Uint8Array, width: number, height: number, reach: number): Uint8Array {
  const spread = (source: Uint8Array, lines: number, length: number, line: number, step: number): Uint8Array => {
    const out = new Uint8Array(source.length)
    for (let each = 0; each < lines; each += 1) {
      let until = -1
      for (let at = 0; at < length + reach; at += 1) {
        if (at < length && source[each * line + at * step] === 1) until = at + reach * 2
        if (at >= reach && at <= until) out[each * line + (at - reach) * step] = 1
      }
    }
    return out
  }
  return spread(spread(hole, height, width, width, 1), width, height, 1, width)
}

export function partsOf(
  hole: Uint8Array,
  width: number,
  height: number,
  gap: number,
): { readonly labels: Int32Array; readonly parts: readonly Hole[] } {
  const near = squared(hole, width, height, Math.floor(gap / 2))
  const labels = new Int32Array(near.length)
  const parts: Hole[] = []
  for (let start = 0; start < near.length; start += 1) {
    if (near[start] === 0 || labels[start] !== 0) continue
    const label = parts.length + 1
    let [left, right, top, bottom] = [width, 0, height, 0]
    const open = [start]
    labels[start] = label
    for (let at = open.pop(); at !== undefined; at = open.pop()) {
      const x = at % width
      const y = (at - x) / width
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
      for (let row = Math.max(0, y - 1); row <= Math.min(height - 1, y + 1); row += 1)
        for (let column = Math.max(0, x - 1); column <= Math.min(width - 1, x + 1); column += 1) {
          const next = row * width + column
          if (near[next] === 0 || labels[next] !== 0) continue
          labels[next] = label
          open.push(next)
        }
    }
    parts.push({ x: left, y: top, width: right - left + 1, height: bottom - top + 1 })
  }
  return { labels, parts }
}
