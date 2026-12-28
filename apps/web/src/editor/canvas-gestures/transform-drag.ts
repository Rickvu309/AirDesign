import * as doom from "@airdesign/doom"
import { leastFit } from "@airdesign/taste"
import { guidesAt, lineAt, nearestLine, reachOf, type Guide, type Line, type SnapTargets } from "./snapping"
import {
  anchorOf,
  normalizeDegrees,
  resizeBox,
  resizeSelection,
  rotatedAngle,
  selectionFrame,
  type ResizeGrip,
  type RotateGrip,
  type TransformGrip,
} from "./transform-math"
import { croppedPaint, holdsPicture } from "./crop-drag"
import { memberOf, type Member } from "./selection-frame"
import { isLine, lineRotateWrites, lineScaleWrites, type FrameBox } from "./transform-lines"
import { wholeBox } from "./whole-box"
import { apply, invert, type Bounds, type Placed, type Point, type SlideGeometry } from "@/editing/slide-geometry"

type Tilted = { readonly center: Point; readonly w: number; readonly h: number; readonly rotation: number }

export type TransformInput = {
  readonly view: doom.Doom
  readonly geometry: SlideGeometry
  readonly ids: readonly doom.NodeId[]
  readonly grip: TransformGrip
  readonly origin: Point
  readonly at: Point
  readonly keepRatio: boolean
  readonly breakAspect?: boolean
  readonly fromCenter: boolean
  readonly snapAngle: boolean
  readonly snap: boolean
  readonly scale: number
  readonly size: { readonly w: number; readonly h: number }
  readonly least?: Least | undefined
}

export type Least = ReadonlyMap<
  doom.NodeId,
  {
    readonly node: doom.Node
    readonly least: (
      asked: { readonly w: number; readonly h: number },
      ratio: boolean,
    ) => { readonly minW: number; readonly minH: number }
  }
>

export type Transformed = {
  readonly writes: readonly doom.Write[]
  readonly guides: readonly Guide[]
  readonly label: string | null
  readonly landing?: readonly doom.Write[]
}

const nothing: Transformed = { writes: [], guides: [], label: null }

const isRotateGrip = (grip: TransformGrip): grip is RotateGrip => grip.startsWith("rotate-")

export function transformable(view: doom.Doom, id: doom.NodeId): boolean {
  const node = view.nodes.get(id)
  if (node === undefined || (node.type !== "frame" && node.type !== "shape")) return false
  return !doom.lockedIn(view, id) && doom.propOf(node, "geometry")?.kind !== "line"
}

function visual(frame: Tilted): Bounds {
  const radians = (frame.rotation * Math.PI) / 180
  const cos = Math.abs(Math.cos(radians))
  const sin = Math.abs(Math.sin(radians))
  const across = frame.w * cos + frame.h * sin
  const down = frame.w * sin + frame.h * cos
  return {
    left: frame.center.x - across / 2,
    top: frame.center.y - down / 2,
    right: frame.center.x + across / 2,
    bottom: frame.center.y + down / 2,
  }
}

function boundsAround(frames: readonly Tilted[]): Bounds {
  const each = frames.map(visual)
  return {
    left: Math.min(...each.map((bounds) => bounds.left)),
    top: Math.min(...each.map((bounds) => bounds.top)),
    right: Math.max(...each.map((bounds) => bounds.right)),
    bottom: Math.max(...each.map((bounds) => bounds.bottom)),
  }
}

const startBox = (member: Member) => ({
  x: member.center.x - member.w / 2,
  y: member.center.y - member.h / 2,
  w: member.w,
  h: member.h,
})

type Resized = {
  readonly frames: ReadonlyMap<doom.NodeId, Tilted>
  readonly bounds: Bounds
  readonly frame?: { readonly from: FrameBox; readonly to: FrameBox }
}

const sidesOf = (grip: ResizeGrip) => ({
  w: grip !== "top" && grip !== "bottom",
  h: grip !== "left" && grip !== "right",
})

export type Frame = { left: number; settled: boolean }

type Holding = { least?: Least; frame?: Frame; readonly grip: TransformGrip }

