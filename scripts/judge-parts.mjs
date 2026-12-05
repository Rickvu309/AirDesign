import { numberText, textCases, widths } from "./judge-part-catalog.mjs"

export { partCatalog, specimenWidth } from "./judge-part-catalog.mjs"

const sizes = ["Small", "Default", "Large"]
const bigNumberSizes = ["small", "medium", "regular"]
const columns = [234, 627, 1132]
const padding = (t, r = t, b = t, l = r) => ({ t, r, b, l })
const box = (x, y, w, h) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" }
const absolute = (x, y, w, h) => ({ absolute: true, box: box(x, y, w, h), sizing: fixed })
const frame = (name, props, children) => ({ type: "frame", name, props, children })
const titleOf = (name) => name[0].toUpperCase() + name.slice(1).replaceAll("-", " ")
const nested = function* (node) {
  yield node
  for (const child of node.children ?? []) yield* nested(child)
}
const wordsOf = (node) => [...nested(node)].flatMap(({ props }) => props?.text?.chars ?? [])
const picturesOf = (node) =>
  [...nested(node)].filter(({ props }) => props?.fills?.some(({ kind }) => kind === "image")).length
const hasPaint = (node) =>
  [...nested(node)].some(
    ({ props }) =>
      props?.fills?.length || props?.strokes?.length || props?.text?.chars?.trim() || props?.geometry?.kind === "icon",
  )
const letterCount = (text) => text.trim().length
const lineEnds = (props) =>
  props?.geometry?.kind === "line" ? [props.geometry.start, props.geometry.end].filter((end) => end.node) : []

function canShowOnPage({ props }) {
  const spans = props?.text?.spans
  return !spans?.length || props.fills?.length > 0 || spans.some(({ color }) => color?.var !== "background")
}

export function partCases(part, specimens) {
  const samples = specimens
    .filter(({ node }) => canShowOnPage(node))
    .map((sample) => {
      const words = wordsOf(sample.node)
      const longest = Math.max(0, ...words.map(letterCount))
      const prose = Math.max(0, ...words.map((text) => (text.match(/\p{L}/gu) ?? []).length))
      const emphasis = sample.props.emphasis ?? "default"
      const digits = Math.max(0, ...words.filter((text) => numberText.test(text.trim())).map(letterCount))
      const empty = sample.empty ?? (words.some((text) => text.trim() === "") || sample.props.ticks?.length === 0)
      return { ...sample, words, longest, prose, emphasis, digits, empty, pictures: picturesOf(sample.node) }
    })
  const ordinary = samples.filter(({ hard, node }) => hard === undefined && hasPaint(node))
  const curated = ["code-mark", "code-snippet"].includes(part.name)
  const hard = (title, matches) =>
    samples.filter((sample) =>
      curated ? sample.hard === title : (sample.hard === undefined || sample.hard === title) && matches(sample),
    )
  const isAxis = part.name === "value-axis"
  const definitions = [
    ...[...new Set(["default", ...part.variants])].map((emphasis) => [
      titleOf(emphasis),
      ordinary.filter((sample) => sample.emphasis === emphasis),
    ]),
    ["Long text", hard("Long text", ({ longest, digits }) => longest >= 28 || digits >= (isAxis ? 10 : 12))],
    ["Empty text", hard("Empty text", ({ empty }) => empty)],
    [
      "Number text",
      hard("Number text", (sample) =>
        part.name === "quote"
          ? sample.hard === "Number text"
          : sample.digits > 0 && (!isAxis || sample.props.side === undefined),
      ),
    ],
  ]
  return definitions.flatMap(([title, candidates]) => {
    const hardAxis = isAxis && textCases.some(([kind]) => kind === title)
    const cardExamples = part.name === "card" ? candidates.filter((sample) => sample.root === undefined) : []
    const preferred = cardExamples.length
      ? cardExamples
      : candidates.filter((sample) => !hardAxis || sample.hard === title)
    const emphasisRow = !textCases.some(([kind]) => kind === title)
    const content = (sample) =>
      (sample.words.length || isAxis || part.group === "container") && title !== "Empty text" && sample.longest === 0
        ? 2
        : part.group === "text" && emphasisRow && sample.digits
          ? 1
          : 0
    const rank = (sample) => [
      content(sample),
      isAxis && title === "Default" && (sample.block !== "pareto" || sample.props.side !== undefined) ? 1 : 0,
      -sample.pictures,
      title === "Number text" ? -Math.min(sample.digits, 12) : sample.words.length,
      title === "Long text" && !isAxis ? -Math.min(sample.prose, 35) : 0,
      Math.abs(sample.longest - (title === "Long text" ? 42 : 12)),
    ]
    const ranked = preferred.toSorted((a, b) => {
      const left = rank(a)
      const right = rank(b)
      const index = left.findIndex((score, index) => score !== right[index])
      return index < 0 ? 0 : left[index] - right[index]
    })
    return ranked.length ? [{ title, samples: ranked }] : []
  })
}

