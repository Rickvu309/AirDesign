import { draftInks } from "./drafts-art"

type Bar = readonly [x: number, y: number, w: number, h: number, strong?: boolean]

const heading: readonly Bar[] = [
  [96, 92, 760, 58, true],
  [96, 172, 520, 58, true],
]
const layouts: readonly (readonly Bar[])[] = [
  [...heading, [96, 560, 220, 170], [376, 470, 220, 260], [656, 390, 220, 340], [936, 300, 220, 430, true]],
  [
    ...heading,
    [96, 380, 380, 28, true],
    [96, 430, 320, 22],
    [96, 466, 350, 22],
    [530, 380, 380, 28, true],
    [530, 430, 350, 22],
    [530, 466, 290, 22],
    [964, 380, 380, 28, true],
    [964, 430, 330, 22],
    [964, 466, 360, 22],
  ],
]

export function draftSheets(): readonly HTMLCanvasElement[] {
  return layouts.map((bars) => {
    const sheet = document.createElement("canvas")
    sheet.width = 1440
    sheet.height = 810
    const pen = sheet.getContext("2d")!
    pen.fillStyle = draftInks.paper
    pen.fillRect(0, 0, sheet.width, sheet.height)
    for (const [x, y, w, h, strong = false] of bars) {
      pen.fillStyle = strong ? draftInks.strong : draftInks.soft
      pen.beginPath()
      pen.roundRect(x, y, w, h, 12)
      pen.fill()
    }
    return sheet
  })
}
