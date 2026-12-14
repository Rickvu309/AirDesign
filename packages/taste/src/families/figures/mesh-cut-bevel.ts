import { BlockPropertyError, counts } from "../../tree/index.js"
import { figureFacts } from "./facts.js"
import { edgeMode, withEdgeMode } from "./mesh-default-edge.js"
import { type Emit, type Point, type Vertex, boolean } from "./solids/index.js"

const seamFacts = counts({ places: 10_000 })

type Tri = readonly [Vertex, Vertex, Vertex]
type Mode = "round" | "cheap" | "sharp"

function isTight(error: unknown): boolean {
  return error instanceof BlockPropertyError && /120,000 triangles|60,000 triangles|too much work/.test(error.message)
}

function sealed(triangles: readonly Tri[]): boolean {
  const edges = new Map<string, number>()
  const stamp = (p: Point) => p.map((value) => String(Math.round(value * seamFacts.places))).join(",")
  for (const tri of triangles) {
    const keys = tri.map(({ p }) => stamp(p))
    if (new Set(keys).size < figureFacts.triple) continue
    for (let at = 0; at < figureFacts.triple; at += 1) {
      const from = keys[at]!
      const to = keys[(at + 1) % figureFacts.triple]!
      const back = `${to}>${from}`
      if (edges.has(back)) {
        const left = edges.get(back)! - 1
        if (left === 0) edges.delete(back)
        else edges.set(back, left)
      } else edges.set(`${from}>${to}`, (edges.get(`${from}>${to}`) ?? 0) + 1)
    }
  }
  return edges.size === 0
}

function overRoom(): never {
  throw new BlockPropertyError(
    "parts",
    "figure: a studio scene holds 120,000 triangles. Reduce resolution, segments or repeat count",
  )
}

export function buildBoolean(
  shape: unknown,
  room: number,
  draw: (part: unknown, emit: Emit) => void,
  used: number,
): { triangles: Tri[]; work: number } {
  const ladder: readonly Mode[] = ["round", "cheap", "sharp"]
  const modes = ladder.slice(ladder.indexOf(edgeMode()))
  let failure: unknown
  for (const next of modes) {
    const held: Tri[] = []
    try {
      let work = 0
      withEdgeMode(next, () => {
        work = boolean(
          shape as Readonly<Record<string, unknown>>,
          (a, b, c) => {
            held.push([a, b, c])
            if (held.length > room) overRoom()
          },
          draw,
          used,
        )
      })
      if (held.length > room || (next !== "sharp" && !sealed(held))) {
        if (next === "sharp") overRoom()
        continue
      }
      return { triangles: held, work }
    } catch (error) {
      failure = error
      if (next === "sharp" || !isTight(error)) throw error
    }
  }
  throw failure
}
