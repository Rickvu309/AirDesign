export type Grid = {
  readonly x: number
  readonly y: number
  readonly scale: number
  readonly width: number
  readonly height: number
  readonly data: Float32Array
}

type Edge = { x0: number; y0: number; x1: number; y1: number; up: 1 | -1 }

const rows = 4

export function emptyGrid(x: number, y: number, w: number, h: number, scale: number): Grid {
  const width = Math.max(1, Math.ceil(w * scale))
  const height = Math.max(1, Math.ceil(h * scale))
  return { x, y, scale, width, height, data: new Float32Array(width * height) }
}

export const like = (grid: Grid, data: Float32Array = new Float32Array(grid.data.length)): Grid => ({ ...grid, data })

function edgesOf(ops: string, grid: Grid, dx: number, dy: number): Edge[] {
  const edges: Edge[] = []
  const to = (x: number, y: number): [number, number] => [
    (x + dx - grid.x) * grid.scale,
    (y + dy - grid.y) * grid.scale,
  ]
  let pen: [number, number] = [0, 0]
  let start: [number, number] = [0, 0]
  let stack: number[] = []
  const line = (next: [number, number]) => {
    if (next[1] !== pen[1])
      edges.push(
        next[1] > pen[1]
          ? { x0: pen[0], y0: pen[1], x1: next[0], y1: next[1], up: 1 }
          : { x0: next[0], y0: next[1], x1: pen[0], y1: pen[1], up: -1 },
      )
    pen = next
  }
  for (const token of ops.split(" ")) {
    if (token === "m") {
      if (pen !== start) line(start)
      pen = to(stack[0]!, stack[1]!)
      start = pen
    } else if (token === "l") line(to(stack[0]!, stack[1]!))
    else if (token === "c") {
      const [a, b, c] = [to(stack[0]!, stack[1]!), to(stack[2]!, stack[3]!), to(stack[4]!, stack[5]!)]
      const from = pen
      const reach = Math.hypot(a[0] - from[0], a[1] - from[1]) + Math.hypot(b[0] - a[0], b[1] - a[1])
      const steps = Math.min(64, Math.max(2, Math.ceil((reach + Math.hypot(c[0] - b[0], c[1] - b[1])) / 3)))
      for (let step = 1; step <= steps; step += 1) {
        const t = step / steps
        const u = 1 - t
        line([
          u * u * u * from[0] + 3 * u * u * t * a[0] + 3 * u * t * t * b[0] + t * t * t * c[0],
          u * u * u * from[1] + 3 * u * u * t * a[1] + 3 * u * t * t * b[1] + t * t * t * c[1],
        ])
      }
    } else if (token === "h") line(start)
    else if (token !== "") {
      stack.push(Number(token))
      continue
    }
    stack = []
  }
  line(start)
  return edges
}

export function fillPath(grid: Grid, ops: string, alpha = 1, dx = 0, dy = 0): void {
  const edges = edgesOf(ops, grid, dx, dy).sort((a, b) => a.y0 - b.y0)
  const { width, height, data } = grid
  const row = new Float32Array(width + 1)
  let next = 0
  let active: Edge[] = []
  const crossings: { x: number; up: number }[] = []
  for (let y = 0; y < height; y += 1) {
    row.fill(0)
    let touched = false
    for (let sub = 0; sub < rows; sub += 1) {
      const sy = y + (sub + 0.5) / rows
      while (next < edges.length && edges[next]!.y0 <= sy) active.push(edges[next++]!)
      active = active.filter((edge) => edge.y1 > sy)
      crossings.length = 0
      for (const edge of active)
        if (edge.y0 <= sy)
          crossings.push({ x: edge.x0 + ((sy - edge.y0) / (edge.y1 - edge.y0)) * (edge.x1 - edge.x0), up: edge.up })
      if (crossings.length < 2) continue
      crossings.sort((a, b) => a.x - b.x)
      let winding = 0
      for (let at = 0; at < crossings.length - 1; at += 1) {
        winding += crossings[at]!.up
        if (winding === 0) continue
        const from = Math.max(0, crossings[at]!.x)
        const to = Math.min(width, crossings[at + 1]!.x)
        if (to <= from) continue
        touched = true
        const left = Math.floor(from)
        const right = Math.floor(to)
        if (left === right) row[left]! += (to - from) / rows
        else {
          row[left]! += (left + 1 - from) / rows
          for (let x = left + 1; x < right; x += 1) row[x]! += 1 / rows
          if (right < width) row[right]! += (to - right) / rows
        }
      }
    }
    if (!touched) continue
    for (let x = 0; x < width; x += 1) {
      const at = y * width + x
      data[at] = data[at]! + (1 - data[at]!) * Math.min(1, row[x]!) * alpha
    }
  }
}