export function heldBy(
  holding: Holding,
  draws: number,
  input: Omit<TransformInput, "least">,
): Transformed & { readonly settling: boolean } {
  const frame = (holding.frame ??= { left: draws, settled: true })
  Object.assign(frame, { left: draws, settled: true })
  holding.least = leastOf(input.view, input.ids, holding.grip, frame, holding.least)
  return { ...transformedBy({ ...input, least: holding.least }), settling: !frame.settled }
}

function leastOf(view: doom.Doom, ids: readonly doom.NodeId[], grip: TransformGrip, frame: Frame, was?: Least): Least {
  if (grip === "move" || isRotateGrip(grip)) return new Map()
  const sides = sidesOf(grip)
  return new Map(
    ids.flatMap((id) => {
      const node = view.nodes.get(id)
      const kept = was?.get(id)
      if (node === undefined || kept?.node === node) return kept === undefined ? [] : [[id, kept] as const]
      const fit = leastFit(view, id, sides)
      if (fit === undefined) return []
      const least = (asked: { readonly w: number; readonly h: number }, ratio: boolean) => {
        const size = fit(asked, frame, ratio)
        if (!size.settled) frame.settled = false
        return { minW: size.w, minH: size.h }
      }
      return [[id, { node, least }] as const]
    }),
  )
}

function held(
  view: doom.Doom,
  id: doom.NodeId,
  least: Least | undefined,
  asked: { readonly w: number; readonly h: number } | undefined,
  ratio: boolean,
): doom.Limits {
  const own = doom.limitsOf(view.nodes.get(id))
  const fit = asked === undefined ? undefined : least?.get(id)?.least(asked, ratio)
  if (fit === undefined) return own
  const most = (a: number | undefined, b: number) => (a === undefined ? b : Math.max(a, b))
  return { ...own, minW: most(own.minW, fit.minW), minH: most(own.minH, fit.minH) }
}

function resized(
  view: doom.Doom,
  members: readonly Member[],
  grip: ResizeGrip,
  dx: number,
  dy: number,
  modifiers: { readonly keepRatio: boolean; readonly fromCenter: boolean },
  least?: Least,
): Resized {
  const free = freelyResized(view, members, grip, dx, dy, modifiers)
  if (least === undefined || least.size === 0) return free
  const sizes = new Map([...free.frames].map(([id, frame]) => [id, { w: Math.round(frame.w), h: Math.round(frame.h) }]))
  return freelyResized(view, members, grip, dx, dy, modifiers, (id) =>
    held(view, id, least, sizes.get(id), modifiers.keepRatio),
  )
}

function freelyResized(
  view: doom.Doom,
  members: readonly Member[],
  grip: ResizeGrip,
  dx: number,
  dy: number,
  modifiers: { readonly keepRatio: boolean; readonly fromCenter: boolean },
  limits: (id: doom.NodeId) => doom.Limits = (id) => doom.limitsOf(view.nodes.get(id)),
): Resized {
  const frames = new Map<doom.NodeId, Tilted>()
  const [only] = members
  if (members.length === 1 && only !== undefined) {
    const box = resizeBox(startBox(only), grip, dx, dy, modifiers, only.rotation, limits(only.id))
    frames.set(only.id, {
      center: { x: box.x + box.w / 2, y: box.y + box.h / 2 },
      w: box.w,
      h: box.h,
      rotation: only.rotation,
    })
    return { frames, bounds: boundsAround([...frames.values()]) }
  }
  const starts = new Map(
    members.map((member) => [
      member.id,
      { box: startBox(member), rotation: member.rotation, limits: limits(member.id) },
    ]),
  )
  const from = selectionFrame(starts)
  const done = resizeSelection(starts, grip, dx, dy, modifiers)
  for (const [id, box] of done.boxes) {
    const member = members.find((each) => each.id === id)!
    frames.set(id, {
      center: { x: box.x + box.w / 2, y: box.y + box.h / 2 },
      w: box.w,
      h: box.h,
      rotation: member.rotation,
    })
  }
  return {
    frames,
    bounds: boundsAround([...frames.values()]),
    ...(from === null ? {} : { frame: { from, to: done.frame } }),
  }
}

const heldTargets = new WeakMap<SlideGeometry, { readonly key: string; readonly targets: SnapTargets }>()

