const token = /([A-Za-z])|(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/g

export type Extent = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

type Drawn = readonly [string, string | readonly string[], number?]
type Part = { readonly view: readonly [number, number, number, number]; readonly paths: readonly Drawn[] }

export function unionExtent(parts: readonly Extent[]): Extent | undefined {
  let box: Extent | undefined
  for (const part of parts) {
    if (box === undefined) {
      box = part
      continue
    }
    const x = Math.min(box.x, part.x)
    const y = Math.min(box.y, part.y)
    const right = Math.max(box.x + box.w, part.x + part.w)
    const bottom = Math.max(box.y + box.h, part.y + part.h)
    box = { x, y, w: right - x, h: bottom - y }
  }
  return box
}

export function pathExtent(d: string): Extent | undefined {
  let command = ""
  let cx = 0
  let cy = 0
  let sx = 0
  let sy = 0
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let args: number[] = []
  const mark = (x: number, y: number) => {
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  }
  const run = () => {
    const relative = command === command.toLowerCase()
    const op = command.toLowerCase()
    if (op === "m" || op === "l") {
      for (let index = 0; index + 1 < args.length; index += 2) {
        const x = relative ? cx + args[index]! : args[index]!
        const y = relative ? cy + args[index + 1]! : args[index + 1]!
        mark(x, y)
        cx = x
        cy = y
        if (op === "m" && index === 0) {
          sx = x
          sy = y
        }
      }
    } else if (op === "c") {
      const pair = "xy".length
      const pairs = ["start", "bend", "end"]
      const span = pairs.length * pair
      for (let index = 0; index + span - 1 < args.length; index += span) {
        const ox = relative ? cx : 0
        const oy = relative ? cy : 0
        for (let step = 0; step < pairs.length; step += 1) {
          const at = index + step * pair
          const x = ox + args[at]!
          const y = oy + args[at + 1]!
          mark(x, y)
          if (step === pairs.length - 1) {
            cx = x
            cy = y
          }
        }
      }
    } else if (op === "z") {
      cx = sx
      cy = sy
    }
  }
  for (const match of d.matchAll(token)) {
    if (match[1] !== undefined) {
      if (command !== "") run()
      command = match[1]
      args = []
      continue
    }
    if (match[2] !== undefined) args.push(Number(match[2]))
  }
  if (command !== "") run()
  if (!Number.isFinite(minX)) return undefined
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
}

const places = Number("1e6")

export function fitPath(d: string, box: Extent): string {
  let out = ""
  let command = ""
  let at = 0
  const write = (value: number) => {
    const rounded = Math.round(value * places) / places
    out += (at > 0 ? " " : "") + String(rounded)
    at += 1
  }
  for (const match of d.matchAll(token)) {
    if (match[1] !== undefined) {
      command = match[1]
      at = 0
      out += command
      continue
    }
    if (match[2] === undefined) continue
    const value = Number(match[2])
    const across = at % 2 === 0
    const size = across ? box.w : box.h
    const origin = across ? box.x : box.y
    const relative = command.toLowerCase() === command
    write(size === 0 ? 0 : (relative ? value : value - origin) / size)
  }
  return out
}

const pathLimit = Number("4000")

export function packPath(text: string): readonly string[] {
  const out: string[] = []
  let rest = text
  while (rest.length > pathLimit) {
    let at = pathLimit
    while (at > 0 && rest[at] !== " " && rest[at]?.toLowerCase() === rest[at]?.toUpperCase()) at -= 1
    if (at === 0) at = pathLimit
    out.push(rest.slice(0, at))
    rest = rest.slice(at)
  }
  if (rest.length > 0) out.push(rest)
  return out
}

export function partExtent(part: Part, origin: readonly [number, number]): Extent | undefined {
  const [vx, vy, vw, vh] = part.view
  const pieces: Extent[] = []
  for (const path of part.paths) {
    const body = path[1]
    const drawn = pathExtent(typeof body === "string" ? body : body.join(""))
    if (drawn === undefined) continue
    pieces.push({
      x: origin[0] + vx + drawn.x * vw,
      y: origin[1] + vy + drawn.y * vh,
      w: drawn.w * vw,
      h: drawn.h * vh,
    })
  }
  return unionExtent(pieces)
}
