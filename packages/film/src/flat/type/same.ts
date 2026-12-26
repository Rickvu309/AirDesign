export type Pair = readonly [number, number]

export function sameIn(before: readonly string[], after: readonly string[]): readonly Pair[] {
  const long = before.map(() => new Array<number>(after.length + 1).fill(0))
  long.push(new Array<number>(after.length + 1).fill(0))
  for (let at = before.length - 1; at >= 0; at--)
    for (let to = after.length - 1; to >= 0; to--)
      long[at]![to] =
        before[at] === after[to] ? long[at + 1]![to + 1]! + 1 : Math.max(long[at + 1]![to]!, long[at]![to + 1]!)
  const pairs: Pair[] = []
  let [at, to] = [0, 0]
  while (at < before.length && to < after.length) {
    if (before[at] === after[to]) pairs.push([at++, to++])
    else if (long[at + 1]![to]! >= long[at]![to + 1]!) at++
    else to++
  }
  return pairs
}

export function endsOf(before: readonly string[], after: readonly string[]): readonly Pair[] {
  const least = Math.min(before.length, after.length)
  let first = 0
  while (first < least && before[first] === after[first]) first++
  let last = 0
  while (last < least - first && before.at(-1 - last) === after.at(-1 - last)) last++
  return [
    ...Array.from({ length: first }, (_, at): Pair => [at, at]),
    ...Array.from({ length: last }, (_, at): Pair => [before.length - last + at, after.length - last + at]),
  ]
}

export function pairedWords(before: readonly string[], after: readonly string[]) {
  const same = sameIn(before, after)
  const changed: Pair[] = []
  let [at, to] = [0, 0]
  for (const [next, then] of [...same, [before.length, after.length] as const]) {
    for (let nth = 0; nth < Math.min(next - at, then - to); nth++) changed.push([at + nth, to + nth])
    at = next + 1
    to = then + 1
  }
  return { same, changed }
}
