export const orange = async () => {
  const picture = new OffscreenCanvas(256, 256)
  const pen = picture.getContext("2d")!
  pen.fillStyle = "rgb(240, 140, 40)"
  pen.arc(128, 128, 120, 0, Math.PI * 2)
  pen.fill()
  return picture.convertToBlob()
}

export const scene = async () => {
  const picture = new OffscreenCanvas(256, 144)
  const pen = picture.getContext("2d")!
  pen.fillStyle = "rgb(0, 160, 160)"
  pen.fillRect(0, 0, 256, 144)
  pen.fillStyle = "rgb(200, 50, 40)"
  pen.fillRect(98, 48, 60, 48)
  return picture.convertToBlob()
}

export const toy = async () => {
  const picture = new OffscreenCanvas(256, 144)
  const pen = picture.getContext("2d")!
  pen.fillStyle = "rgb(200, 50, 40)"
  pen.fillRect(98, 48, 60, 48)
  return picture.convertToBlob()
}

export const card = async () => {
  const picture = new OffscreenCanvas(256, 144)
  const pen = picture.getContext("2d")!
  pen.fillStyle = "rgb(40, 60, 160)"
  pen.fillRect(38, 32, 90, 80)
  pen.fillStyle = "rgb(230, 190, 60)"
  pen.fillRect(128, 32, 90, 80)
  return picture.convertToBlob()
}

const paints: Readonly<Record<string, readonly [left: string, right: string]>> = {
  front: ["rgb(200, 50, 40)", "rgb(240, 240, 240)"],
  right: ["rgb(230, 190, 60)", "rgb(60, 30, 20)"],
  back: ["rgb(40, 60, 160)", "rgb(240, 130, 180)"],
  left: ["rgb(20, 110, 90)", "rgb(120, 120, 120)"],
}

export const sideOf = async (id: string) => {
  const [shape, side] = id.split("-") as [string, string]
  const picture = new OffscreenCanvas(200, 200)
  const pen = picture.getContext("2d")!
  const halves = paints[side]
  if (halves === undefined) throw new Error("no such photo")
  for (const [at, paint] of halves.entries()) {
    pen.fillStyle = paint
    pen.fillRect(40 + at * 60, 20, 60, 160)
  }
  if (shape === "ring") pen.clearRect(80, 130, 40, 30)
  return picture.convertToBlob()
}

export const disc = async (colour: string, x: number, y: number, r: number) => {
  const picture = new OffscreenCanvas(256, 144)
  const pen = picture.getContext("2d")!
  pen.fillStyle = "rgb(150, 150, 140)"
  pen.fillRect(0, 0, 256, 144)
  pen.fillStyle = colour
  pen.arc(x, y, r, 0, Math.PI * 2)
  pen.fill()
  return picture.convertToBlob()
}

export const land = async () => {
  const depth = new OffscreenCanvas(64, 64)
  const pen = depth.getContext("2d")!
  for (const [shade, top] of [
    [0, 0],
    [60, 16],
    [150, 48],
  ]) {
    pen.fillStyle = `rgb(${shade}, ${shade}, ${shade})`
    pen.fillRect(0, top!, 64, 64)
  }
  return depth.convertToBlob()
}
