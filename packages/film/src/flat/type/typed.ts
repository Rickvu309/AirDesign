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

export function typedUpTo(letters: readonly Letter[], share: number): number {
  if (share >= 1) return letters.length
  if (share <= 0) return 0
  const weights = letters.map(({ text, line }, at) => {
    const before = letters[at - 1]
    if (before === undefined) return 0
    return weightOf(before.line === line ? before.text : `${before.text}\n`, text, at)
  })
  const goal = share * (weights.reduce((sum, each) => sum + each, 0) + 1)
  let past = 0
  for (const [at, weight] of weights.entries()) {
    past += weight
    if (past > goal) return at
  }
  return letters.length
}
