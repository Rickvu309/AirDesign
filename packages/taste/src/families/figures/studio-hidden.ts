import { counts } from "../../tree/index.js"
import { type Camera, type Point, depthOf, project, toward, viewOf } from "./camera.js"
import { partAt } from "./studio-anchors.js"
import { type Pass, camera as front, sweep } from "./studio-depth.js"
import type { Bounds } from "./studio-floor.js"
import { finishes } from "./studio-finish.js"
import { type Faces, type Studio, stride } from "./studio-scene.js"
import type { Cut } from "./studio-section.js"

const look = counts({
  view: 400,
  coarse: 200,
  least: 0.065,
  small: 0.01,
  enough: 0.5,
  fewest: 24,
  kept: 0.25,
  most: 0.8,
  named: 3,
  facing: 0.3,
  corners: 3,
  vertex: 6,
  id: 18,
  tenth: 10,
  hundredth: 100,
  turn: 360,
  high: 60,
  low: 20,
  middle: 45,
  eighth: 45,
  quarter: 90,
  half: 180,
})
const turns = [look.eighth, -look.eighth, look.quarter, -look.quarter, look.half]

export type Hidden = {
  readonly on: string
  readonly shown: number
  readonly by: readonly string[]
  readonly section?: {
    readonly at: Point
    readonly toward: Point
    readonly whole: readonly string[]
    readonly shown: number
  }
  readonly glass?: number
  readonly camera?: Camera & { readonly shown: number }
}

type Trial = { readonly faces: Faces; readonly own: Faces; readonly clear?: Float32Array; readonly cut?: Cut }
type Seen = {
  readonly shown: number
  readonly alone: number
  readonly by: ReadonlyMap<number, number>
  readonly drawn: ReadonlyMap<number, number>
}

function only(faces: Faces, part: number) {
  const kept: number[] = []
  for (let a = 0; a < faces.length; a += stride) if (partAt(faces[a + look.id]! + 1) === part) kept.push(a)
  const out = new Float64Array(kept.length * stride)
  kept.forEach((a, k) => out.set(faces.subarray(a, a + stride), k * stride))
  return out
}

function drawnOf(pass: Pass) {
  const each = new Map<number, number>()
  let all = 0
  for (let i = 0; i < pass.ids.length; i++) {
    const solid = partAt(pass.ids[i]!),
      glass = partAt(pass.front[i]!)
    if (solid < 0 && glass < 0) continue
    all++
    if (solid >= 0) each.set(solid, (each.get(solid) ?? 0) + 1)
    if (glass >= 0 && glass !== solid) each.set(glass, (each.get(glass) ?? 0) + 1)
  }
  return { all, each }
}

const windowOf = ({ x0, y0, x1, y1 }: Bounds): { window: Bounds } => ({ window: { x0, y0, x1, y1 } })

function seenIn({ faces, own, clear, cut }: Trial, part: number, given?: Pass): Seen {
  const resolution = given ? look.view : look.coarse
  const pass = given ?? sweep(faces, front, resolution, clear, undefined, undefined, cut)
  const solo = sweep(own, front, resolution, clear, undefined, undefined, cut, windowOf(pass))
  const mine = (ids: Uint32Array, glass: Uint32Array, i: number) =>
    partAt(ids[i]!) === part || partAt(glass[i]!) === part
  const by = new Map<number, number>()
  let shown = 0,
    alone = 0
  for (let i = 0; i < solo.ids.length; i++) {
    if (!mine(solo.ids, solo.front, i)) continue
    alone++
    if (mine(pass.ids, pass.front, i)) shown++
    else {
      const other = partAt(pass.ids[i]! || pass.front[i]!)
      if (other >= 0) by.set(other, (by.get(other) ?? 0) + 1)
    }
  }
  return { shown, alone, by, drawn: given ? new Map() : drawnOf(pass).each }
}

const share = ({ shown, alone }: Seen) => (alone ? shown / alone : 1)
const rounded = (value: number, places: number) => Math.round(value * places) / places || 0

function rotation(camera: Camera) {
  const view = viewOf(camera)
  const { sinA, cosA, sinE, cosE } = view
  return {
    screen: (w: Point): Point => [...project(w, view), depthOf(w, view)],
    world: ([x, y, z]: Point): Point => [
      sinA * x + cosA * sinE * y + cosA * cosE * z,
      -cosA * x + sinA * sinE * y + sinA * cosE * z,
      -cosE * y + sinE * z,
    ],
  }
}

function centreOf(own: Faces): Point {
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity]
  for (let a = 0; a < own.length; a += stride)
    for (let c = 0; c < look.corners; c++)
      for (let axis = 0; axis < look.corners; axis++) {
        const value = own[a + c * look.vertex + axis]!
        low[axis] = Math.min(low[axis]!, value)
        high[axis] = Math.max(high[axis]!, value)
      }
  return [(low[0]! + high[0]!) / 2, (low[1]! + high[1]!) / 2, (low[2]! + high[2]!) / 2]
}

type Judge = (seen: Seen) => number | undefined

