import * as doom from "@airdesign/doom"
import { type Sketch, propsAt, sketchAt } from "@airdesign/taste"
import { loadBlocks, unloadedBlocks } from "@airdesign/taste/browser"
import { arrowOf } from "@/lib/gestures"
import { drawingOf, liveLanes, warmDraws } from "./figure-draws"

export type FigurePose = {
  readonly azimuth: number
  readonly elevation: number
  readonly apart: number
  readonly parts?: Json
  readonly standing?: boolean
}

type Saved = doom.Props["origin"]["props"]
type Json = Saved[string]

export type LiveFigure = {
  readonly start: FigurePose
  draw(pose: FigurePose, rough?: boolean): void
  end(): void
}

const figureBlock = "figure"
export const turnStops = { low: 0, high: 90, level: 30, step: 15, tilt: 10, perPixel: 0.5 } as const

export function figureAbove(view: doom.Doom, id: doom.NodeId | undefined): doom.NodeId | undefined {
  for (let at = id; at !== undefined; at = doom.propOf(view.nodes.get(at), "parent")?.id)
    if (doom.propOf(view.nodes.get(at), "origin")?.block === figureBlock) return at
  return undefined
}

export function poseOf(view: doom.Doom, block: doom.NodeId): FigurePose | undefined {
  const origin = doom.propOf(view.nodes.get(block), "origin")
  if (origin === undefined || unloadedBlocks([origin.block]).length > 0) return undefined
  const { camera, pose } = propsAt(origin) as {
    camera: { azimuth: number; elevation?: number; eye?: unknown }
    pose: { apart: number; parts?: Json }
  }
  const standing = camera.eye !== undefined
  return { azimuth: camera.azimuth, elevation: camera.elevation ?? 0, ...(standing ? { standing } : {}), ...pose }
}

export const isStudio = (origin: doom.Props["origin"]): boolean =>
  unloadedBlocks([origin.block]).length === 0 && Object.keys(Object(propsAt(origin).studio)).length > 0

export const loadFigures = (): Promise<boolean> =>
  loadBlocks([figureBlock]).then(
    () => true,
    () => false,
  )

export const poseProps = (
  { azimuth, elevation, apart, parts }: FigurePose,
  props: Readonly<Record<string, unknown>> = {},
) => ({
  camera: { ...(typeof props.camera === "object" ? props.camera : {}), azimuth, elevation },
  pose: parts === undefined ? { apart } : { apart, parts },
})

export const wrapped = (degrees: number) => {
  const turned = (((degrees % 360) + 540) % 360) - 180
  return Math.round((turned === -180 ? 180 : turned) * 10) / 10
}

const tilted = (degrees: number, standing = false) => {
  const [low, high] = standing ? [-turnStops.level, turnStops.level] : [turnStops.low, turnStops.high]
  return Math.round(Math.min(high, Math.max(low, degrees)) * 10) / 10
}

export function dragged(start: FigurePose, dx: number, dy: number): FigurePose {
  return {
    ...start,
    azimuth: wrapped(start.azimuth - dx * turnStops.perPixel),
    elevation: tilted(start.elevation + dy * turnStops.perPixel, start.standing),
  }
}

export function stepped(pose: FigurePose, key: string): FigurePose {
  const { x, y } = arrowOf(key) ?? { x: 0, y: 0 }
  const [turn, tilt] = [-x, y]
  return {
    ...pose,
    azimuth: wrapped(pose.azimuth + turn * turnStops.step),
    elevation: tilted(pose.elevation + tilt * turnStops.tilt, pose.standing),
  }
}

export const afterPaint = (done: () => void) => requestAnimationFrame(() => requestAnimationFrame(done))

