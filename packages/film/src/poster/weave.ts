import { type CanvasTexture, RepeatWrapping } from "three"
import { textureOf } from "../photo/skins.js"
import { circle } from "../pose/numbers.js"

const side = 256
const ribs = 9

export function weaveOf(): CanvasTexture<OffscreenCanvas> {
  const canvas = new OffscreenCanvas(side, side)
  const pen = canvas.getContext("2d")!
  const picture = pen.createImageData(side, side)
  for (let at = 0; at < side * side; at++) {
    const half = ((at % side) / side) * 2
    const v = Math.floor(at / side) / side
    const across = Math.abs((half % 1) - 0.5) * 2
    const rib = 0.5 + 0.5 * Math.cos(half * ribs * circle)
    const stitch = 0.5 + 0.5 * Math.cos((v * ribs + across * 1.6) * circle)
    picture.data.fill(60 + 120 * Math.sqrt(rib * stitch) + 60 * rib, at * 4, at * 4 + 3)
    picture.data[at * 4 + 3] = 255
  }
  pen.putImageData(picture, 0, 0)
  const texture = textureOf(canvas, false)
  texture.wrapS = texture.wrapT = RepeatWrapping
  return texture
}
