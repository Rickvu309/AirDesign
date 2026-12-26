import type { Move, Resolved } from "@airdesign/doom"
import { formOf, valueOf } from "../type/count.js"
import { writtenIn } from "../type/letters.js"
import type { Rest } from "./line.js"

export function charsOf({ text }: Resolved): string {
  let chars = ""
  if (text === null) return chars
  for (const { start, text: letter } of writtenIn(text).letters) {
    if (start < 0) continue
    chars = chars.padEnd(start, " ") + letter
  }
  return chars
}

export function pieceOf(chars: string, { words, nth = 1 }: NonNullable<Move["part"]>) {
  let start = -1
  for (let count = 0; count < nth; count += 1) {
    start = chars.indexOf(words, start + 1)
    if (start === -1) return undefined
  }
  return { start, end: start + words.length }
}

export function spotIn({ text }: Resolved, { start, end }: { readonly start: number; readonly end: number }) {
  if (text === null) return undefined
  const { letters, rows } = writtenIn(text)
  const held = letters.filter((letter) => letter.start >= start && letter.start < end && letter.text.trim() !== "")
  const [first] = held
  if (first === undefined) return undefined
  const { y, high } = rows[first.line]!
  const own = held.filter(({ line }) => line === first.line)
  const x = Math.min(...own.map((letter) => letter.x))
  return { x, y, w: Math.max(...own.map((letter) => letter.x + letter.wide)) - x, h: high }
}

export function partsIn(node: Resolved, by: Move["by"], piece?: { readonly start: number; readonly end: number }) {
  if (by === "child") return node.children.length
  if (by === undefined || node.text === null) return 1
  const letters = writtenIn(node.text).letters.filter(
    ({ text, start }) => text.trim() !== "" && (piece === undefined || (start >= piece.start && start < piece.end)),
  )
  if (by === "letter") return letters.length
  return new Set(letters.map((letter) => letter[by])).size
}

export const lineHeight = ({ text }: Resolved) => Math.max(0, ...(text?.lines.map(({ h }) => h) ?? []))

export function restOf(node: Resolved, chars: string): Rest {
  const [run] = node.text?.lines[0]?.runs ?? []
  const form = formOf(chars)
  const [fill] = node.fills
  const [stroke] = node.strokes
  return {
    w: node.box.w,
    h: node.box.h,
    radius: node.radius[0],
    ...(fill?.kind === "solid" ? { fill: fill.color } : {}),
    ...(stroke?.kind === "solid" ? { stroke: stroke.color } : {}),
    ...(run === undefined ? {} : { ink: run.color, text: chars, weight: run.face?.weight ?? (run.bold ? 700 : 400) }),
    ...(form === undefined ? {} : { count: valueOf(form) }),
  }
}