function scoped(sample, prefix) {
  const geometry = sample.props?.geometry
  const endOf = (end) => (end.node ? { ...end, node: prefix + end.node } : end)
  return {
    ...sample,
    name: prefix + sample.name,
    ...(geometry?.kind === "line"
      ? {
          props: { ...sample.props, geometry: { ...geometry, start: endOf(geometry.start), end: endOf(geometry.end) } },
        }
      : {}),
    ...(sample.children ? { children: sample.children.map((child) => scoped(child, prefix)) } : {}),
  }
}

function placed(node, { x, y, w, h, rotation, flipH, flipV }) {
  const { plot: _plot, graph: _graph, cell: _cell, ...props } = node.props ?? {}
  return { ...node, props: { ...props, ...absolute(x, y, w, h), box: { x, y, w, h, rotation, flipH, flipV } } }
}

function roomFor(sample, measure, column) {
  const { node } = sample
  const props = node.props ?? {}
  const painted = props.geometry?.kind !== "line" && (props.fills?.length || props.strokes?.length)
  let boxes = measure(sample, column)
  if (!painted) return boxes
  for (let next = column + 1; next < widths.length; next += 1) {
    const placed = boxes?.get(node)
    if (!placed || (placed.w >= 1 && placed.h >= 1)) break
    boxes = measure(sample, next)
  }
  return boxes
}

function anchorsOf(root, target, names, boxes) {
  const context = new Set()
  const pictures = new Map()
  const visit = (node, parents) => {
    if (names.has(node.name) && boxes.has(node)) {
      const parent = parents.at(-1)
      const paper = parent?.children.find(
        (sibling) =>
          sibling !== node && sibling.props?.fills?.some(({ kind }) => kind === "image") && boxes.has(sibling),
      )
      if (paper && !node.props?.fills?.length) pictures.set(node, paper)
      const enclosing = parents.findLast(
        (ancestor) => boxes.has(ancestor) && ancestor.props?.fills?.length && ![...nested(ancestor)].includes(target),
      )
      context.add(hasPaint(node) ? node : (enclosing ?? node))
    }
    for (const child of node.children ?? []) visit(child, [...parents, node])
  }
  visit(root, [])
  const nodes = [...context].filter(
    (node) => ![...context].some((other) => node !== other && [...nested(other)].includes(node)),
  )
  return { nodes, pictures }
}

function pictureBehind(anchor, picture, boxes, x, y) {
  const outline = boxes.get(anchor)
  const image = boxes.get(picture)
  return frame(
    `${anchor.name} picture context`,
    { ...absolute(outline.x - x, outline.y - y, outline.w, outline.h), clip: true },
    [
      placed(
        { ...picture, name: `${anchor.name} backing picture` },
        { ...image, x: image.x - outline.x, y: image.y - outline.y },
      ),
    ],
  )
}

