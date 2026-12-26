import { cells, maskOf } from "./distance.js"
import { pixelsIn } from "./picture.js"

const margin = 0.02
const near = 0.94

export type Part = { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

export function partOf(mask: Uint8Array): Part | null {
  let [left, right, top, bottom] = [cells, -1, cells, -1]
  for (let at = 0; at < mask.length; at++) {
    if (mask[at] === 0) continue
    const [x, y] = [at % cells, Math.floor(at / cells)]
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  if (right < 0) return null
  const from = (at: number) => Math.max(0, at / cells - margin)
  const to = (at: number) => Math.min(1, (at + 1) / cells + margin)
  return { x: from(left), y: from(top), width: to(right) - from(left), height: to(bottom) - from(top) }
}

export async function cutTo(image: ImageBitmap, { x, y, width, height }: Part): Promise<ImageBitmap> {
  const across = Math.max(1, Math.round(width * image.width))
  const down = Math.max(1, Math.round(height * image.height))
  const part = await createImageBitmap(image, Math.round(x * image.width), Math.round(y * image.height), across, down)
  image.close()
  return part
}

export function thingIn(image: ImageBitmap): Part | null {
  const part = partOf(maskOf(pixelsIn(image, cells, cells)))
  const { width, height } = image
  const filled = part === null || Math.max(part.width * width, part.height * height) >= near * Math.max(width, height)
  return filled ? null : part
}

export async function trimmed(image: ImageBitmap): Promise<ImageBitmap> {
  const part = thingIn(image)
  return part === null ? image : cutTo(image, part)
}
