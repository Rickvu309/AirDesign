import type { Layer } from "../../../../testing/layers.js"
import { linkedCards, zoneBoxes } from "../../../../testing/measures/zone-cards.js"

type Box = Layer["box"]

const holds = (outer: Box, inner: Box) =>
  outer.x <= inner.x &&
  outer.y <= inner.y &&
  outer.x + outer.w >= inner.x + inner.w &&
  outer.y + outer.h >= inner.y + inner.h

function nodeGroups(layers: readonly Layer[]): readonly Box[] {
  const cards = [...new Set(linkedCards(layers).flat())]
  const pods = cards.filter(({ name }) => name.replace(/ component$/, "").endsWith(" Pods")).map(({ box }) => box)
  const others = cards.filter(({ name }) => !name.replace(/ component$/, "").endsWith(" Pods")).map(({ box }) => box)
  return zoneBoxes(layers)
    .filter((zone) => pods.some((pod) => holds(zone, pod)) && !others.some((card) => holds(zone, card)))
    .toSorted((one, two) => one.x - two.x)
}

export const kubernetesCluster = {
  "kubernetes-cluster-element-gap": (layers: readonly Layer[]) => {
    const groups = nodeGroups(layers)
    return groups.slice(1).map((group, at) => group.x - groups[at]!.x - groups[at]!.w)
  },
  "kubernetes-cluster-zone-padding": (layers: readonly Layer[]) => {
    const zones = zoneBoxes(layers)
    const cluster = zones.toSorted((one, two) => two.w * two.h - one.w * one.h)[0]
    if (cluster === undefined) return []
    const inside = zones.filter((zone) => zone !== cluster && holds(cluster, zone))
    return inside.length === 0 ? [] : [Math.min(...inside.map(({ x }) => x - cluster.x))]
  },
}
