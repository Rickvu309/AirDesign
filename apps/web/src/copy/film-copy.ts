const beats = (count: number) => (count === 1 ? "1 beat" : `${String(count)} beats`)

export const filmCopy = {
  play: "Play",
  pause: "Pause",
  tempo: "Tempo",
  bpm: "bpm",
  timeline: "Timeline",
  stage: "Film",
  empty: "This film has no shots yet.",
  browser: "This browser can't play films. Open this film in the latest Chrome, Edge or Safari.",
  closed: "The film couldn't open.",
  drawing: "Part of this film couldn't be drawn.",
  retry: "Try again",
  unnamed: (number: number) => `Shot ${String(number)}`,
  shot: (number: number, name: string, length: number) => `Shot ${String(number)}, ${name}, ${beats(length)}`,
  length: (name: string) => `Length of ${name}`,
  beats,
} as const
