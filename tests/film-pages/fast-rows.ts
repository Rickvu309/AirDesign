import { painterOf } from "../../packages/film/src/flat/painter.ts"
import type { FlatShot } from "../../packages/film/src/flat/shot.ts"
import type { Typeface } from "../../packages/film/src/flat/type-pieces.ts"
import { openTypeface } from "../../packages/film/src/flat/typeface.ts"
import { fastLetters, shrinkingInGroup } from "../../packages/film/src/testing/flat-film.ts"

const tools = {
  sheet: (width: number, height: number) => new OffscreenCanvas(width, height),
  path: (d?: string) => new Path2D(d),
}

async function rowOf(shotOf: (typeface: Typeface) => FlatShot, y: number): Promise<readonly number[]> {
  const typeface = await openTypeface(
    new Map([["Geist", new Uint8Array(await (await fetch("letters.ttf")).arrayBuffer())]]),
  )
  const assets = { typeface, pictures: () => undefined, icons: () => undefined }
  const [width, height] = [1280, 720]
  const pen = new OffscreenCanvas(width, height).getContext("2d")!
  painterOf(shotOf(typeface), tools, assets).draw(pen, { width, height }, { open: 0.98, close: 1.02, most: 8 })
  return Array.from(pen.getImageData(0, y, width, 1).data).filter((_, at) => at % 4 === 0)
}

const shrunk = async () => rowOf(shrinkingInGroup, 240)

async function rippled(mask: 0 | 1) {
  const row = await rowOf((typeface) => fastLetters(typeface, mask), 310)
  let [turns, ends, down] = [0, row[0]!, true]
  for (const value of row) {
    if (down ? value < ends : value > ends) ends = value
    else if (Math.abs(value - ends) > 4) [turns, ends, down] = [turns + 1, value, !down]
  }
  return { turns, darkest: Math.min(...row) }
}

export const rowTries = { rippled, shrunk }

Object.assign(window, { filmTries: rowTries })
