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

export function chosenRoute(
  given: readonly string[],
  fallback: readonly string[],
  names: readonly string[],
  rule: () => readonly string[],
): readonly string[] {
  const sample = given.length === fallback.length && given.every((name, at) => name === fallback[at])
  return sample && given.some((name) => !names.includes(name)) ? rule() : given
}

export function ownedRoute(
  layers: readonly (readonly { readonly name: string; readonly owners: readonly string[] }[])[],
  links: readonly ZoneLink[],
): readonly string[] {
  const [tenants = [], ...tiers] = layers
  const last = tiers.at(-1) ?? []
  const own = last.find(({ owners }) => owners.length === 1) ?? last[0]
  const tenant = own?.owners[0]
  if (tenant === undefined || !tenants.some(({ name }) => name === tenant)) return []
  const route = [tenant, ...tiers.map((tier) => tier.find(({ owners }) => owners.includes(tenant))?.name ?? "")]
  const linked = route
    .slice(1)
    .every((name, at) => links.some(({ from, to }) => from.trim() === route[at] && to.trim() === name))
  return route.every((name) => name !== "") && linked ? route : []
}

export function routeIn(
  given: readonly string[],
  route: { readonly given: readonly string[]; readonly sample: readonly string[] } | undefined,
  parts: readonly { readonly name: string }[],
  links: readonly ZoneLink[],
  offline: readonly string[],
  rankOf: ReadonlyMap<string, number>,
): readonly string[] {
  if (route === undefined) return given
  const up = links.filter(({ from, to }) => !offline.includes(from.trim()) && !offline.includes(to.trim()))
  return chosenRoute(
    route.given.map((name) => name.trim()),
    route.sample,
    parts.map(({ name }) => name.trim()),
    () => longestRoute(up, rankOf),
  )
}
