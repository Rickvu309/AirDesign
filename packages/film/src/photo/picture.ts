import { cells } from "./distance.js"

const pictureSize = 1400
const face = { from: 90, across: 1220, radius: 610 }

export function sheetOf(size: number): readonly [OffscreenCanvas, OffscreenCanvasRenderingContext2D] {
  const canvas = new OffscreenCanvas(size, size)
  return [canvas, canvas.getContext("2d", { willReadFrequently: true })!]
}

export function pictureOf(image: ImageBitmap, round: boolean): OffscreenCanvas {
  const [canvas, pen] = sheetOf(pictureSize)
  if (round) {
    pen.beginPath()
    pen.arc(pictureSize / 2, pictureSize / 2, face.radius, 0, Math.PI * 2)
    pen.clip()
    pen.drawImage(image, face.from, face.from, face.across, face.across)
  } else pen.drawImage(image, 0, 0, pictureSize, pictureSize)
  return canvas
}

export function pixelsOf(image: CanvasImageSource, size = cells): ImageData {
  const [, pen] = sheetOf(size)
  pen.drawImage(image, 0, 0, size, size)
  return pen.getImageData(0, 0, size, size)
}

export function bledOver(picture: OffscreenCanvas): OffscreenCanvas {
  const [canvas, pen] = sheetOf(pictureSize)
  pen.drawImage(picture, 0, 0)
  pen.globalCompositeOperation = "destination-over"
  for (const reach of [2, 5, 11, 22, 44]) {
    const [copy, copyPen] = sheetOf(pictureSize)
    copyPen.drawImage(canvas, 0, 0)
    for (let way = 0; way < 8; way++) {
      const angle = (way * Math.PI) / 4
      pen.drawImage(copy, Math.round(Math.cos(angle) * reach), Math.round(Math.sin(angle) * reach))
    }
  }
  return canvas
}

const bend = 1.1
const steepest = 0.35

export function reliefOf(picture: OffscreenCanvas): ImageData {
  const relief = pixelsOf(picture)
  const { data, width } = relief
  const light = new Float32Array(width * width)
  for (let at = 0; at < light.length; at++)
    light[at] = (data[at * 4]! * 0.3 + data[at * 4 + 1]! * 0.6 + data[at * 4 + 2]! * 0.1) / 255
  const within = (at: number) => Math.min(width - 1, Math.max(0, at))
  const lit = (x: number, y: number) => light[within(y) * width + within(x)]!
  const slope = (from: number, to: number) => Math.max(-steepest, Math.min(steepest, (from - to) * bend))
  for (let y = 0; y < width; y++)
    for (let x = 0; x < width; x++) {
      const across = slope(lit(x - 1, y), lit(x + 1, y))
      const up = slope(lit(x, y + 1), lit(x, y - 1))
      const at = (y * width + x) * 4
      data[at] = 128 + across * 127
      data[at + 1] = 128 + up * 127
      data[at + 2] = 255 * Math.sqrt(1 - Math.min(0.5, across * across + up * up))
      data[at + 3] = 255
    }
  return relief
}

const print = { size: 1024, border: 46, photo: 0.84 }

export function printOf(picture: OffscreenCanvas, paper: string, white: string, gone: boolean): OffscreenCanvas {
  const [canvas, pen] = sheetOf(print.size)
  const inner = print.size - 2 * print.border
  const across = print.size * print.photo
  const from = (print.size - across) / 2
  pen.fillStyle = white
  pen.fillRect(0, 0, print.size, print.size)
  pen.fillStyle = paper
  pen.fillRect(print.border, print.border, inner, inner)
  if (gone) {
    const [hole, holePen] = sheetOf(print.size)
    holePen.drawImage(picture, from, from, across, across)
    holePen.globalCompositeOperation = "source-in"
    holePen.fillStyle = white
    holePen.fillRect(0, 0, print.size, print.size)
    pen.drawImage(hole, 0, 0)
  } else {
    pen.shadowColor = "rgb(0 0 0 / 35%)"
    pen.shadowBlur = 26
    pen.shadowOffsetY = 16
    pen.drawImage(picture, from, from, across, across)
  }
  return canvas
}
