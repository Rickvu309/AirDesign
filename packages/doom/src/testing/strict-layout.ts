import { measureWithLayout } from "../layout/measure.js"

const face = { family: "Inter", weight: 400, style: "normal", variations: "" } as const

export const strictCharAdvance = 14.43

export const strictMeasure = measureWithLayout(({ text, width }) => {
  const fits = Math.min(text.length, Math.max(1, Math.floor(width / strictCharAdvance)))
  const ends = text.length * strictCharAdvance <= width ? [text.length] : [fits, text.length]
  return {
    direction: "ltr",
    lines: ends.map((end, at) => {
      const start = at === 0 ? 0 : ends[at - 1]!
      return { start, end, advance: (end - start) * strictCharAdvance, faces: [{ start, end, face }] }
    }),
  }
})
