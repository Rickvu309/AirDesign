import type { TypedWord } from "./stage-world"

const wordsKept = 9
const lettersRead = 600
const longWord = 14
const chunk = 8

type Field = { readonly x: number; readonly bottom: number; readonly width: number; readonly lineHeight: number }

function chunks(word: string): readonly string[] {
  const letters = Array.from(word)
  if (letters.length <= longWord) return [word]
  return Array.from({ length: Math.ceil(letters.length / chunk) }, (_, index) =>
    letters.slice(index * chunk, (index + 1) * chunk).join(""),
  )
}

export function readTyped(text: string, field: Field, widthOf: (text: string) => number) {
  const last = text.slice(-lettersRead).split("\n").at(-1) ?? ""
  const words: (Omit<TypedWord, "y"> & { readonly line: number })[] = []
  let x = 0
  let line = 0
  for (const token of last.split(/(\s+)/)) {
    if (token === "") continue
    const pieces = chunks(token).map((piece) => ({ piece, width: widthOf(piece) }))
    const whole = pieces.reduce((sum, { width }) => sum + width, 0)
    const blank = token.trim() === ""
    if (!blank && x > 0 && x + whole > field.width) {
      x = 0
      line++
    }
    for (const { piece, width } of pieces) {
      if (!blank && x > 0 && x + width > field.width) {
        x = 0
        line++
      }
      if (!blank) words.push({ text: piece, x: field.x + x + width / 2, width, line })
      x += width
    }
  }
  const baseline = field.bottom - field.lineHeight / 2
  return {
    caret: field.x + Math.min(x, field.width),
    words: words
      .slice(-wordsKept)
      .map(({ line: at, ...word }) => ({ ...word, y: baseline - Math.min(line - at, 2) * field.lineHeight })),
  }
}