function pointOnGuide(node, diameter, width, height) {
  const x = width / 2
  const y = height / 2
  const reach = 96
  const radius = diameter / 2
  const guide = {
    geometry: { kind: "rect" },
    fills: [{ kind: "solid", color: { var: "text2" }, opacity: 0.28 }],
  }
  return {
    width,
    height,
    children: [
      { type: "shape", name: "Guide left", props: { ...absolute(x - reach, y - 1, reach - radius, 2), ...guide } },
      { type: "shape", name: "Guide right", props: { ...absolute(x + radius, y - 1, reach - radius, 2), ...guide } },
      placed(node, box(x - radius, y - radius, diameter, diameter)),
    ],
  }
}

function contents(name, sample, catalog, column, width, height, checkFit = true) {
  const { node, plot, root } = sample
  const columnLayout = { mode: "column", gap: 0, align: "center-center", padding: padding(0, 12) }
  if ((name === "arrow" || name === "flow-arrow") && root === undefined) {
    const span = [332, 392, 560][column]
    const center = (height - 24) / 2
    const offset = sample.props.route === "elbow" ? 24 : 0
    const end = (name, x, y) => ({
      type: "shape",
      name,
      props: {
        ...absolute(x, y, 16, 24),
        geometry: { kind: "rect" },
        fills: [{ kind: "solid", color: { var: "background2" } }],
      },
    })
    return {
      width,
      height,
      children: [
        end(sample.props.from, (width - span) / 2 - 16, center + offset),
        end(sample.props.to, (width + span) / 2, center - offset),
        node,
      ],
    }
  }
  if (name === "bar" || name === "line") {
    const dimensions =
      name === "bar"
        ? [
            [168, 16],
            [252, 24],
            [360, 32],
          ]
        : [
            [240, 80],
            [336, 112],
            [504, 168],
          ]
    const [w, h] = dimensions[column]
    const x = (width - w) / 2
    const y = (height - h) / 2
    return { width, height, children: [placed(node, box(x, y, w, h))] }
  }
  if (name === "point" && sample.diameter !== undefined)
    return pointOnGuide(node, sample.diameter * [0.75, 1, 1.5][column], width, height)
  if (name === "source-line")
    return { width, height, layout: { ...columnLayout, padding: padding(0) }, children: [node] }
  if (name === "cell") return { width, height, layout: { ...columnLayout, padding: padding(0, 32) }, children: [node] }
  if (name === "rule" && root === undefined)
    return {
      width,
      height,
      layout: { ...columnLayout, padding: padding(28, 12), align: "top-left" },
      children: [node],
    }
  if (name === "quote")
    return { width, height, layout: { ...columnLayout, padding: padding(10, 16), align: "top-left" }, children: [node] }
  if (name === "key-value")
    return { width, height, layout: { ...columnLayout, align: "center-left" }, children: [node] }
  if (name === "kicker")
    return {
      width,
      height,
      layout: { ...columnLayout, padding: padding(6, 12, 0), align: "top-left" },
      children: [node],
    }
  if (root === undefined) return { width, height, layout: columnLayout, children: [node] }
  const boxes = roomFor(sample, (checkFit && catalog.fit) || catalog.measure, column)
  if (!boxes) return undefined
  const drawn = boxes.get(node)
  if (plot && (drawn === undefined || name === "value-axis")) {
    const containsBars = plot.children.some((child) => catalog.partNamesOf(child).includes("bar"))
    const marks = new Set(containsBars ? ["bar", "whisker"] : ["area", "line", "range-bar", "whisker", "point"])
    const children =
      name === "value-axis"
        ? plot.children.filter((child) => child === node || catalog.partNamesOf(child).some((part) => marks.has(part)))
        : [node]
    const plotWidth = name === "value-axis" ? width : (boxes.get(plot)?.w ?? width)
    return { width: plotWidth, height, layout: plot.props.layout, children }
  }
  const family = [...nested(node)]
  const joined = new Set(family.flatMap(({ props }) => lineEnds(props).map((end) => end.node)))
  for (const child of family) joined.delete(child.name)
  const anchors = joined.size ? anchorsOf(root, node, joined, boxes) : { nodes: [], pictures: new Map() }
  const others = anchors.nodes
  const nodes = [...others, node]
  if (drawn === undefined) return { width, height, layout: columnLayout, children: [node] }
  const area = nodes.map((part) => boxes.get(part))
  const x = Math.min(...area.map((box) => box.x))
  const y = Math.min(...area.map((box) => box.y))
  const right = Math.max(...area.map((box) => box.x + box.w))
  const bottom = Math.max(...area.map((box) => box.y + box.h))
  return {
    width: Math.max(1, right - x),
    height: Math.max(1, bottom - y),
    children: [
      ...[...anchors.pictures].map(([anchor, picture]) => pictureBehind(anchor, picture, boxes, x, y)),
      ...nodes.map((part, index) => placed(part, { ...area[index], x: area[index].x - x, y: area[index].y - y })),
    ],
  }
}

