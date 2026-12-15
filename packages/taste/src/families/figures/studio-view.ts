import { counts } from "../../tree/index.js"
import { camera as front, sampling, sweep } from "./studio-depth.js"
import { contact, floorBasis } from "./studio-floor.js"
import { anchors, partAt } from "./studio-anchors.js"
import { seeThrough } from "./studio-ghost.js"
import { type Hidden, hiddenParts } from "./studio-hidden.js"
import type { Studio } from "./studio-scene.js"
import { coverOf, standIn } from "./studio-stand-in.js"
import { eye, projected, seenCut } from "./studio-lens.js"

const grid = counts({ view: 400 })

export type StudioView = {
  readonly width: number
  readonly pins: readonly {
    readonly on: string
    readonly across: number
    readonly behind?: string
    readonly over?: string
  }[]
  readonly hidden: readonly Hidden[]
  readonly shares: ReadonlyMap<number, number>
}

export function studioView(scene: Studio): StudioView {
  const clear = seeThrough(scene.surfaces)
  const standing = scene.lens?.standing ? scene.lens : undefined
  const faces = standing ? projected(scene.faces, standing) : scene.faces
  const floor =
    scene.ground && !standing
      ? contact(sweep(scene.faces, floorBasis(scene.camera), sampling.drag), scene.camera, scene.ground)?.bounds
      : undefined
  const frame = standing && { ...(standing.window ? { window: standing.window } : {}), eye: eye(standing)! }
  const pass = sweep(faces, front, grid.view, clear, floor, undefined, seenCut(standing, scene.cut), frame)
  const { ids, front: glass, width, height } = pass
  const seen = new Map<number, number>()
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i]! || glass[i] || 0
    if (!id) continue
    seen.set(id, (seen.get(id) ?? 0) + 1)
  }
  const pins = scene.pins.map(({ on }) => {
    const part = scene.names.indexOf(on)
    let shown = 0
    for (const [id, count] of seen) if (partAt(id) === part) shown += count
    const across = (2 * Math.sqrt(shown / Math.PI)) / width
    const stand = shown === 0 ? standIn(faces, pass, part) : undefined
    if (stand !== undefined) return { on, across, over: scene.names[coverOf(pass, stand)]! }
    if (!clear?.[part]) return { on, across }
    const under = new Map<number, number>()
    const open = new Uint32Array(ids.length)
    for (let i = 0; i < ids.length; i++) {
      if (!glass[i] || partAt(glass[i]!) !== part) continue
      if (ids[i]) under.set(partAt(ids[i]!), (under.get(partAt(ids[i]!)) ?? 0) + 1)
      else open[i] = glass[i]!
    }
    const most = [...under.entries()].toSorted((a, b) => b[1] - a[1])[0]
    const rim = anchors({ ids: open, width, height }, [part]).size
    return { on, across, ...(most && !rim ? { behind: scene.names[most[0]]! } : {}) }
  })
  const shares = new Map<number, number>()
  for (const [id, count] of seen) {
    const part = partAt(id)
    shares.set(part, (shares.get(part) ?? 0) + count / ids.length)
  }
  return { width, pins, hidden: standing ? [] : hiddenParts(scene, pass, clear), shares }
}