function sectionFix(scene: Studio, trial: Trial, part: number, whole: readonly number[], judge: Judge) {
  const { screen, world } = rotation(scene.camera)
  const at = world(centreOf(trial.own)).map((value) => rounded(value, 1)) as unknown as Point
  const facing = toward(viewOf(scene.camera))
  const along = (axis: Point) => axis[0] * facing[0] + axis[1] * facing[1] + axis[2] * facing[2]
  const axes = ([0, 1, 2] as const)
    .map((axis): Point => {
      const sign = Math.sign(facing[axis]) || 1
      return [axis === 0 ? sign : 0, axis === 1 ? sign : 0, axis === 2 ? sign : 0]
    })
    .filter((axis) => along(axis) >= look.facing)
    .toSorted((a, b) => along(b) - along(a))
  const kept = new Uint8Array(scene.names.length)
  for (const each of [part, ...whole]) kept[each] = 1
  const point = screen(at)
  for (const direction of [...axes, facing.map((value) => rounded(value, look.hundredth)) as unknown as Point]) {
    const normal = screen(direction)
    const size = Math.hypot(...normal)
    const unit: Point = [normal[0] / size, normal[1] / size, normal[2] / size]
    const cut: Cut = { normal: unit, offset: unit[0] * point[0] + unit[1] * point[1] + unit[2] * point[2], whole: kept }
    const shown = judge(seenIn({ ...trial, cut }, part))
    if (shown !== undefined)
      return { at, toward: direction, whole: [part, ...whole].map((each) => scene.names[each]!), shown }
  }
  return undefined
}

function glassFix(trial: Trial, scene: Studio, part: number, by: readonly number[], judge: Judge) {
  const clear = Float32Array.from(scene.surfaces, (surface) => surface.transmission)
  for (const each of by) clear[each] = finishes.glass!.transmission!
  return judge(seenIn({ ...trial, clear }, part))
}

function turned(scene: Studio, faces: Faces, camera: Camera) {
  const { world } = rotation(scene.camera)
  const { screen } = rotation(camera)
  const out = Float64Array.from(faces)
  for (let a = 0; a < out.length; a += stride)
    for (let c = 0; c < look.corners; c++) {
      const at = a + c * look.vertex
      out.set(screen(world([out[at]!, out[at + 1]!, out[at + 2]!])), at)
    }
  return out
}

function cameraFix(scene: Studio, trial: Trial, part: number, judge: Judge) {
  const { azimuth, elevation } = scene.camera
  const wrap = (value: number) => ((value % look.turn) + look.turn) % look.turn
  const views: Camera[] = [
    ...turns.map((turn) => ({ azimuth: wrap(azimuth + turn), elevation })),
    { azimuth, elevation: elevation < look.middle ? look.high : look.low },
  ]
  const { world } = rotation(scene.camera)
  let best: (Camera & { shown: number }) | undefined
  for (const camera of views) {
    const { screen } = rotation(camera)
    const cut = trial.cut && { ...trial.cut, normal: screen(world(trial.cut.normal)) }
    const faces = turned(scene, trial.faces, camera),
      own = turned(scene, trial.own, camera)
    const shown = judge(
      seenIn({ faces, own, ...(trial.clear ? { clear: trial.clear } : {}), ...(cut ? { cut } : {}) }, part),
    )
    if (shown !== undefined && (!best || shown > best.shown)) best = { ...camera, shown }
  }
  return best
}

export function hiddenParts(scene: Studio, pass: Pass, clear?: Float32Array): readonly Hidden[] {
  const found: Hidden[] = []
  const drawn = drawnOf(pass)
  const pinned = [...new Set(scene.pins.map((pin) => scene.names.indexOf(pin.on)))].filter((part) => part >= 0)
  let before: ReadonlyMap<number, number> | undefined
  for (const part of pinned) {
    if (found.length >= look.named) break
    if ((drawn.each.get(part) ?? 0) >= drawn.all * look.small) continue
    const own = only(scene.faces, part)
    if (!own.length) continue
    const trial: Trial = {
      faces: scene.faces,
      own,
      ...(clear ? { clear } : {}),
      ...(scene.cut ? { cut: scene.cut } : {}),
    }
    const seen = seenIn(trial, part, pass)
    if (seen.alone < look.fewest || share(seen) >= look.least) continue
    const missing = seen.alone - seen.shown
    const by: number[] = []
    let covered = 0
    for (const [other, count] of [...seen.by.entries()].toSorted((a, b) => b[1] - a[1])) {
      if (by.length >= look.named || covered >= missing * look.most) break
      by.push(other)
      covered += count
    }
    before ??= seenIn(trial, part).drawn
    const was = before
    const judge: Judge = (after) =>
      share(after) >= look.enough &&
      pinned.every(
        (other) =>
          other === part || (after.drawn.get(other) ?? 0) >= Math.min((was.get(other) ?? 0) * look.kept, look.fewest),
      )
        ? share(after)
        : undefined
    const section = sectionFix(
      scene,
      trial,
      part,
      pinned.filter((other) => other !== part && !seen.by.has(other)),
      judge,
    )
    const glass = by.length ? glassFix(trial, scene, part, by, judge) : undefined
    const camera = cameraFix(scene, trial, part, judge)
    found.push({
      on: scene.names[part]!,
      shown: share(seen),
      by: by.map((other) => scene.names[other]!),
      ...(section ? { section } : {}),
      ...(glass === undefined ? {} : { glass }),
      ...(camera ? { camera } : {}),
    })
  }
  return found
}
