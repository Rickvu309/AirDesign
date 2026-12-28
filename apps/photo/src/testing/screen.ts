import { readFileSync } from "node:fs"
import sharp from "sharp"

import type { SplitRuns } from "../split/answer.ts"
import { cutsOf } from "../split/faces.ts"
import type { Rgb } from "../split/kinds.ts"
import { write } from "../split/looks.ts"

const geist = Uint8Array.from(readFileSync(new URL("../../../../apps/api/fonts/Geist[wght].ttf", import.meta.url)))
export const cuts = cutsOf({ family: "Geist", weights: [400, 600], bytes: geist })

export type Written = {
  readonly text: string
  readonly read?: string
  readonly sure?: number
  readonly x: number
  readonly baseline: number
  readonly size: number
  readonly weight: 400 | 600
  readonly colour: Rgb
}

const letters = [..."abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,-+%$ ĐđơàáảẹịớờưởứềốÀ"]

export async function screenOf(shapes: string, lines: readonly Written[], width: number, height: number, lean = 0) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}">${shapes}</svg>`
  const { data, info } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const rgb = new Uint8Array(width * height * 3)
  for (let at = 0; at < width * height; at += 1) rgb.set(data.subarray(at * 4, at * 4 + 3), at * 3)
  const picture = { rgb, width: info.width, height: info.height }
  const boxes = lines.map(({ text, x, baseline, size, weight, colour }) => {
    const cut = cuts.find((each) => each.weight === weight)!
    write(picture, text, { text, cut, size, tracking: 0, x, y: baseline, colour, wrong: 0 })
    const { left, right, top, bottom } = cut.shape(text)!
    return { x: x + left * size, y: baseline - top * size, w: (right - left) * size, h: (top - bottom) * size }
  })
  const runs: SplitRuns = {
    cuts,
    runs: {
      letters,
      find: async ({ dims }) => {
        const [wide, high] = [dims[3]!, dims[2]!]
        const found = new Float32Array(wide * high)
        for (const { x, y, w, h } of boxes) {
          const by = 0.2 * h
          const [from, to] = [((x + by) / width) * wide, ((x + w - by) / width) * wide].map(Math.round)
          for (let at = from!; at < to!; at += 1)
            for (let row = Math.round(((y + by) / height) * high); row < ((y + h - by) / height) * high; row += 1) {
              const lower = row + Math.round((at - from!) * lean)
              if (lower < high) found[lower * wide + at] = 1
            }
        }
        return found
      },
      read: async ({ dims }) => {
        const ratio = dims[3]! / dims[2]!
        const off = ({ w, h }: { w: number; h: number }) => {
          const by = Math.max(2, h * 0.18)
          return Math.abs(Math.log((w + 2 * by) / (h + 2 * by) / ratio))
        }
        const nearest = boxes.reduce((best, box, at) => (off(box) < off(boxes[best]!) ? at : best), 0)
        const { text, read = text, sure = 1 } = lines[nearest]!
        const each = letters.length + 1
        const scores = new Float32Array(each * 2 * read.length)
        for (const [at, letter] of [...read].entries()) scores[(2 * at + 1) * each + letters.indexOf(letter) + 1] = sure
        return { scores, each }
      },
    },
  }
  return { picture: { ...picture, opacity: undefined }, runs }
}