function targetsFor(input: TransformInput, members: readonly Member[]): SnapTargets {
  const key = `${String(input.size.w)}x${String(input.size.h)} ${members.map((member) => member.id).join(" ")}`
  const held = heldTargets.get(input.geometry)
  if (held?.key === key) return held.targets
  const targets = freshTargets(input, members)
  heldTargets.set(input.geometry, { key, targets })
  return targets
}

function freshTargets(input: TransformInput, members: readonly Member[]): SnapTargets {
  const first = input.geometry.byId.get(members[0]!.id)
  const holder = first?.parent == null ? undefined : input.geometry.byId.get(first.parent)
  const siblings = holder === undefined ? input.geometry.roots : holder.children
  const moving = new Set(members.map((member) => member.id))
  return {
    layers: siblings.filter((each) => !moving.has(each.id)).map((each) => each.bounds),
    slide: holder === undefined ? { left: 0, top: 0, right: input.size.w, bottom: input.size.h } : holder.bounds,
  }
}

function gripSigns(grip: ResizeGrip): { readonly sx: number; readonly sy: number } {
  return {
    sx: grip.includes("left") ? -1 : grip.includes("right") ? 1 : 0,
    sy: grip.includes("top") ? -1 : grip.includes("bottom") ? 1 : 0,
  }
}

function keepsRatio(input: TransformInput, members: readonly Member[]): boolean {
  const [only] = members
  if (members.length !== 1 || only === undefined) return input.keepRatio
  const whole = doom.deckProduct(input.view) === "motion" && holdsPicture(input.view, only.id)
  return whole || croppedPaint(input.view, only.id)?.crop !== undefined ? input.breakAspect !== true : input.keepRatio
}

function snappedKeepRatio(
  input: TransformInput,
  members: readonly Member[],
  grip: ResizeGrip,
  base: Resized,
  modifiers: { readonly keepRatio: boolean; readonly fromCenter: boolean },
) {
  const { sx, sy } = gripSigns(grip)
  const targets = targetsFor(input, members)
  const reach = reachOf(input.size.w * input.scale, input.size.w)
  const watch = (sign: number): readonly Line[] =>
    sign === 0 || input.fromCenter ? ["start", "end"] : sign < 0 ? ["start"] : ["end"]
  const watchX = watch(sx)
  const watchY = watch(sy)
  const foundX = nearestLine(base.bounds, targets, "x", watchX, reach)
  const foundY = nearestLine(base.bounds, targets, "y", watchY, reach)
  const candidates = [
    ...(foundX === null ? [] : [{ axis: "x" as const, ...foundX }]),
    ...(foundY === null ? [] : [{ axis: "y" as const, ...foundY }]),
  ].sort((one, two) => Math.abs(one.offset) - Math.abs(two.offset))
  const chosen = candidates[0]
  if (chosen === undefined) return { ...base, guides: [] as readonly Guide[] }
  const start = boundsAround(members)
  const startW = start.right - start.left
  const startH = start.bottom - start.top
  const baseW = base.bounds.right - base.bounds.left
  const baseH = base.bounds.bottom - base.bounds.top
  const startSpan = chosen.axis === "x" ? startW : startH
  const baseSpan = chosen.axis === "x" ? baseW : baseH
  const anchor = chosen.axis === "x" ? (input.fromCenter ? 0 : -sx) : input.fromCenter ? 0 : -sy
  const dir = chosen.line === "end" ? 1 : -1
  const gain = anchor === 0 ? 2 : 1
  const targetSpan = baseSpan + dir * gain * chosen.offset
  if (startSpan <= 0 || targetSpan <= 0) return { ...base, guides: [] as readonly Guide[] }
  const targetScale = targetSpan / startSpan
  const factor = input.fromCenter ? 2 : 1
  const driveX = chosen.axis === "x" ? sx !== 0 : sy === 0
  const next: Point = driveX
    ? { x: (sx * startW * (targetScale - 1)) / factor, y: 0 }
    : { x: 0, y: (sy * startH * (targetScale - 1)) / factor }
  const final = resized(input.view, members, grip, next.x, next.y, modifiers, input.least)
  return { ...final, guides: guidesAt(final.bounds, targets, { x: watchX, y: watchY, spacing: false }) }
}

