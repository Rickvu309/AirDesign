import type { ZoneLink } from "./zone-links.js"

export function longestRoute(links: readonly ZoneLink[], rankOf: ReadonlyMap<string, number>): readonly string[] {
  const out = new Map<string, string[]>()
  for (const { from, to } of links) out.set(from.trim(), [...(out.get(from.trim()) ?? []), to.trim()])
  const rank = (name: string) => rankOf.get(name) ?? 0
  let best: readonly string[] = []
  const score = (route: readonly string[]) => [rank(route.at(-1) ?? "") - rank(route[0] ?? ""), route.length] as const
  const better = (one: readonly string[], two: readonly string[]) => {
    const [a, b] = [score(one), score(two)]
    return a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])
  }
  const walk = (route: readonly string[]) => {
    if (better(route, best)) best = route
    for (const next of out.get(route.at(-1)!) ?? []) if (!route.includes(next)) walk([...route, next])
  }
  const starts = [...new Set(links.map(({ from }) => from.trim()))].filter(
    (name) => !links.some(({ to }) => to.trim() === name),
  )
  for (const start of starts.length > 0 ? starts : [...out.keys()]) walk([start])
  return best.length > 1 ? best : []
}