function sampleFor(part, catalog, samples, height) {
  const [first] = samples
  if (!first.root || part.name === "value-axis" || (first.node.type !== "frame" && part.group !== "connector"))
    return first
  const scale = (sample) => {
    const drawing = contents(part.name, sample, catalog, 0, widths[0], height, false)
    return Math.min(1, (widths[0] - 12) / drawing.width, (height - 12) / drawing.height)
  }
  let best = first
  let score = scale(first)
  const tried = new Set([first.block])
  for (const sample of samples.slice(1)) {
    if (score >= 0.7 || tried.size >= 12) break
    if (tried.has(sample.block) || sample.pictures !== first.pictures) continue
    tried.add(sample.block)
    const next = scale(sample)
    if (next > score) {
      best = sample
      score = next
    }
  }
  return best
}

const treatmentFor = ({ name, props }, samples, base, column) => {
  if (name === "big-number") return samples.find((sample) => sample.props.size === bigNumberSizes[column]) ?? base
  if (
    [
      "callout",
      "chevron",
      "code-snippet",
      "cycle-arc",
      "delta",
      "heat-cell",
      "kicker",
      "milestone",
      "set",
      "tier",
      "tile",
      "track",
    ].includes(name)
  )
    return samples.find((sample) => sample.column === column) ?? base
  if (name === "marker-number") {
    const treatment = column === 0 ? "axis" : "badge"
    const size = column === 2 ? "large" : "regular"
    return samples.find((sample) => sample.props.treatment === treatment && sample.props.size === size) ?? base
  }
  const size = props?.size
  if (!size?.options) return base
  const treatments =
    name === "caption"
      ? [["compact"], ["regular"], ["body"]][column]
      : name === "node"
        ? [["detail"], ["small"], ["regular"]][column]
        : name === "list-item" || name === "titled-box"
          ? [["caption"], ["small"], ["regular"]][column]
          : name === "note"
            ? [["small"], ["regular"], ["regular"]][column]
            : name === "value-label" && size.options.includes("headline")
              ? [["regular"], ["large"], ["headline"]][column]
              : [["small", "caption", "minor"], [size.default], ["large", "heading", "display"]][column]
  const available = samples.filter((sample) => sample.pictures === base.pictures && sample.emphasis === base.emphasis)
  for (const treatment of treatments) {
    if (!size.options.includes(treatment)) continue
    const found = available.find((sample) => (sample.props.size ?? size.default) === treatment)
    if (found) return found
  }
  return base
}

function fittedSpecimen(part, catalog, samples, base, column, width, height) {
  const treatment = treatmentFor(part, samples, base, column)
  for (const sample of new Set([treatment, base, ...samples])) {
    const drawing = contents(part.name, sample, catalog, column, width, height)
    if (drawing) return drawing
  }
  return undefined
}

