import type { Row } from "./letters.js"

const breaks = /\r\n|[\n\v\r\u2028\u2029]/gu
const level = 0.5

export const linesIn = (text: string): readonly string[] => text.split(breaks)

export const unbroken = (text: string): string => text.replace(breaks, (found) => " ".repeat(found.length))

export const lineAt = (text: string, at: number): number => linesIn(text.slice(0, at)).length - 1

const pitchOf = (rows: readonly Row[]) =>
  rows.length > 1 ? (rows.at(-1)!.y - rows[0]!.y) / (rows.length - 1) : (rows[0]?.high ?? 0)

const lowered = (row: Row, down: number): Row =>
  down === 0 ? row : { ...row, y: row.y + down, baseline: row.baseline + down }

function reaching(rows: readonly Row[], count: number): readonly Row[] {
  const last = rows.at(-1)
  if (last === undefined) return rows
  const pitch = pitchOf(rows)
  return Array.from({ length: count }, (_, at) => rows[at] ?? lowered(last, (at - rows.length + 1) * pitch))
}

export function rowsFor(rows: readonly Row[], count: number, high: number): readonly Row[] {
  const [first, last] = [rows[0], rows.at(-1)]
  if (first === undefined || last === undefined || count === rows.length) return rows
  const spare = Math.max(0, high - (last.y + last.high - first.y))
  const share = spare > level ? Math.min(1, Math.max(0, first.y / spare)) : 0
  const up = (count - rows.length) * pitchOf(rows) * share
  return reaching(rows, count).map((row) => lowered(row, -up))
}

export function rowsBetween(before: readonly Row[], after: readonly Row[], time: number): readonly Row[] {
  if (before === after) return after
  const count = Math.max(before.length, after.length)
  const [from, to] = [reaching(before, count), reaching(after, count)]
  return to.map((row, at) => lowered(row, (from[at]!.baseline - row.baseline) * (1 - time)))
}
