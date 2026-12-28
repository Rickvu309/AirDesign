import type { Resolved } from "@airdesign/doom"
import { writtenIn } from "../type/letters.js"

type Ink = {
  readonly id: string
  readonly chars: string
  readonly left: number
  readonly right: number
  readonly baseline: number
  readonly size: number
}
type Word = { readonly ids: readonly string[]; readonly chars: string; readonly broken: boolean }

const [closely, apart, level] = [0.12, 1.2, 0.05] as const

function inkOf({ id, box, text }: Resolved): Ink | undefined {
  if (text === null) return undefined
  const { rows, letters, text: said } = writtenIn(text)
  const [row, other] = rows
  const chars = said.trim()
  if (row === undefined || other !== undefined || row.back || chars === "" || /\s/u.test(chars)) return undefined
  const left = box.x + Math.min(...letters.map(({ x }) => x))
  const right = box.x + Math.max(...letters.map(({ x, wide }) => x + wide))
  return { id, chars, left, right, baseline: box.y + row.baseline, size: row.size }
}

export function wordsIn(row: readonly Resolved[]): readonly Word[] {
  const inks = row.flatMap((node) => inkOf(node) ?? []).toSorted((one, other) => one.left - other.left)
  const pictures = row.filter(({ text }) => text === null)
  const isBetween = (one: Ink, other: Ink) =>
    pictures.some(({ box: { x, y, w, h } }) => {
      const [across, down] = [x + w / 2, y + h / 2]
      return (
        across > one.right && across < other.left && down < one.baseline + one.size && down > one.baseline - one.size
      )
    })
  const words: { last: Ink; ids: string[]; chars: string; broken: boolean }[] = []
  for (const ink of inks) {
    const word = words.findLast(({ last }) => {
      const gap = (ink.left - last.right) / ink.size
      const isLevel = Math.abs(ink.baseline - last.baseline) <= level * ink.size && ink.size === last.size
      return isLevel && gap > -closely && (gap < closely || (gap < apart && isBetween(last, ink)))
    })
    if (word === undefined) {
      words.push({ last: ink, ids: [ink.id], chars: ink.chars, broken: false })
      continue
    }
    word.broken ||= isBetween(word.last, ink)
    word.last = ink
    word.ids.push(ink.id)
    word.chars += ink.chars
  }
  return words.filter(({ ids }) => ids.length > 1)
}
