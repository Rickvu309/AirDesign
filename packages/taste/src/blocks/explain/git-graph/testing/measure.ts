import { isText, type Layer } from "../../../../testing/layers.js"

const slideFit = { w: 1920, h: 1080 }
const geistCapHeight = 0.71
type Slide = { readonly w: number; readonly h: number }

const fit = (slide: Slide) => Math.min(slideFit.w / slide.w, slideFit.h / slide.h)
const commits = (layers: readonly Layer[]) => layers.filter(({ name }) => name.startsWith("Commit: "))

export const gitGraph = {
  "git-graph-name-ink": (layers: readonly Layer[], slide: Slide) =>
    layers.flatMap((layer) =>
      layer.name.startsWith("Branch: ") && isText(layer) ? [layer.fontSize * geistCapHeight * fit(slide)] : [],
    ),
  "git-graph-same-track-gap": (layers: readonly Layer[], slide: Slide) => {
    const byId = new Map(layers.map((layer) => [layer.id, layer]))
    return layers.flatMap(({ name, ends }) => {
      if (ends === undefined || !name.startsWith("Parent: ")) return []
      const a = byId.get(ends[0])?.box
      const b = byId.get(ends[1])?.box
      if (a === undefined || b === undefined || a.y !== b.y) return []
      return [(Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w)) * fit(slide)]
    })
  },
  "git-graph-track-pitch": (layers: readonly Layer[], slide: Slide) => {
    const rows = [...new Set(commits(layers).map(({ box }) => box.y + box.h / 2))].sort((a, b) => a - b)
    return rows.slice(1).map((y, at) => (y - rows[at]!) * fit(slide))
  },
}
