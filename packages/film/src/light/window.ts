import { CanvasTexture, LinearFilter } from "three"

const side = 768
const tilt = -0.42
const pane = { half: 0.36, bar: 0.03, across: 0.3 }
const soft = 3

export type Window = { readonly open: number; readonly at: number }

export function windowLight() {
  const canvas = new OffscreenCanvas(side, side)
  const pen = canvas.getContext("2d")!
  const texture = new CanvasTexture(canvas)
  texture.minFilter = LinearFilter
  texture.generateMipmaps = false
  let shown = ""
  return {
    texture,
    paint({ open, at }: Window) {
      const key = open === 0 ? "whole" : `${open.toFixed(2)} ${at.toFixed(4)}`
      if (key === shown) return
      shown = key
      pen.resetTransform()
      pen.filter = "none"
      pen.fillStyle = "white"
      pen.fillRect(0, 0, side, side)
      texture.needsUpdate = true
      if (open === 0) return
      const dark = Math.round(255 * (1 - open))
      pen.filter = `blur(${soft}px)`
      pen.fillStyle = `rgb(${dark}, ${dark}, ${dark})`
      pen.translate(side / 2, side / 2)
      pen.rotate(tilt)
      pen.translate((at - 0.5) * side * 0.5, 0)
      const [half, bar] = [side * pane.half, side * pane.bar]
      pen.fillRect(-side * 2, -side * 2, side * 2 - half, side * 4)
      pen.fillRect(half, -side * 2, side * 2, side * 4)
      pen.fillRect(-half * pane.across - bar / 2, -side * 2, bar, side * 4)
      pen.fillRect(-side, -side * pane.across - bar / 2, side * 2, bar)
    },
  }
}
