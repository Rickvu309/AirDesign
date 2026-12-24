import { homeCopy } from "@/copy/home-copy"
import { productCopy } from "@/copy/product-copy"
import type { Point } from "@/motion/motion"

export const middle = 540
export const baseline = 478
export const letterSize = 70
export const lineSize = 72
export const answerSize = 190
export const lineBaseline = 292
const tracking = -0.035

export type Pen = CanvasRenderingContext2D

export type Glyph = {
  readonly letter: string
  readonly x: number
  readonly width: number
  readonly left: number
  readonly right: number
  readonly rise: number
  readonly drop: number
}

export type Inks = {
  readonly paper: string
  readonly ink: string
  readonly blue: string
  readonly hands: string
  readonly soft: string
  readonly crowd: string
  readonly coral: string
  readonly glow: string
  readonly guide: string
  readonly shade: string
}

export type Stage = {
  readonly font: string
  readonly inks: Inks
  readonly floor: number
  readonly home: Point & { readonly size: number }
  readonly headline: readonly Glyph[]
  readonly line: readonly Glyph[]
  readonly want: { readonly x: number; readonly width: number }
  readonly answer: readonly Glyph[]
  readonly block: { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
}

export const fontOf = (family: string, size: number, weight = 600) => `${String(weight)} ${String(size)}px ${family}`

function setWords(pen: Pen, family: string, words: string, size: number) {
  pen.font = fontOf(family, size)
  const letters = [...words]
  const glyphs = letters.map((letter, index): Glyph => {
    const box = pen.measureText(letter)
    const end = pen.measureText(letters.slice(0, index + 1).join("")).width
    return {
      letter,
      x: end - box.width + index * tracking * size,
      width: box.width,
      left: -box.actualBoundingBoxLeft,
      right: box.actualBoundingBoxRight,
      rise: box.actualBoundingBoxAscent,
      drop: box.actualBoundingBoxDescent,
    }
  })
  return { glyphs, width: pen.measureText(words).width + letters.length * tracking * size }
}

const placed = ({ glyphs }: ReturnType<typeof setWords>, left: number) =>
  glyphs.filter(({ letter }) => letter !== " ").map((glyph) => ({ ...glyph, x: glyph.x + left }))

export function buildStage(
  pen: Pen,
  { font, inks, floor, home }: Pick<Stage, "font" | "inks" | "floor" | "home">,
): Stage {
  const { opening, styled, closing, answer } = homeCopy.headlineShow
  const headline = setWords(pen, font, productCopy.storyHeadline, letterSize)
  const first = setWords(pen, font, opening, lineSize)
  const want = setWords(pen, font, styled, lineSize)
  const last = setWords(pen, font, closing, lineSize)
  const launch = setWords(pen, font, answer, answerSize)
  const block = { x: middle, y: 409, width: launch.width + 76, height: 206 }
  const left = middle - block.width / 2
  const right = middle + block.width / 2
  const wantX = (left + first.width + right - last.width) / 2
  return {
    font,
    inks,
    floor,
    home,
    headline: placed(headline, middle - headline.width / 2),
    line: [...placed(first, left), ...placed(want, wantX - want.width / 2), ...placed(last, right - last.width)],
    want: { x: wantX, width: want.width },
    answer: placed(launch, middle - launch.width / 2),
    block,
  }
}
