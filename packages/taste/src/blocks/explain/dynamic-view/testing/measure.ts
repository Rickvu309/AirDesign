import type { Layer } from "../../../../testing/layers.js"
import { clearGap, nameInk } from "../../../../testing/measures/step-route.js"
import { linkedCards } from "../../../../testing/measures/zone-cards.js"

const firstPair = (layers: readonly Layer[]) => {
  const [pair] = linkedCards(layers)
  return pair === undefined ? undefined : ([pair[0].name, pair[1].name] as const)
}

export const dynamicView = {
  "dynamic-view-name-ink": (layers: readonly Layer[], slide: { readonly h: number }) => {
    const named = linkedCards(layers)
      .flat()
      .find(({ name }) => name.startsWith("C"))
    return named === undefined ? [] : nameInk(layers, named.name.replace(/ component$/u, ""), slide)
  },
  "dynamic-view-connected-gap": (layers: readonly Layer[]) => {
    const pair = firstPair(layers)
    return pair === undefined ? [] : clearGap(layers, pair[0], pair[1])
  },
  "dynamic-view-boundary-clearance": (layers: readonly Layer[]) => {
    const zone = layers.find(({ name }) => name === "Internet banking")
    const part = layers.find(({ name }) => name === "Banking web")
    if (zone === undefined || part === undefined) return []
    return [part.box.x - zone.box.x - (zone.stroke ?? 0)]
  },
}
