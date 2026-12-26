import type { Letter } from "./letters.js"

const pauses = [
  { between: /(?:[.!?…]\s+\S?|[。！？]\s*\S)$/u, beats: 12 },
  { between: /(?:[,;:–—]\s+\S?|[，；：、]\s*\S)$/u, beats: 3 },
  { between: /\s.$/su, beats: 1.6 },
] as const
const uneven = 0.35

const weightOf = (before: string, text: string, at: number) => {
  const swing = Math.sin((at + 1) * 12.9898) * 43758.5453
  const pause = pauses.find(({ between }) => between.test(before + text))?.beats ?? 1
  return pause * (1 - uneven / 2 + uneven * (swing - Math.floor(swing)))
}

export function typedShares(letters: readonly Letter[]): readonly number[] {
  let past = 0
  const each = letters.map(({ text, line }, at) => {
    const before = letters[at - 1]
    if (before !== undefined) past += weightOf(before.line === line ? before.text : `${before.text}\n`, text, at)
    return past
  })
  return each.map((share) => share / (past + 1))
}

export function shownBy(shares: readonly number[], share: number): number {
  if (share >= 1) return shares.length
  if (share <= 0) return 0
  const next = shares.findIndex((each) => each > share)
  return next < 0 ? shares.length : next
}

export const typedUpTo = (letters: readonly Letter[], share: number): number => shownBy(typedShares(letters), share)