export function partPage(catalog, name) {
  const { parts, specimens, resolvedTree, textFromMarkdown, theme, size } = catalog
  const part = parts.find((candidate) => candidate.name === name)
  if (!part) throw new Error(`Unknown part ${name}.`)
  const title = titleOf(name)
  const cases = partCases(part, specimens.get(name) ?? [])
  const pageSizes =
    name === "list-item" || name === "titled-box"
      ? ["Caption", "Small", "Regular"]
      : name === "delta" || name === "note"
        ? ["Small", "Regular", "Regular (wide)"]
        : name === "marker-number"
          ? ["Plain number", "Regular badge", "Large badge"]
          : name === "big-number"
            ? bigNumberSizes.map(titleOf)
            : name === "key-value"
              ? ["Narrow", "Default", "Wide"]
              : name === "kicker"
                ? ["Small headline", "Section headline", "Display headline"]
                : sizes
  const equalColumns = ["caption", "tag", "milestone", "status-mark", "heat-cell"].includes(name)
  const pageColumns = equalColumns ? [234, 772, 1310] : columns
  const pageWidths = equalColumns ? [488, 488, 488] : name === "note" ? [320, 416, 620] : widths
  const leftHeadings = name === "key-value" || name === "kicker"
  if (!cases.length) throw new Error(`No block samples for ${name}.`)
  const label = (text, x, y, w, style, align = "left") => {
    const words = textFromMarkdown(text, style)
    return {
      type: "shape",
      name: text,
      props: {
        ...absolute(x, y, w, style === "heading" ? 56 : 28),
        geometry: { kind: "rect" },
        text: { ...words, paras: words.paras.map((para) => ({ ...para, align })) },
      },
    }
  }
  const children = [
    label(title, 72, 32, 700, "heading"),
    ...pageSizes.map((caption, index) => ({
      ...label(
        caption,
        pageColumns[index] + (leftHeadings ? 12 : 0),
        97,
        pageWidths[index] - (name === "kicker" ? 12 : 0),
        "label",
        leftHeadings ? "left" : "center",
      ),
      name: `${caption} size`,
    })),
  ]
  const compactEmptyRow = name === "big-number" && cases.length > 1 && cases.some(({ title }) => title === "Empty text")
  const emptyHeight = 64
  const longExtra = name === "quote" ? 56 : 0
  const heightFor = (count, caption) => {
    if (compactEmptyRow)
      return caption === "Empty text" ? emptyHeight : Math.floor((size.h - 150 - emptyHeight) / (count - 1))
    return Math.floor((size.h - 150 - longExtra) / count) + (caption === "Long text" ? longExtra : 0)
  }
  const rows = cases.flatMap(({ title, samples }) => {
    const allowance = heightFor(cases.length, title) - 17
    const base = sampleFor(part, catalog, samples, allowance)
    const examples = pageWidths.map((width, column) =>
      fittedSpecimen(part, catalog, samples, base, column, width, allowance),
    )
    return examples.every(Boolean) ? [{ title, examples }] : []
  })
  if (!rows.length) throw new Error(`No block samples fit for ${name}.`)
  let y = 127
  for (const [row, { title: caption, examples }] of rows.entries()) {
    const rowCaption =
      caption === "Empty text"
        ? ({ operator: "Figures only", quote: "Empty name", "key-value": "No key role" }[name] ?? caption)
        : caption
    children.push(label(rowCaption, 72, y + 16, 158, "label"))
    children.push({
      type: "shape",
      name: `Row divider ${row + 1}`,
      props: {
        ...absolute(72, y, 1770, 1),
        geometry: { kind: "rect" },
        fills: [{ kind: "solid", color: { var: "text2" }, opacity: 0.28 }],
      },
    })
    const band = heightFor(rows.length, caption)
    const height = band - 17
    examples.forEach((sample, column) => {
      const width = pageWidths[column]
      const cell = `Cell ${row + 1}.${column + 1}`
      children.push(
        frame(cell, { ...absolute(pageColumns[column], y + 9, width, height), clip: true }, [
          frame(
            `Specimen ${row + 1}.${column + 1}`,
            { ...absolute(0, 0, sample.width, sample.height), ...(sample.layout ? { layout: sample.layout } : {}) },
            sample.children.map((child) => scoped(child, `${cell} `)),
          ),
        ]),
      )
    })
    y += band
  }
  return resolvedTree(title, frame(title, { box: box(0, 0, size.w, size.h), sizing: fixed }, children), { theme, size })
}
