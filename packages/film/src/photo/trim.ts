import { cells, maskOf } from "./distance.js"
import { pixelsIn } from "./picture.js"
import { allOf } from "./sources.js"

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
  const span = (from: number, to: number) => {
    const room = margin * (to + 1 - from) + 1
    const start = Math.max(0, from - room) / cells
    return [start, Math.min(cells, to + 1 + room) / cells - start] as const
  }
  const [x, width] = span(left, right)
  const [y, height] = span(top, bottom)
  return { x, y, width, height }
}

async function cutTo(image: ImageBitmap, { x, y, width, height }: Part): Promise<ImageBitmap> {
  const across = Math.max(1, Math.round(width * image.width))
  const down = Math.max(1, Math.round(height * image.height))
  try {
    return await createImageBitmap(image, Math.round(x * image.width), Math.round(y * image.height), across, down)
  } finally {
    image.close()
  }
}

function thingIn(image: ImageBitmap): Part | null {
  const part = partOf(maskOf(pixelsIn(image, cells, cells)))
  const { width, height } = image
  const filled = part === null || Math.max(part.width * width, part.height * height) >= near * Math.max(width, height)
  return filled ? null : part
}

type Pair = readonly [image: ImageBitmap, deep: ImageBitmap | null]

export async function trimmed(...pair: Pair): Promise<Pair> {
  let held = pair
  for (let round = 0; round < 2; round++) {
    const [image, deep] = held
    const part = thingIn(image)
    if (part === null) break
    held = await allOf<Pair>([cutTo(image, part), deep === null ? null : cutTo(deep, part)], (each) => each?.close())
  }
  return held
}
