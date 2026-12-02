import { isText, type Layer, type TextLayer } from "../layers.js"
import type { MeasureOf } from "./index.js"
import { itemsOf } from "./marks.js"
import { categoryBoxes, seriesMarks } from "./series-marks.js"

const right = ({ x, w }: Layer["box"]) => x + w
const bottom = ({ y, h }: Layer["box"]) => y + h
const centre = ({ x, w }: Layer["box"]) => x + w / 2
const middle = ({ y, h }: Layer["box"]) => y + h / 2
const sizes = (layers: readonly TextLayer[]) => layers.map(({ fontSize }) => fontSize)

const numeric = (layer: TextLayer) => /^\s*[($€£+−-]*\d/u.test(layer.chars)
const ticks = (layers: readonly Layer[]) =>
  layers.filter(isText).filter((layer) => numeric(layer) && /\btick \d+$/iu.test(layer.name))
const cells = (layers: readonly Layer[]) => layers.filter(isText).filter(numeric)
const titles = (layers: readonly Layer[]) =>
  layers.filter(isText).filter(({ name }) => /^(Title|Header|Heading)$/.test(name))
const sources = (layers: readonly Layer[]) => layers.filter(isText).filter(({ chars }) => chars.startsWith("Source: "))
const items = (layers: readonly Layer[]) => layers.filter(isText).flatMap(({ listEntries }) => listEntries)

function groupsOf<Item, Key>(items: readonly Item[], keyOf: (item: Item) => Key) {
  const groups = new Map<Key, Item[]>()
  for (const item of items) {
    const key = keyOf(item)
    const group = groups.get(key)
    if (group === undefined) groups.set(key, [item])
    else group.push(item)
  }
  return [...groups.values()]
}

function pitches(items: readonly TextLayer[], project: (box: Layer["box"]) => number) {
  const sorted = items.toSorted((a, b) => project(a.box) - project(b.box))
  return sorted.slice(1).map((next, i) => (project(next.box) - project(sorted[i]!.box)) / sorted[i]!.fontSize)
}

function gaps(layers: readonly Layer[], measure: (label: TextLayer, mark: Layer) => number | undefined) {
  const marks = [...itemsOf(layers, "Bar"), ...itemsOf(layers, "Column")]
  return layers.filter(isText).flatMap((label) => {
    const key = /^(Name|Value): (.+)$/.exec(label.name)?.[2]
    if (key === undefined) return []
    return marks
      .filter(({ name, parent }) => parent === label.parent && /^(Bar|Column): (.+)$/.exec(name)?.[2] === key)
      .flatMap((mark) => {
        const gap = measure(label, mark)
        return gap === undefined ? [] : [gap / label.lineHeight]
      })
  })
}

function legendEntries(layers: readonly Layer[]) {
  const parents = new Map(layers.map((layer) => [layer.id, layer]))
  return layers.filter(isText).flatMap((label) => {
    const parent = parents.get(label.parent ?? "")
    if (parent === undefined || parents.get(parent.parent ?? "")?.name !== "Key") return []
    const mark = layers.find((layer) => layer.parent === parent.id && !isText(layer) && layer.shape !== undefined)
    return mark === undefined ? [] : [{ mark, label }]
  })
}

const boxNodes = (layers: readonly Layer[]) =>
  layers.filter(isText).filter(({ filled, shape }) => filled && shape === "rect")
const tags = (layers: readonly Layer[]) => boxNodes(layers).filter(({ name }) => /^Tag(?:: |$)/.test(name))

function labelShare(select: (layers: readonly Layer[]) => readonly TextLayer[], axis: "w" | "h"): MeasureOf {
  return (layers) => select(layers).map(({ ink, box }) => ink[axis] / box[axis])
}

function categoryGaps(layers: readonly Layer[]) {
  const names = itemsOf(layers, "Name").filter(isText)
  const segments = seriesMarks(layers)
  if (segments.length === 0)
    return gaps(layers, (label, mark) =>
      label.name.startsWith("Name: ") && mark.name.startsWith("Bar: ") ? mark.box.x - label.right : undefined,
    )
  const boxes = categoryBoxes(segments, names)
  return names.flatMap((label) => {
    const cluster = boxes.get(label.name)
    return cluster === undefined ? [] : [(cluster.x - label.right) / label.lineHeight]
  })
}

export const partMeasures = {
  axis: {
    "tick-size": (layers) => sizes(ticks(layers)),
    "tick-pitch": (layers) => {
      const axes = groupsOf(ticks(layers), ({ parent, name }) => `${parent ?? ""}/${name.replace(/\d+$/, "")}`)
      return axes.flatMap((axis) => {
        const xs = axis.map(({ box }) => centre(box))
        const ys = axis.map(({ box }) => middle(box))
        const vertical = Math.max(...ys) - Math.min(...ys) > Math.max(...xs) - Math.min(...xs)
        return pitches(axis, vertical ? middle : centre)
      })
    },
  },
  cell: {
    "type-size": (layers) => sizes(cells(layers)),
    "row-pitch": (layers) => {
      const columns = groupsOf(cells(layers), ({ box }) => box.x)
      return columns.flatMap((column) => pitches(column, middle))
    },
  },
  header: {
    "type-size": (layers) => sizes(titles(layers)),
    "width-share": (layers, slide) => titles(layers).map(({ ink }) => ink.w / slide.w),
  },
  label: {
    "type-size": (layers) => sizes(itemsOf(layers, "Name").filter(isText)),
    "mark-gap": categoryGaps,
  },
  legend: {
    "type-size": (layers) => sizes(legendEntries(layers).map(({ label }) => label)),
    "swatch-gap": (layers) =>
      legendEntries(layers).map(({ mark, label }) => (label.ink.x - right(mark.box)) / label.lineHeight),
  },
  "list-item": {
    "type-size": (layers) => items(layers).map(({ fontSize }) => fontSize),
    "entry-pitch": (layers) =>
      layers
        .filter(isText)
        .flatMap(({ listEntries }) =>
          groupsOf(listEntries, ({ indent }) => indent).flatMap((entries) =>
            entries.slice(1).map(({ top }, i) => (top - entries[i]!.top) / entries[i]!.fontSize),
          ),
        ),
  },
  node: {
    "label-width-share": labelShare(boxNodes, "w"),
    "label-height-share": labelShare(boxNodes, "h"),
  },
  "source-line": {
    "type-size": (layers) => sizes(sources(layers)),
    "bottom-inset": (layers, slide) => sources(layers).map(({ ink }) => (slide.h - bottom(ink)) / slide.h),
  },
  tag: {
    "label-width-share": labelShare(tags, "w"),
    "label-height-share": labelShare(tags, "h"),
  },
  "value-label": {
    "type-size": (layers) => sizes(itemsOf(layers, "Value").filter(isText)),
    "end-gap": (layers) =>
      gaps(layers, (label, mark) => {
        if (!label.name.startsWith("Value: ") || !numeric(label) || /^\s*[-−(]/u.test(label.chars)) return undefined
        return mark.name.startsWith("Column: ") ? mark.box.y - bottom(label.ink) : label.ink.x - right(mark.box)
      }),
  },
} satisfies Readonly<Record<string, Readonly<Record<string, MeasureOf>>>>
