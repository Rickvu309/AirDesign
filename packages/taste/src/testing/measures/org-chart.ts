import { isText, type Layer, type TextLayer } from "../layers.js"

type Box = Layer["box"]

function chartOf(layers: readonly Layer[]) {
  const trees = new Set(
    layers
      .filter(
        ({ name }) =>
          name === "Reporting lines" || name === "Current reporting lines" || name === "Proposed reporting lines",
      )
      .map(({ id }) => id),
  )
  const holders = new Set([
    ...trees,
    ...layers
      .filter(({ parent, shape }) => parent !== undefined && trees.has(parent) && shape === undefined)
      .map(({ id }) => id),
  ])
  const posts = layers.filter(
    (layer): layer is TextLayer =>
      layer.parent !== undefined && holders.has(layer.parent) && isText(layer) && layer.shape !== "line",
  )
  const boxes = new Map(posts.map(({ name, box }) => [name, box]))
  const reports = new Map<string, Box[]>()
  for (const { name, parent, shape } of layers) {
    if (parent === undefined || !trees.has(parent) || shape !== "line") continue
    const manager = posts.find((post) => name.startsWith(`${post.name} to `))
    const report = manager === undefined ? undefined : boxes.get(name.slice(`${manager.name} to `.length))
    if (manager === undefined || report === undefined || report.y <= manager.box.y + manager.box.h) continue
    reports.set(manager.name, [...(reports.get(manager.name) ?? []), report])
  }
  return { posts, boxes, reports }
}

const commonest = (values: readonly number[]): number | undefined => {
  const counts = new Map<number, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  return [...counts.entries()].toSorted((one, two) => two[1] - one[1])[0]?.[0]
}

const fitted = (value: number, slide: { readonly h: number }) => (value * 1080) / slide.h

export const orgChart = {
  "org-rank-gap": (layers: readonly Layer[], slide: { readonly w: number; readonly h: number }) => {
    const { boxes, reports } = chartOf(layers)
    return [...reports].map(([manager, under]) => {
      const above = boxes.get(manager)!
      return fitted(Math.min(...under.map(({ y }) => y)) - (above.y + above.h), slide)
    })
  },
  "org-sibling-width-ratio": (layers: readonly Layer[]) => {
    const { reports } = chartOf(layers)
    return [...reports.values()]
      .filter((under) => under.length > 1)
      .map((under) => Math.min(...under.map(({ w }) => w)) / Math.max(...under.map(({ w }) => w)))
  },
  "org-node-name-size": (layers: readonly Layer[], slide: { readonly w: number; readonly h: number }) => {
    const size = commonest(chartOf(layers).posts.map(({ fontSize }) => fontSize))
    return size === undefined ? [] : [fitted(size, slide)]
  },
}
