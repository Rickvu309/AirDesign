export type Interval = { readonly estimate: number; readonly low: number; readonly high: number }

const z95 = 1.959963984540054

const logFactorials: number[] = [0]

const logFactorial = (n: number): number => {
  for (let at = logFactorials.length; at <= n; at++) logFactorials.push(logFactorials[at - 1]! + Math.log(at))
  return logFactorials[n]!
}

const logChoose = (n: number, k: number): number => logFactorial(n) - logFactorial(k) - logFactorial(n - k)

export const fisherExact = (passedA: number, runsA: number, passedB: number, runsB: number): number => {
  const total = passedA + passedB
  const chance = (x: number) =>
    Math.exp(logChoose(runsA, x) + logChoose(runsB, total - x) - logChoose(runsA + runsB, total))
  const observed = chance(passedA)
  let p = 0
  for (let x = Math.max(0, total - runsB); x <= Math.min(total, runsA); x++) {
    const each = chance(x)
    if (each <= observed * (1 + 1e-7)) p += each
  }
  return Math.min(1, p)
}

const wilson = (passed: number, runs: number): readonly [number, number] => {
  const rate = passed / runs
  const spread = 1 + (z95 * z95) / runs
  const centre = (rate + (z95 * z95) / (2 * runs)) / spread
  const half = (z95 * Math.sqrt((rate * (1 - rate)) / runs + (z95 * z95) / (4 * runs * runs))) / spread
  return [Math.max(0, centre - half), Math.min(1, centre + half)]
}

export const rateDifference = (passedA: number, runsA: number, passedB: number, runsB: number): Interval => {
  const a = passedA / runsA
  const b = passedB / runsB
  const [lowA, highA] = wilson(passedA, runsA)
  const [lowB, highB] = wilson(passedB, runsB)
  const estimate = b - a
  return {
    estimate,
    low: estimate - Math.sqrt((b - lowB) ** 2 + (highA - a) ** 2),
    high: estimate + Math.sqrt((highB - b) ** 2 + (a - lowA) ** 2),
  }
}

const sumsOfChoices = (weights: readonly number[], take: number): Float64Array[] => {
  const most = weights.reduce((sum, each) => sum + each, 0)
  const ways = Array.from({ length: take + 1 }, () => new Float64Array(most + 1))
  ways[0]![0] = 1
  weights.forEach((weight, seen) => {
    for (let k = Math.min(seen + 1, take); k >= 1; k--) {
      const into = ways[k]!
      const from = ways[k - 1]!
      for (let sum = most; sum >= weight; sum--) into[sum]! += from[sum - weight]!
    }
  })
  return ways
}

export const rankSum = (a: readonly number[], b: readonly number[]): number => {
  const all = [...a.map((value) => ({ value, first: true })), ...b.map((value) => ({ value, first: false }))].toSorted(
    (x, y) => x.value - y.value,
  )
  const doubled: number[] = []
  for (let start = 0; start < all.length;) {
    let end = start
    while (end + 1 < all.length && all[end + 1]!.value === all[start]!.value) end++
    for (let at = start; at <= end; at++) doubled.push(start + end + 2)
    start = end + 1
  }
  const observed = all.reduce((sum, each, at) => (each.first ? sum + doubled[at]! : sum), 0)
  const ways = sumsOfChoices(doubled, a.length)[a.length]!
  const mean = a.length * (all.length + 1)
  const far = Math.abs(observed - mean) - 1e-9
  let hits = 0
  let total = 0
  ways.forEach((count, sum) => {
    total += count
    if (Math.abs(sum - mean) >= far) hits += count
  })
  return Math.min(1, hits / total)
}

const median = (sorted: readonly number[]): number => {
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

export const medianOf = (values: readonly number[]): number => median(values.toSorted((x, y) => x - y))

const cuts = new Map<string, number>()

const pairsCut = (m: number, n: number): number => {
  const known = cuts.get(`${m},${n}`)
  if (known !== undefined) return known
  const ranks = Array.from({ length: m + n }, (_, at) => at + 1)
  const ways = sumsOfChoices(ranks, m)[m]!
  const total = ways.reduce((sum, each) => sum + each, 0)
  const least = (m * (m + 1)) / 2
  let below = 0
  let cut = 0
  for (let u = 0; u <= m * n; u++) {
    below += ways[u + least]! / total
    if (below > 0.025) break
    cut = u + 1
  }
  cuts.set(`${m},${n}`, cut)
  return cut
}

export const shift = (a: readonly number[], b: readonly number[]): Interval => {
  const pairs = a.flatMap((x) => b.map((y) => y - x)).toSorted((x, y) => x - y)
  const cut = pairsCut(a.length, b.length)
  return {
    estimate: median(pairs),
    low: cut === 0 ? -Infinity : pairs[cut - 1]!,
    high: cut === 0 ? Infinity : pairs[pairs.length - cut]!,
  }
}

export const holm = (ps: readonly number[]): number[] => {
  const adjusted = new Array<number>(ps.length).fill(1)
  let highest = 0
  ps.map((p, at) => ({ p, at }))
    .toSorted((x, y) => x.p - y.p)
    .forEach(({ p, at }, rank) => {
      highest = Math.max(highest, Math.min(1, (ps.length - rank) * p))
      adjusted[at] = highest
    })
  return adjusted
}
