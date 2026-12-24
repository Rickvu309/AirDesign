import { cubeFacts as f } from "./facts.js"
import type { Cube, Spot } from "./lay.js"

type Node = readonly [number, number]

const key = ([x, z]: Node) => `${String(x)},${String(z)}`

export function shadowLoops(cubes: readonly Cube[]): readonly (readonly Spot[])[] {
  const triangles = new Map<string, readonly Node[]>()
  const add = (id: string, points: readonly Node[]) => triangles.set(id, points)
  const square = (x: number, z: number) => {
    const at = key([x, z])
    add(`${at}a`, [
      [x, z],
      [x + 1, z],
      [x, z + 1],
    ])
    add(`${at}b`, [
      [x + 1, z],
      [x + 1, z + 1],
      [x, z + 1],
    ])
  }
  const swept = (x: number, z: number) => {
    square(x, z)
    square(x + 1, z - 1)
    const [left, right] = [key([x, z - 1]), key([x + 1, z])]
    add(`${left}b`, [
      [x + 1, z - 1],
      [x + 1, z],
      [x, z],
    ])
    add(`${right}a`, [
      [x + 1, z],
      [x + 2, z],
      [x + 1, z + 1],
    ])
  }
  for (const {
    at: [across, up, near],
  } of cubes)
    for (let i = 0; i < f.lattice; i += 1)
      for (let k = 0; k < f.lattice; k += 1) swept(across * f.lattice + i + up, near * f.lattice + k - up)
  const edges = new Map<string, readonly [Node, Node]>()
  for (const points of triangles.values())
    points.forEach((from, at) => {
      const to = points[(at + 1) % points.length]!
      const back = `${key(to)}|${key(from)}`
      if (edges.has(back)) edges.delete(back)
      else edges.set(`${key(from)}|${key(to)}`, [from, to])
    })
  const leaving = new Map<string, Node[]>()
  for (const [from, to] of edges.values()) leaving.set(key(from), [...(leaving.get(key(from)) ?? []), to])
  const loops: Spot[][] = []
  for (const [from] of edges.values()) {
    const loop: Node[] = []
    let at: Node | undefined = from
    while (at !== undefined) {
      const next: Node | undefined = leaving.get(key(at))?.pop()
      if (next === undefined) break
      loop.push(at)
      at = next
    }
    const turns = loop.filter((point, k) => {
      const [before, after] = [loop.at(k - 1)!, loop[(k + 1) % loop.length]!]
      return (point[0] - before[0]) * (after[1] - point[1]) !== (point[1] - before[1]) * (after[0] - point[0])
    })
    if (turns.length > 2) loops.push(turns.map(([x, z]) => [x / f.lattice, 0, z / f.lattice] as const))
  }
  return loops
}
