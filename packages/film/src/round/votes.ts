import type { Circle, Edges, Levels } from "./edges.js"

const sizes = 36
const smallest = 0.1
const largest = 0.62

type Guess = Circle & { readonly worth: number }

function tallied(edges: Edges, { strong, weak }: Levels, radii: readonly number[], wide: number, high: number) {
  const tally = new Float32Array(wide * high * sizes)
  for (let y = 1; y < edges.high - 1; y++)
    for (let x = 1; x < edges.wide - 1; x++) {
      const at = y * edges.wide + x
      if (edges.power[at]! < weak) continue
      const vote = Math.min(1, edges.power[at]! / strong)
      for (const [size, radius] of radii.entries())
        for (const way of [-radius, radius]) {
          const column = Math.round((x + way * edges.across[at]!) / 2)
          const row = Math.round((y + way * edges.down[at]!) / 2)
          if (column < 0 || row < 0 || column >= wide || row >= high) continue
          tally[(size * high + row) * wide + column]! += vote
        }
    }
  return tally
}

export function votedFor(edges: Edges, levels: Levels, most: number): Guess[] {
  const side = Math.min(edges.wide, edges.high)
  const radii = Array.from({ length: sizes }, (_, size) => {
    return side * smallest * (largest / smallest) ** (size / (sizes - 1))
  })
  const [wide, high] = [(edges.wide >> 1) + 1, (edges.high >> 1) + 1]
  const tally = tallied(edges, levels, radii, wide, high)
  let best: Guess[] = []
  let least = 0
  for (const [size, r] of radii.entries())
    for (let row = 1; row < high - 1; row++)
      for (let column = 1; column < wide - 1; column++) {
        const at = (size * high + row) * wide + column
        let sum = 0
        for (const line of [at - wide, at, at + wide]) sum += tally[line - 1]! + tally[line]! + tally[line + 1]!
        const guess = { x: 2 * column, y: 2 * row, r, worth: sum * r ** -0.8 }
        if (guess.worth <= least) continue
        const same = best.findIndex(
          (other) =>
            Math.abs(other.x - guess.x) + Math.abs(other.y - guess.y) < 0.16 * r + 2 &&
            Math.abs(other.r / r - 1) < 0.09,
        )
        if (same < 0) best.push(guess)
        else if (best[same]!.worth < guess.worth) best[same] = guess
        if (best.length <= most * 2) continue
        best = best.sort((one, other) => other.worth - one.worth).slice(0, most)
        least = best.at(-1)!.worth
      }
  return best.sort((one, other) => other.worth - one.worth).slice(0, most)
}