function paintSketch(context: CanvasRenderingContext2D, sketch: Sketch, size: { w: number; h: number }, rough = false) {
  const { width, height } = context.canvas
  context.setTransform(width / size.w, 0, 0, height / size.h, 0, 0)
  context.clearRect(0, 0, size.w, size.h)
  if (sketch.bitmap) {
    const { width, height, pixels, x, y, w, h } = sketch.bitmap
    const layer = context.canvas.ownerDocument.createElement("canvas")
    layer.width = width
    layer.height = height
    const write = layer.getContext("2d")
    if (write) {
      const image = write.createImageData(width, height)
      image.data.set(pixels)
      write.putImageData(image, 0, 0)
      context.drawImage(layer, x, y, w, h)
    }
  }
  context.lineCap = "round"
  context.lineJoin = "round"
  for (const { fill, stroke, paths } of sketch.pieces) {
    const rings = paths.map(({ start, closed, commands }) => {
      const ring = new Path2D()
      ring.moveTo(start[0], start[1])
      for (const { to, via } of commands)
        if (via === undefined) ring.lineTo(to[0], to[1])
        else ring.bezierCurveTo(via[0][0], via[0][1], via[1][0], via[1][1], to[0], to[1])
      if (closed) ring.closePath()
      return ring
    })
    const whole = new Path2D()
    for (const ring of rings) whole.addPath(ring)
    if (fill !== undefined) {
      context.globalAlpha = fill.opacity ?? 1
      context.fillStyle = fill.color
      context.fill(whole)
    }
    if (stroke !== undefined) {
      context.globalAlpha = stroke.opacity ?? 1
      context.strokeStyle = stroke.color
      context.lineWidth = stroke.weight
      if (rough) context.stroke(whole)
      else for (const ring of rings) context.stroke(ring)
    }
  }
  context.globalAlpha = 1
}

const turning = new WeakMap<HTMLElement, number>()

const layerIn = (root: ParentNode, id: doom.NodeId) =>
  root.querySelector<HTMLElement>(`[data-node="${CSS.escape(id)}"]`)

function named(view: doom.Doom, block: doom.NodeId, name: string) {
  return doom.descendantsOf(view, block).find((node) => doom.propOf(node, "name") === name)?.id
}

export function liveFigure(root: ParentNode, view: doom.Doom, block: doom.NodeId): LiveFigure | undefined {
  const origin = doom.propOf(view.nodes.get(block), "origin")
  const figure = named(view, block, "Figure")
  const start = poseOf(view, block)
  if (origin === undefined || figure === undefined || start === undefined) return undefined
  const frame = layerIn(root, figure)
  const context = document.createElement("canvas").getContext("2d")
  if (frame === null || context === null) return undefined
  const exact = (side: "left" | "top" | "width" | "height") => Number.parseFloat(frame.style[side]) || 0
  const size = { w: exact("width"), h: exact("height") }
  if (size.w === 0) return undefined
  const deck = doom.deckOf(view)
  const studio = isStudio(origin)
  if (studio) warmDraws()
  const posed = (pose: FigurePose) => ({ ...origin, props: { ...origin.props, ...poseProps(pose, origin.props) } })
  const { canvas } = context
  canvas.setAttribute("data-figure-live", block)
  Object.assign(canvas.style, {
    position: "absolute",
    left: `${String(exact("left"))}px`,
    top: `${String(exact("top"))}px`,
    width: `${String(size.w)}px`,
    height: `${String(size.h)}px`,
    pointerEvents: "none",
  })
  frame.after(canvas)
  let open = true
  let shown = false
  let flying = 0
  let sent = 0
  let painted = 0
  let wanted: { readonly pose: FigurePose; readonly rough: boolean } | null = null
  const show = (sketch: Sketch, rough: boolean) => {
    const scale = (frame.getBoundingClientRect().width / size.w) * window.devicePixelRatio
    const [w, h] = [Math.round(size.w * scale), Math.round(size.h * scale)]
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h]
    paintSketch(context, sketch, size, rough)
    if (shown) return
    shown = true
    frame.style.visibility = "hidden"
    turning.set(frame, (turning.get(frame) ?? 0) + 1)
  }
  const ask = () => {
    if (!open || flying >= (studio ? liveLanes : 1) || wanted === null) return
    const { pose, rough } = wanted
    wanted = null
    flying += 1
    const at = posed(pose)
    const order = (sent += 1)
    void (studio ? drawingOf(at, rough ? "drag" : "view") : Promise.resolve(undefined)).then((drawn) => {
      flying -= 1
      if (open && order > painted) {
        painted = order
        const sketch = sketchAt(at, deck, { ...size, rough, ...(drawn === undefined ? {} : { drawn }) })
        if (sketch !== undefined) show(sketch, rough)
      }
      ask()
    })
  }
  return {
    start,
    draw: (pose, rough = false) => {
      wanted = { pose, rough }
      ask()
    },
    end: () => {
      open = false
      canvas.remove()
      if (!shown) return
      const left = (turning.get(frame) ?? 1) - 1
      turning.set(frame, left)
      if (left === 0) frame.style.visibility = ""
    },
  }
}
