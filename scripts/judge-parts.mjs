import { packageBuild } from "./package-build.mjs"

export async function partCatalog(repo) {
  const { style, formats, variablesOf } = await packageBuild(repo, "@airdesign/taste")
  const { blockDefinitions, resolvedTree } = await packageBuild(repo, "@airdesign/taste", "blocks/index.js")
  const { kitFor, parts } = await packageBuild(repo, "@airdesign/taste", "parts/index.js")
  const { sampleOf, variantsOf } = await packageBuild(repo, "@airdesign/taste", "testing/samples.js")
  const { textFromMarkdown } = await packageBuild(repo, "@airdesign/doom")
  const { theme } = style("consulting")
  const { size } = formats.find(({ name }) => name === "wide")
  const variables = variablesOf(theme, size)
  const usedBy = new Map()
  const examples = new Map()
  for (const [block, definition] of blockDefinitions) {
    const kit = kitFor(definition, {
      theme,
      variables,
      used(part, owner, props) {
        const users = usedBy.get(part) ?? new Set()
        users.add(block)
        usedBy.set(part, users)
        if (!examples.has(part)) examples.set(part, props)
      },
    })
    const sample = sampleOf(block)
    const variants = variantsOf(block).map((variant) => sampleOf(block, variant))
    for (const form of definition.forms)
      for (const props of [sample, ...variants, {}]) definition.build(props, kit, form)
  }
  const usage = [...usedBy]
    .map(([name, users]) => ({ name, count: users.size, blocks: [...users] }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
  return {
    usage,
    blocks: [...blockDefinitions.keys()],
    parts,
    examples,
    kitFor,
    resolvedTree,
    textFromMarkdown,
    theme,
    size,
    variables,
  }
}

const widths = [376, 488, 710]
const columns = [234, 627, 1132]
const sizeLabels = ["Small", "Default", "Large"]
const long = "Revenue grew across all regions in the second half"
const numeric = "1,248.75"
const padding = (t, r = t, b = t, l = r) => ({ t, r, b, l })

const box = (x, y, w, h) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" }
const absolute = (x, y, w, h) => ({ absolute: true, box: box(x, y, w, h), sizing: fixed })
const frame = (name, props, children) => ({ type: "frame", name, props, children })
const textKeys =
  /^(text|title|label|caption|body|detail|value|source|quote|term|definition|line|attribution|code|words|heading|message)$/i
const nestedTextKeys =
  /^(text|title|label|caption|body|detail|value|source|quote|term|definition|attribution|heading|message)$/i

function textChange(value, replacement) {
  if (Array.isArray(value)) return value.map((item, index) => (index === 0 ? textChange(item, replacement) : item))
  if (value === null || typeof value !== "object") return value
  return Object.fromEntries(
    Object.entries(value).map(([name, child]) => [
      name,
      nestedTextKeys.test(name) && typeof child === "string" ? replacement : textChange(child, replacement),
    ]),
  )
}

function caseProps({ props }, base, replacement, emphasis, sizeIndex) {
  const tested = { ...base, emphasis }
  const sizes = props.size?.options
  if (sizes) {
    const chosen = [
      sizes.includes("small") ? "small" : undefined,
      props.size.default,
      sizes.find((name) => ["large", "heading", "display"].includes(name)),
    ][sizeIndex]
    tested.size = chosen ?? props.size.default
  }
  for (const [name, property] of Object.entries(props)) {
    const value = tested[name] ?? property.default
    if (textKeys.test(name) && !property.options && typeof value === "string") {
      const words = replacement ?? (value === "" ? "Market outlook" : value)
      if (property.accepts(words)) tested[name] = words
    } else if (replacement !== undefined && value !== null && typeof value === "object") {
      const changed = textChange(value, replacement)
      if (property.accepts(changed)) tested[name] = changed
    }
  }
  return tested
}

function plotContent(example, kit, showScale) {
  const plot = { kind: "linear", min: 0, max: 100 }
  return {
    layout: { mode: "plot", x: plot, y: plot, padding: padding(16, 20, 20, showScale ? 12 : 48) },
    children: [
      ...(showScale
        ? [
            kit.part(
              "bar",
              { name: "Sample series 1", orientation: "vertical", emphasis: "muted" },
              { plot: { x: [28, 39], y: [0, 65] } },
            ),
            kit.part(
              "bar",
              { name: "Sample series 2", orientation: "vertical" },
              { plot: { x: [61, 72], y: [0, 42] } },
            ),
          ]
        : []),
      example,
    ],
  }
}

function scopedSamples(samples, scope, kit, width, height) {
  const names = new Set()
  const targets = new Set()
  const inspect = (sample) => {
    names.add(sample.name)
    const geometry = sample.props?.geometry
    if (geometry?.kind === "line") for (const end of [geometry.start, geometry.end]) if (end.node) targets.add(end.node)
    sample.children?.forEach(inspect)
  }
  samples.forEach(inspect)
  const point = (name, at) =>
    kit.part(
      "point",
      { name, emphasis: "muted" },
      absolute(28 + (at % 2) * (width - 84), 20 + (at % 2) * (height - 48), 12, 12),
    )
  const scoped = (name) => `${scope} ${name}`
  const rename = (sample) => {
    const geometry = sample.props?.geometry
    const endOf = (end) => (end.node ? { ...end, node: scoped(end.node) } : end)
    return {
      ...sample,
      name: scoped(sample.name),
      ...(geometry?.kind === "line"
        ? {
            props: {
              ...sample.props,
              geometry: {
                ...geometry,
                start: endOf(geometry.start),
                end: endOf(geometry.end),
              },
            },
          }
        : {}),
      ...(sample.children ? { children: sample.children.map(rename) } : {}),
    }
  }
  return [...[...targets].filter((name) => !names.has(name)).map(point), ...samples].map(rename)
}

const scaleSample = {
  side: "left",
  baseline: "default",
  gridlines: "nonzero",
  mark: "short",
  ticks: [
    { at: 100, text: "100" },
    { at: 50, text: "50" },
    { at: 0, text: "0" },
  ],
}

export function partPage(catalog, name, exampleProps) {
  const { parts, examples, kitFor, resolvedTree, textFromMarkdown, theme, size, variables } = catalog
  const part = parts.find((candidate) => candidate.name === name)
  if (!part) throw new Error(`Unknown part ${name}.`)
  const owner = { name: name === "swatch" ? "legend" : "Part samples" }
  const kit = kitFor(owner, { theme, variables })
  const emphases = part.variants.filter((variant) => part.props.emphasis.accepts(variant))
  const cases = [
    ...emphases.map((emphasis) => [emphasis[0].toUpperCase() + emphasis.slice(1), undefined, emphasis]),
    ["Long text", name === "value-axis" ? "Market demand (millions)" : long, "default"],
    ["Empty text", "", "default"],
    ["Number text", numeric, "default"],
  ]
  const base = name === "value-axis" ? scaleSample : (exampleProps ?? examples.get(name) ?? {})
  const neutral = { ...base }
  if (name === "label" || name === "header") Object.assign(neutral, { text: "Store sales", align: "left" })
  if (name === "time-axis") neutral.mode = "rail"
  if (name === "code-snippet") neutral.noteLine = null
  const label = (text, x, y, w, title = false) => ({
    type: "shape",
    name: text,
    props: {
      ...absolute(x, y, w, title ? 56 : 28),
      geometry: { kind: "rect" },
      text: textFromMarkdown(text, title ? "heading" : "label"),
    },
  })
  const weightOf = (replacement) =>
    part.group !== "text" ? 1 : replacement === long ? 2.6 : replacement === "" ? 0.6 : 1
  const unit = (size.h - 148) / cases.reduce((total, [, replacement]) => total + weightOf(replacement), 0)
  const children = [
    label("Part samples", 72, 32, 700, true),
    ...sizeLabels.map((caption, i) => ({
      ...label(caption, columns[i] + 12, 97, widths[i] - 12),
      name: `${caption} size`,
    })),
  ]
  let y = 127
  cases.forEach(([title, replacement, emphasis], row) => {
    const rowHeight = Math.floor(unit * weightOf(replacement))
    children.push(label(title, 72, y + 16, 158))
    children.push({
      type: "shape",
      name: `Row divider ${row + 1}`,
      props: {
        ...absolute(72, y, 1770, 1),
        geometry: { kind: "rect" },
        fills: [{ kind: "solid", color: { var: "text2" }, opacity: 0.28 }],
      },
    })
    widths.forEach((width, column) => {
      const props = caseProps(part, neutral, replacement, emphasis, column)
      if (name === "value-axis" && replacement !== undefined) {
        props.ticks = scaleSample.ticks.map((tick, i) => (i === 0 ? { ...tick, text: replacement } : tick))
      }
      const example = kit.part(name, props)
      const wantsPlot =
        name === "value-axis" ||
        example.props?.plot !== undefined ||
        (example.children ?? []).some(({ props }) => props?.plot !== undefined)
      const { layout, children: samples } = wantsPlot
        ? plotContent(example, kit, name === "value-axis")
        : {
            layout: { mode: "column", gap: 0, align: "center-left", padding: padding(0, 12) },
            children: [example],
          }
      const cell = `Cell ${row + 1}.${column + 1}`
      children.push(
        frame(
          cell,
          { ...absolute(columns[column], y + 9, width, rowHeight - 17), layout, clip: true },
          scopedSamples(samples, cell, kit, width, rowHeight - 17),
        ),
      )
    })
    y += rowHeight
  })
  return resolvedTree(
    "Part samples",
    frame(
      "Part samples",
      {
        box: box(0, 0, size.w, size.h),
        sizing: fixed,
      },
      children,
    ),
    { theme, size },
  )
}
