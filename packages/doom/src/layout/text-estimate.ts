import { isCjk } from "./line-breaks.js"
import { paintedWeight, weightOf } from "../model/painted-face.js"
import type { Px } from "../model/paint.js"
import type { Text } from "../model/text.js"
import type { Theme } from "../model/theme.js"

const letterWidths: readonly (readonly [RegExp, number])[] = [
  [/[ijl.,:;'!|]/, 0.24],
  [/[ft \-()[\]r/]/, 0.31],
  [/[mw]/, 0.83],
  [/[MW%]/, 0.9],
  [/Q/, 0.78],
  [/[0-9]/, 0.64],
  [/[A-Z]/, 0.7],
  [/[$a-z]/, 0.55],
]

const bulletIndent = 0.9
const levelIndent = 1
const bulletGap = 0.35
const wideningPerWeight = 0.07 / 300

export function estimateAdvance(char: string): number {
  return isCjk(char) ? 1 : (letterWidths.find(([kind]) => kind.test(char))?.[1] ?? 0.9)
}

function wordWidth(word: string, upper: boolean): number {
  let total = 0
  for (const letter of upper ? word.toUpperCase() : word) total += estimateAdvance(letter)
  return total
}

export function wrappedLines(chars: string, room: number, upper: boolean): number {
  const space = wordWidth(" ", upper)
  let lines = 1
  let used = 0
  for (const word of chars.split(/\s+/).filter((each) => each.length > 0)) {
    const wide = wordWidth(word, upper)
    const wanted = used === 0 ? wide : used + space + wide
    if (wanted <= room) {
      used = wanted
      continue
    }
    if (used > 0) lines += 1
    lines += Math.floor(Math.max(0, wide - 0.001) / room)
    used = wide % room || room
  }
  return lines
}

type Style = Theme["textStyles"][Text["style"]]

const emOf = (style: Style) => {
  const weight = weightOf[paintedWeight(style.weight, undefined)]
  return style.size * (1 + Math.max(0, weight - weightOf.Regular) * wideningPerWeight) + style.tracking
}

export function textHeight(text: Text, theme: Theme, width: Px): Px {
  const style = theme.textStyles[text.style]
  const em = emOf(style)
  const inner = width - (text.padding?.l ?? 0) - (text.padding?.r ?? 0)
  let total = (text.padding?.t ?? 0) + (text.padding?.b ?? 0)
  text.chars.split("\n").forEach((chars, at) => {
    const para = text.paras[at] ?? {}
    const indent = para.list === undefined ? 0 : style.size * (bulletIndent + (para.level ?? 0) * levelIndent)
    const room = Math.max(1, inner - indent) / em
    total += wrappedLines(chars, room, style.case === "upper") * style.size * (para.lineHeight ?? style.lineHeight)
    total += para.spaceAfter ?? (para.list === undefined ? 0 : style.size * bulletGap)
  })
  return total
}
