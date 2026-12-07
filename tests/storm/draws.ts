export type Source = { readonly seed: number } | { readonly draws: readonly number[] }

export type Draws = {
  readonly taken: readonly number[]
  draw(choices: number): number
}

const drawRange = 1_000_000

function mulberry(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = state
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

export function drawsFrom(source: Source): Draws {
  const taken: number[] = []
  const random = "seed" in source ? mulberry(source.seed) : undefined
  const given = "draws" in source ? source.draws : []
  return {
    taken,
    draw(choices) {
      if (choices <= 1) return 0
      const value = random === undefined ? (given[taken.length] ?? 0) : Math.floor(random() * drawRange)
      taken.push(value)
      return value % choices
    },
  }
}
