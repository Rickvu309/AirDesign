import { type Text, type TextRun, paintedFace, placesOf, textRuns } from "@airdesign/doom"
import { verbatim } from "@airdesign/taste"

import { colorWords } from "./color-words.js"

type RangeRead = { readonly from: number; readonly to: number; readonly look: Readonly<Record<string, unknown>> }

function runLook({ font, bold, color, size, tracking, case: letterCase }: TextRun["look"]) {
  const face = font === undefined ? undefined : paintedFace(font, 400, bold)
  const weight = face === undefined ? (bold === false ? "Regular" : undefined) : face.name
  return {
    color: color === undefined ? undefined : colorWords(color),
    size,
    font: face?.family,
    weight: face !== undefined && bold === undefined && face.family === font ? undefined : weight,
    letterSpacing: tracking,
    case: letterCase,
  }
}

function mixedLooks(text: Text): readonly RangeRead[] {
  const held = textRuns(text)
  const runs = held.map(({ start, end, look }) => ({ from: start, to: end, look: runLook(look) }))
  const faced = held.some(({ look }) => look.font !== held[0]!.look.font)
  const keys = (["color", "size", "font", "weight", "letterSpacing", "case"] as const).filter(
    (key) => (key === "font" && faced) || runs.some(({ look }) => look[key] !== runs[0]!.look[key]),
  )
  return runs.map(({ from, to, look }) => ({
    from,
    to,
    look: Object.fromEntries(keys.flatMap((key) => (look[key] === undefined ? [] : [[key, look[key]]]))),
  }))
}

function mixedAligns(text: Text): readonly RangeRead[] {
  if (text.paras.every(({ align }) => (align ?? "left") === (text.paras[0]?.align ?? "left"))) return []
  let from = 0
  return text.chars.split("\n").map((line, at) => {
    const align = text.paras[at]?.align ?? "left"
    const read = { from, to: from + line.length, look: align === "left" ? {} : { align } }
    from = read.to + 1
    return read
  })
}

export function rangeWords(text: Text): readonly string[] {
  const ranges = [...mixedLooks(text), ...mixedAligns(text)].flatMap(({ from, to, look }) => {
    if (from === to || Object.keys(look).length === 0) return []
    const find = text.chars.slice(from, to)
    const places = placesOf(text.chars, find)
    return [{ find, ...(places.length === 1 ? {} : { nth: places.indexOf(from) + 1 }), ...look }]
  })
  return ranges.length === 0 ? [] : [`ranges=${verbatim(ranges)}`]
}
