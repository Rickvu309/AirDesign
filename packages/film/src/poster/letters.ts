import { type BufferGeometry, ShapeGeometry } from "three"
import type { Letters } from "../letters/letters.js"
import { letterDepth, shapesOf, solidLetter } from "../letters/solid.js"
import type { Written } from "./layout.js"

export type Face = {
  readonly written: (char: string) => Written
  readonly wide: (text: string) => number
  readonly solid: (char: string) => BufferGeometry | null
  readonly flat: (text: string) => BufferGeometry[]
}

export const solidDepth = letterDepth
const marked = 0.06
const curves = 14

export function faceOf({ line }: Letters): Face {
  const wide = (text: string) => line(text).wide
  const mark = (value: number) => (value > marked ? value : 0)
  return {
    wide,
    written(char) {
      const heights = line(char).glyphs.flatMap((glyph) =>
        shapesOf(glyph).flatMap((shape) => shape.getPoints(4).map(({ y }) => y)),
      )
      return { wide: wide(char), over: mark(Math.max(0, ...heights) - 1), under: mark(-Math.min(0, ...heights)) }
    },
    solid(char) {
      const [glyph] = line(char).glyphs
      return glyph === undefined ? null : solidLetter(glyph)
    },
    flat: (text) =>
      line(text).glyphs.flatMap((glyph) => {
        const shapes = shapesOf(glyph)
        return shapes.length === 0 ? [] : [new ShapeGeometry(shapes, curves).translate(glyph.from, 0, 0)]
      }),
  }
}