function snappedResize(input: TransformInput, members: readonly Member[], grip: ResizeGrip, by: Point) {
  const modifiers = { keepRatio: keepsRatio(input, members), fromCenter: input.fromCenter }
  const base = resized(input.view, members, grip, by.x, by.y, modifiers, input.least)
  const upright = members.every((member) => normalizeDegrees(member.rotation) === 0)
  if (!input.snap || !upright) return { ...base, guides: [] as readonly Guide[] }
  if (modifiers.keepRatio) return snappedKeepRatio(input, members, grip, base, modifiers)
  const { sx, sy } = gripSigns(grip)
  const targets = targetsFor(input, members)
  const reach = reachOf(input.size.w * input.scale, input.size.w)
  const watching = (sign: number): readonly Line[] =>
    sign === 0 ? [] : input.fromCenter ? ["start", "end"] : sign < 0 ? ["start"] : ["end"]
  let next = by
  const held: { x: Line[]; y: Line[] } = { x: [], y: [] }
  for (const axis of ["x", "y"] as const) {
    const lines = watching(axis === "x" ? sx : sy)
    const found = nearestLine(base.bounds, targets, axis, lines, reach)
    if (found === null) continue
    const probe = resized(
      input.view,
      members,
      grip,
      by.x + (axis === "x" ? 1 : 0),
      by.y + (axis === "y" ? 1 : 0),
      modifiers,
      input.least,
    )
    const slope = lineAt(probe.bounds, axis, found.line) - lineAt(base.bounds, axis, found.line)
    if (slope === 0) continue
    next = { ...next, [axis]: next[axis] + found.offset / slope }
    held[axis].push(found.line)
  }
  const final = resized(input.view, members, grip, next.x, next.y, modifiers, input.least)
  return { ...final, guides: guidesAt(final.bounds, targets, { x: held.x, y: held.y, spacing: false }) }
}

function textResize(
  text: doom.Text,
  grip: TransformGrip,
  widthChanged: boolean,
  heightChanged: boolean,
): doom.Text["resize"] {
  if (text.resize === "fixed" || text.resize === "truncate") return text.resize
  const sideways = grip === "left" || grip === "right"
  if (sideways && widthChanged && !heightChanged) return "height"
  return heightChanged || widthChanged ? "fixed" : text.resize
}

function placedWrites(
  input: TransformInput,
  member: Member,
  next: Tilted,
  scaling: doom.Scaling,
): readonly doom.Write[] {
  const { view, geometry, grip } = input
  const placed = geometry.byId.get(member.id) as Placed
  const node = view.nodes.get(member.id)!
  const parent = placed.parent === null ? undefined : geometry.byId.get(placed.parent)
  const center = parent === undefined ? next.center : apply(invert(parent.content), next.center)
  const rotation = doom.wrapRotation(next.rotation - (parent?.rotation ?? 0))
  if (doom.isGroup(node)) {
    const laid = (id: doom.NodeId) => (geometry.byId.get(id)?.whole ?? geometry.byId.get(id))?.node.box
    return doom.groupWrites(view, laid, node, { center, w: next.w, h: next.h, rotation }, scaling)
  }
  const widthChanged = Math.max(1, Math.round(next.w)) !== Math.round(member.w)
  const heightChanged = Math.max(1, Math.round(next.h)) !== Math.round(member.h)
  const changed = { w: widthChanged, h: heightChanged }
  const put = { center, w: next.w, h: next.h, rotation }
  const whole = wholeBox(placed, parent?.content ?? doom.identityMatrix, put, changed)
  const w = Math.max(1, Math.round(whole.w))
  const h = Math.max(1, Math.round(whole.h))
  const stored = doom.propOf(node, "box") ?? placed.node.box
  const at = { x: Math.round(whole.center.x - w / 2), y: Math.round(whole.center.y - h / 2) }
  const box = { ...stored, ...at, w, h, rotation }
  const writes: doom.Write[] = [{ node: member.id, prop: "box", value: box }]
  const sizing = doom.propOf(node, "sizing") ?? { w: "fixed" as const, h: "fixed" as const }
  const fixed = {
    ...sizing,
    w: widthChanged ? "fixed" : sizing.w,
    h: heightChanged ? "fixed" : sizing.h,
  } as const
  if (fixed.w !== sizing.w || fixed.h !== sizing.h) writes.push({ node: member.id, prop: "sizing", value: fixed })
  const text = node.type === "shape" ? doom.propOf(node, "text") : undefined
  if (text !== undefined) {
    const resize = textResize(text, grip, widthChanged, heightChanged)
    if (resize !== text.resize) writes.push({ node: member.id, prop: "text", value: { ...text, resize } })
  }
  return writes
}

