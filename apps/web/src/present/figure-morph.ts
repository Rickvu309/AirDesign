import * as doom from "@airdesign/doom"
import { type Sketch, propsAt, sketchAt } from "@airdesign/taste"
import { unloadedBlocks } from "@airdesign/taste/browser"
import { paintSketch } from "@/editing/figure-turn"
import { layerFrames, type LayerBox } from "@/present/slide-transition"

type Size = { readonly w: number; readonly h: number }

export type FigureTween = {
  readonly frames: readonly [doom.NodeId, doom.NodeId]
  readonly sketch: (t: number, size: Size) => Sketch | undefined
}

const model = ["studio", "parts", "groups"] as const

const isStudio = (props: Readonly<Record<string, unknown>>) => {
  const { studio } = props
  return typeof studio === "object" && studio !== null && Object.keys(studio).length > 0
}

const named = (view: doom.Doom, block: doom.NodeId, name: string) =>
  doom.descendantsOf(view, block).find((node) => doom.propOf(node, "name") === name)?.id

export function figureTween(
  view: doom.Doom,
  left: doom.NodeId,
  right: doom.NodeId,
): { readonly pair: readonly [doom.NodeId, doom.NodeId]; readonly tween: FigureTween } | undefined {
  const from = doom.propOf(view.nodes.get(left), "origin")
  const to = doom.propOf(view.nodes.get(right), "origin")
  if (from === undefined || to === undefined || unloadedBlocks([from.block, to.block]).length > 0) return undefined
  const [start, end] = [propsAt(from), propsAt(to)]
  if (!isStudio(start) || model.some((field) => JSON.stringify(start[field]) !== JSON.stringify(end[field])))
    return undefined
  const [before, after] = [named(view, left, "Figure"), named(view, right, "Figure")]
  const [leaving, arriving] = [named(view, left, "Model"), named(view, right, "Model")]
  if (before === undefined || after === undefined || leaving === undefined || arriving === undefined) return undefined
  const deck = doom.deckOf(view)
  return {
    pair: [leaving, arriving],
    tween: {
      frames: [before, after],
      sketch: (t, size) => sketchAt(to, deck, { ...size, rough: true, between: { from, t } }),
    },
  }
}

export function playTween(
  above: HTMLElement,
  tween: FigureTween,
  start: LayerBox,
  end: LayerBox,
  timing: { readonly duration: number; readonly easing: string },
): { readonly animation: Animation; readonly stop: () => void } | undefined {
  const context = document.createElement("canvas").getContext("2d")
  if (context === null || end.width === 0 || typeof context.canvas.animate !== "function") return undefined
  const { canvas } = context
  const size = { w: end.width, h: end.height }
  Object.assign(canvas.style, {
    position: "absolute",
    left: `${String(end.x)}px`,
    top: `${String(end.y)}px`,
    width: `${String(size.w)}px`,
    height: `${String(size.h)}px`,
    pointerEvents: "none",
  })
  canvas.setAttribute("data-present-figure", tween.frames[1])
  above.append(canvas)
  const scale = (canvas.getBoundingClientRect().width / size.w) * window.devicePixelRatio
  canvas.width = Math.max(1, Math.round(size.w * scale))
  canvas.height = Math.max(1, Math.round(size.h * scale))
  let drawn = -1
  const draw = (t: number) => {
    if (t === drawn) return
    drawn = t
    try {
      const sketch = tween.sketch(t, size)
      if (sketch !== undefined) paintSketch(context, sketch, size, true)
    } catch {
      drawn = Number.NaN
    }
  }
  draw(0)
  if (Number.isNaN(drawn)) {
    canvas.remove()
    return undefined
  }
  const animation = canvas.animate([...layerFrames(start, end)], { ...timing, fill: "both" })
  let frame = 0
  const tick = () => {
    draw(animation.effect?.getComputedTiming().progress ?? 1)
    frame = animation.playState === "running" && !Number.isNaN(drawn) ? requestAnimationFrame(tick) : 0
  }
  frame = requestAnimationFrame(tick)
  return { animation, stop: () => cancelAnimationFrame(frame) }
}
