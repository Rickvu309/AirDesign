import { bytesIn, gridFor } from "./glance.js"
import { frameOf, type Picture } from "./yuv.js"

const dark = 3
const lit = 12

export const brightestIn = (glance: Uint8Array): number =>
  glance.reduce((most, value, at) => (at % 2 === 1 ? most : Math.max(most, value)), 0)
export const isBlack = (glance: Uint8Array): boolean => brightestIn(glance) < dark

function penOf(width: number, height: number) {
  const pen = new OffscreenCanvas(width, height).getContext("2d", { alpha: false, willReadFrequently: true })
  if (pen === null) throw new Error("no canvas")
  return pen
}

const linear = Float32Array.from({ length: 256 }, (_, value) => {
  const share = value / 255
  return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
})
const packed = (share: number) => Math.round(Math.sqrt(Math.min(1, Math.max(0, share))) * 255)
type Pixels = Uint8ClampedArray

function glanceIn(pixels: Pixels, width: number, height: number): Uint8Array<ArrayBuffer> {
  const { wide, high } = gridFor(width, height)
  const glance = new Uint8Array(bytesIn({ wide, high }))
  const edge = (cell: number, side: number, cells: number) => Math.floor((cell * side) / cells)
  for (let cell = 0; cell < wide * high; cell++) {
    const [across, down] = [cell % wide, Math.floor(cell / wide)]
    const [left, top] = [edge(across, width, wide), edge(down, height, high)]
    const [right, bottom] = [
      Math.max(left + 1, edge(across + 1, width, wide)),
      Math.max(top + 1, edge(down + 1, height, high)),
    ]
    let [red, green, blue] = [0, 0, 0]
    for (let y = top; y < bottom; y++)
      for (let at = (y * width + left) * 4, end = (y * width + right) * 4; at < end; at += 4) {
        red += linear[pixels[at]!]!
        green += linear[pixels[at + 1]!]!
        blue += linear[pixels[at + 2]!]!
      }
    const count = (right - left) * (bottom - top)
    const every = (red + green + blue) / count
    glance[cell * 2] = packed((0.2126 * red + 0.7152 * green + 0.0722 * blue) / count)
    glance[cell * 2 + 1] = every > 0.01 && red / count >= 0.8 * every ? packed((2 * red) / count - every) : 0
  }
  return glance
}

function coloursIn(pixels: Pixels, width: number, height: number): Uint8Array<ArrayBuffer> {
  const whole = width * height
  const data = new Uint8Array((whole * 3) / 2)
  const lumas = new Float32Array(whole)
  for (let at = 0, from = 0; at < whole; at++, from += 4) {
    lumas[at] = 0.2126 * pixels[from]! + 0.7152 * pixels[from + 1]! + 0.0722 * pixels[from + 2]!
    data[at] = Math.round(16 + (219 / 255) * lumas[at]!)
  }
  const half = width / 2
  for (let y = 0; y < height / 2; y++)
    for (let x = 0; x < half; x++) {
      let [red, blue, luma] = [0, 0, 0]
      for (const row of [y * 2, y * 2 + 1])
        for (let side = -1; side < 2; side++) {
          const at = row * width + Math.min(width - 1, Math.max(0, x * 2 + side))
          const share = side === 0 ? 0.25 : 0.125
          red += pixels[at * 4]! * share
          blue += pixels[at * 4 + 2]! * share
          luma += lumas[at]! * share
        }
      const into = whole + y * half + x
      data[into] = Math.round(128 + ((224 / 255) * (blue - luma)) / 1.8556)
      data[into + whole / 4] = Math.round(128 + ((224 / 255) * (red - luma)) / 1.5748)
    }
  return data
}

const small = { width: 64, height: 36 }

export function quickLook() {
  const { width, height } = small
  const pen = penOf(width, height)
  return function showsLight(source: CanvasImageSource): boolean {
    pen.drawImage(source, 0, 0, width, height)
    return pen.getImageData(0, 0, width, height).data.some((value, at) => at % 4 < 3 && value > lit)
  }
}

export function glancer(width: number, height: number) {
  const pen = penOf(width, height)
  return function glance(source: CanvasImageSource): Uint8Array<ArrayBuffer> {
    pen.drawImage(source, 0, 0, width, height)
    return glanceIn(pen.getImageData(0, 0, width, height).data, width, height)
  }
}

export function byHand(width: number, height: number) {
  const pen = penOf(width, height)
  return function picture(source: CanvasImageSource): Picture {
    pen.drawImage(source, 0, 0, width, height)
    const { data } = pen.getImageData(0, 0, width, height)
    return { frame: frameOf(coloursIn(data, width, height), width, height), glance: glanceIn(data, width, height) }
  }
}
