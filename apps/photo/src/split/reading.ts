import { doubted, isVietnamese } from "./agree.ts"
import type { Bitmap, Box, Line } from "./kinds.ts"
import { lineBoxes, readLine, type TextRuns } from "./words.ts"

export type Said = { readonly box: Box; readonly text: string; readonly sure: boolean }

const leastSure = 0.5
const smallL = /^l\p{Ll}/u

export async function linesOn(picture: Bitmap, runs: TextRuns): Promise<Said[]> {
  const lines: Line[] = []
  for (const box of await lineBoxes(picture, runs)) lines.push(await readLine(picture, box, runs))
  const read = lines.filter(({ text, sure }) => text !== "" && sure >= leastSure)
  const inVietnamese = isVietnamese(read.map(({ text }) => text))
  return read.map((line) => ({
    box: line.box,
    text: line.text,
    sure: !doubted(line, inVietnamese) && !smallL.test(line.text),
  }))
}