function boxAcross(grid: Grid, source: Float32Array, target: Float32Array, left: number, right: number, edge: number) {
  const { width, height } = grid
  const size = left + right + 1
  const padded = new Float64Array(width + size).fill(edge)
  for (let y = 0; y < height; y += 1) {
    const base = y * width
    padded.set(source.subarray(base, base + width), left)
    let sum = 0
    for (let i = 0; i < size; i += 1) sum += padded[i]!
    for (let i = 0; i < width; i += 1) {
      target[base + i] = sum / size
      sum += padded[i + size]! - padded[i]!
    }
  }
}

function boxDown(grid: Grid, source: Float32Array, target: Float32Array, left: number, right: number, edge: number) {
  const { width, height } = grid
  const size = left + right + 1
  const outside = new Float32Array(width).fill(edge)
  const row = (at: number) =>
    at < left || at >= left + height ? outside : source.subarray((at - left) * width, (at - left + 1) * width)
  const sums = new Float64Array(width)
  for (let i = 0; i < size; i += 1) {
    const next = row(i)
    for (let x = 0; x < width; x += 1) sums[x]! += next[x]!
  }
  for (let y = 0; y < height; y += 1) {
    const [last, next] = [row(y), row(y + size)]
    const base = y * width
    for (let x = 0; x < width; x += 1) {
      target[base + x] = sums[x]! / size
      sums[x]! += next[x]! - last[x]!
    }
  }
}

export function blur(grid: Grid, deviation: number, edge = 0): Grid {
  const sigma = deviation * grid.scale
  if (sigma <= 0) return grid
  const d = Math.max(1, Math.floor((sigma * 3 * Math.sqrt(2 * Math.PI)) / 4 + 0.5))
  const passes: [number, number][] =
    d % 2 === 1
      ? [
          [(d - 1) / 2, (d - 1) / 2],
          [(d - 1) / 2, (d - 1) / 2],
          [(d - 1) / 2, (d - 1) / 2],
        ]
      : [
          [d / 2, d / 2 - 1],
          [d / 2 - 1, d / 2],
          [d / 2, d / 2],
        ]
  let a = Float32Array.from(grid.data)
  let b = new Float32Array(a.length)
  for (const pass of [boxAcross, boxDown])
    for (const [left, right] of passes) {
      pass(grid, a, b, left, right, edge)
      ;[a, b] = [b, a]
    }
  return like(grid, a)
}

export function shift(grid: Grid, dx: number, dy: number): Grid {
  const { width, height, data } = grid
  const out = new Float32Array(data.length)
  const ox = dx * grid.scale
  const oy = dy * grid.scale
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : data[y * width + x]!)
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      const sx = x - ox
      const sy = y - oy
      const fx = Math.floor(sx)
      const fy = Math.floor(sy)
      const tx = sx - fx
      const ty = sy - fy
      out[y * width + x] =
        at(fx, fy) * (1 - tx) * (1 - ty) +
        at(fx + 1, fy) * tx * (1 - ty) +
        at(fx, fy + 1) * (1 - tx) * ty +
        at(fx + 1, fy + 1) * tx * ty
    }
  return like(grid, out)
}

export function erode(grid: Grid, radius: number): Grid {
  const r = Math.round(radius * grid.scale)
  if (r <= 0) return grid
  const { width, height } = grid
  const pass = (source: Float32Array, length: number, stride: number, count: number, step: number) => {
    const target = new Float32Array(source.length)
    const window = 2 * r + 1
    if (window > length) return target
    const indices = new Int32Array(length)
    const values = new Float32Array(length)
    for (let line = 0; line < count; line += 1) {
      const base = line * step
      let head = 0
      let tail = 0
      for (let j = 0; j < length; j += 1) {
        const raw = source[base + j * stride]!
        const value = raw < 1 ? raw : 1
        while (tail > head && values[tail - 1]! >= value) tail -= 1
        indices[tail] = j
        values[tail] = value
        tail += 1
        if (indices[head]! <= j - window) head += 1
        if (j >= window - 1) target[base + (j - r) * stride] = values[head]!
      }
    }
    return target
  }
  return like(grid, pass(pass(grid.data, width, 1, height, width), height, width, width, 1))
}

export function gray(grid: Grid, scale = 1): Uint8Array {
  const out = new Uint8Array(grid.data.length)
  for (let at = 0; at < out.length; at += 1)
    out[at] = Math.round(Math.min(1, Math.max(0, grid.data[at]! * scale)) * 255)
  return out
}
