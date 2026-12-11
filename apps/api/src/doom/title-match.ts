export type TitleMatch = { readonly found: ReadonlySet<number>; readonly steps: number }

export function titleMatcher(titles: readonly (readonly string[])[]): (words: readonly string[]) => TitleMatch {
  const next: Map<string, number>[] = [new Map()]
  const ends: number[][] = [[]]
  titles.forEach((words, title) => {
    let node = 0
    for (const word of words) {
      let child = next[node]!.get(word)
      if (child === undefined) {
        child = next.length
        next.push(new Map())
        ends.push([])
        next[node]!.set(word, child)
      }
      node = child
    }
    ends[node]!.push(title)
  })
  const back = Array.from({ length: next.length }, () => 0)
  const order = [...next[0]!.values()]
  for (let at = 0; at < order.length; at += 1) {
    const node = order[at]!
    for (const [word, child] of next[node]!) {
      let from = back[node]!
      while (from !== 0 && !next[from]!.has(word)) from = back[from]!
      back[child] = next[from]!.get(word) ?? 0
      order.push(child)
    }
  }
  return (words) => {
    const reached = new Uint8Array(next.length)
    let node = 0
    let steps = 0
    for (const word of words) {
      while (node !== 0 && !next[node]!.has(word)) {
        node = back[node]!
        steps += 1
      }
      node = next[node]!.get(word) ?? 0
      reached[node] = 1
      steps += 1
    }
    for (let at = order.length - 1; at >= 0; at -= 1) if (reached[order[at]!] === 1) reached[back[order[at]!]!] = 1
    const found = new Set<number>()
    for (const each of order) if (reached[each] === 1) for (const title of ends[each]!) found.add(title)
    return { found, steps }
  }
}
