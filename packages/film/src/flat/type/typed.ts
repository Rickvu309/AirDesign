import type { Letter } from "./letters.js"

const pauses = [
  { after: /[.!?…]$/u, beats: 5 },
  { after: /[,;:–—]$/u, beats: 3 },
  { after: /\s$/u, beats: 1.6 },
] as const
const uneven = 0.35

const weightOf = ({ text }: Letter, at: number) => {
  const swing = Math.sin((at + 1) * 12.9898) * 43758.5453
  const pause = pauses.find(({ after }) => after.test(text))?.beats ?? 1
  return pause * (1 - uneven / 2 + uneven * (swing - Math.floor(swing)))
}

export function typedUpTo(letters: readonly Letter[], share: number): number {
  if (share >= 1) return letters.length
  if (share <= 0) return 0
  const weights = letters.map((_, at) => (at === 0 ? 0 : weightOf(letters[at - 1]!, at)))
  const goal = share * (weights.reduce((sum, each) => sum + each, 0) + 1)
  let past = 0
  for (const [at, weight] of weights.entries()) {
    past += weight
    if (past > goal) return at
  }
  return letters.length
}