function rotated(
  members: readonly Member[],
  input: TransformInput,
): {
  readonly frames: ReadonlyMap<doom.NodeId, Tilted>
  readonly shown: number
  readonly middle: Point
  readonly turn: number
} {
  const frames = new Map<doom.NodeId, Tilted>()
  const [only] = members
  if (members.length === 1 && only !== undefined) {
    const rotation = rotatedAngle(only.center, input.origin, input.at, only.rotation, input.snapAngle)
    frames.set(only.id, { center: only.center, w: only.w, h: only.h, rotation })
    return { frames, shown: rotation, middle: only.center, turn: rotation - only.rotation }
  }
  const around = boundsAround(
    members.map((member) => ({ center: member.center, w: member.w, h: member.h, rotation: member.rotation })),
  )
  const middle = { x: (around.left + around.right) / 2, y: (around.top + around.bottom) / 2 }
  const turn = rotatedAngle(middle, input.origin, input.at, 0, input.snapAngle)
  const radians = (turn * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  for (const member of members) {
    const rel = { x: member.center.x - middle.x, y: member.center.y - middle.y }
    frames.set(member.id, {
      center: { x: middle.x + rel.x * cos - rel.y * sin, y: middle.y + rel.x * sin + rel.y * cos },
      w: member.w,
      h: member.h,
      rotation: member.rotation + turn,
    })
  }
  return { frames, shown: turn, middle, turn }
}

export function transformedBy(input: TransformInput): Transformed {
  const multi = input.ids.length > 1
  const members = input.ids
    .filter(
      (id) =>
        (transformable(input.view, id) || (multi && isLine(input.view, id) && !doom.lockedIn(input.view, id))) &&
        (!isRotateGrip(input.grip) || !doom.flows(input.view, id)),
    )
    .flatMap((id) => {
      const placed = input.geometry.byId.get(id)
      return placed === undefined ? [] : [memberOf(placed)]
    })
  if (members.length === 0) return nothing
  if (isRotateGrip(input.grip)) {
    const { frames, shown, middle, turn } = rotated(members, input)
    const still = { keepRatio: false, anchor: { x: 0, y: 0 } }
    const writes = members.flatMap((member) =>
      isLine(input.view, member.id)
        ? lineRotateWrites(input.view, input.geometry, member, middle, turn)
        : placedWrites(input, member, frames.get(member.id)!, still),
    )
    return { writes, guides: [], label: `${String(doom.wrapRotation(shown))}°` }
  }
  const grip = input.grip as ResizeGrip
  const by = { x: input.at.x - input.origin.x, y: input.at.y - input.origin.y }
  const anchor = anchorOf(grip, input.fromCenter)
  const scaling = (member: Member): doom.Scaling => ({
    keepRatio: keepsRatio(input, members),
    anchor: members.length === 1 ? anchor : doom.turned(anchor, -member.rotation),
  })
  const placed = (moved: Resized) =>
    members.flatMap((member) =>
      isLine(input.view, member.id)
        ? lineScaleWrites(input.view, input.geometry, member, moved.frame)
        : placedWrites(input, member, moved.frames.get(member.id)!, scaling(member)),
    )
  const moved = snappedResize(input, members, grip, by)
  const writes = placed(moved)
  const w = Math.round(moved.bounds.right - moved.bounds.left)
  const h = Math.round(moved.bounds.bottom - moved.bounds.top)
  const shown = { writes, guides: moved.guides, label: `${String(w)} × ${String(h)}` }
  if (input.least === undefined || input.least.size === 0 || moves(input.view, writes)) return shown
  const free = placed(snappedResize({ ...input, least: undefined }, members, grip, by))
  return moves(input.view, free) ? { ...shown, landing: free } : shown
}

function moves(view: doom.Doom, writes: readonly doom.Write[]): boolean {
  return writes.some((write) => {
    if (write.prop !== "box") return false
    const [was, now] = [doom.propOf(view.nodes.get(write.node), "box"), write.value as doom.Props["box"]]
    return was === undefined || was.x !== now.x || was.y !== now.y || was.w !== now.w || was.h !== now.h
  })
}
