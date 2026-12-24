import sharp from "sharp"

import type { Pixels } from "./photo-pixels.js"

const softEdge = 2

export function innerSize(width: number, height: number, degrees: number) {
  const angle = (Math.abs(degrees) * Math.PI) / 180
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
  const scale = Math.min(width / (width * cos + height * sin), height / (width * sin + height * cos))
  const w = Math.max(1, Math.floor(width * scale - softEdge))
  return { width: w, height: Math.max(1, Math.min(Math.floor(height * scale), Math.round((w * height) / width))) }
}

function weighted(data: Uint8Array, by: (value: number, alpha: number) => number): Uint8Array {
  const out = new Uint8Array(data.length)
  for (let at = 0; at < data.length; at += 4) {
    const alpha = data[at + 3]!
    if (alpha === 0) continue
    for (let channel = 0; channel < 3; channel += 1) out[at + channel] = Math.min(255, by(data[at + channel]!, alpha))
    out[at + 3] = alpha
  }
  return out
}

export async function straightened({ data, width, height }: Pixels, degrees: number, seeThrough: boolean) {
  const angle = (degrees * Math.PI) / 180
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
  const source = seeThrough ? weighted(data, (value, alpha) => (value * alpha) / 255 + 0.5) : data
  const turned = await sharp(source, { raw: { width, height, channels: 4 } })
    .affine([cos, -sin, sin, cos], {
      interpolator: sharp.interpolators.bicubic,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .raw()
    .toBuffer({ resolveWithObject: true })
  const inner = innerSize(width, height, degrees)
  const cut = await sharp(turned.data, { raw: { ...turned.info, channels: 4 } })
    .extract({
      left: Math.round((turned.info.width - inner.width) / 2),
      top: Math.round((turned.info.height - inner.height) / 2),
      ...inner,
    })
    .raw()
    .toBuffer()
  const bytes = new Uint8Array(cut.buffer, cut.byteOffset, cut.length)
  return {
    ...inner,
    data: seeThrough ? weighted(bytes, (value, alpha) => (value * 255) / alpha + 0.5) : bytes,
  }
}
