import explainValues from "../../packages/taste/files/variables/by-need/explain.json" with { type: "json" }
import showValues from "../../packages/taste/files/variables/by-need/show.json" with { type: "json" }
import { packageBuild } from "../../scripts/package-build.mjs"
import { widths } from "./judge-part-layouts.mjs"

export { widths }

export async function partCatalog(repo, wanted = []) {
  const { style, formats, variablesOf } = await packageBuild(repo, "@airdesign/taste")
  const {
    block: fitBlock,
    blockDefinitions,
    resolvedTree,
  } = await packageBuild(repo, "@airdesign/taste", "catalog/index.js")
  const { childrenOf: templateChildren, partNamesOf } = await packageBuild(repo, "@airdesign/taste", "block-tree.js")
  const { BlockPropertyError } = await packageBuild(repo, "@airdesign/taste", "block-props.js")
  const { kitFor, parts } = await packageBuild(repo, "@airdesign/taste", "parts/index.js")
  const { sampleOf, variantsOf } = await packageBuild(repo, "@airdesign/taste", "testing/samples.js")
  const { blockUses, partSamples, textCases } = await packageBuild(repo, "@airdesign/taste", "testing/index.js")
  const { childrenOf, doomFromTree, measureWith, solveLayout, textFromMarkdown } = await packageBuild(
    repo,
    "@airdesign/doom",
  )
  const { theme } = style("consulting")
  const { size } = formats.find(({ name }) => name === "wide")
  const variables = variablesOf(theme, size)
  const estimate = measureWith({})
  const resolved = new WeakMap()
  const measured = new WeakMap()
  const fits = new WeakMap()
  const drawing = ({ root, block }) => {
    if (!resolved.has(root)) resolved.set(root, resolvedTree(block, root, { theme, size }))
    return resolved.get(root)
  }
  const measure = (sample, column, width) => {
    const { root } = sample
    const tree = drawing(sample)
    const { box, sizing } = tree.props
    const available = variables["layout.region.body.w"]
    const room = width ?? specimenWidth(box.w, sizing.minW, available, column)
    const rooms = measured.get(root) ?? new Map()
    if (rooms.has(room)) return rooms.get(room)
    const sized = { ...tree, props: { ...tree.props, box: { ...box, w: room } } }
    const grown = doomFromTree({ theme, size, slides: [{ children: [sized] }] })
    const slide = grown.slides[0]
    const solved = solveLayout(grown.doom, slide, estimate)
    const boxes = new Map()
    const visit = (template, id, x, y) => {
      const placed = solved.get(id)
      if (!placed) return
      const left = x + placed.x
      const top = y + placed.y
      boxes.set(template, { ...placed, x: left, y: top })
      const nodes = childrenOf(grown.doom, id)
      templateChildren(template).forEach((child, index) => visit(child, nodes[index].id, left, top))
    }
    visit(root, childrenOf(grown.doom, slide)[0].id, 0, 0)
    rooms.set(room, boxes)
    measured.set(root, rooms)
    return boxes
  }
  const fit = (sample, column) => {
    const { root, block, raw, form } = sample
    const { box, sizing } = drawing(sample).props
    const largest = blockDefinitions.get(block).fills === "slide" ? size.w : variables["layout.region.body.w"]
    const smallest = Math.max(sizing.minW ?? 1, specimenWidth(box.w, sizing.minW, largest, column))
    const rooms = fits.get(root) ?? new Map()
    fits.set(root, rooms)
    for (const width of new Set([smallest, Math.max(smallest, box.w), largest])) {
      if (width > largest || width < smallest) continue
      if (!rooms.has(width)) {
        try {
          const grown = fitBlock(block, raw, { theme, size, room: { w: width } })
          const picked = grown.props.origin.form ?? blockDefinitions.get(block).forms[0]
          rooms.set(width, picked === form)
        } catch (error) {
          if (!(error instanceof BlockPropertyError)) throw error
          rooms.set(width, false)
        }
      }
      if (rooms.get(width)) return measure(sample, column, width)
    }
    return undefined
  }
  const usedBy = new Map()
  const specimens = new Map(wanted.map((name) => [name, []]))
  const panelSamples = new Map([...specimens].filter(([name]) => name === "panel"))
  const otherSamples = new Map([...specimens].filter(([name]) => name !== "panel"))
  for (const [block, definition] of blockDefinitions) {
    const calls = new Map()
    const direct = new WeakMap()
    let inventory = true
    const kit = kitFor(definition, {
      theme,
      variables,
      used(part, _owner, props) {
        if (inventory) {
          const users = usedBy.get(part) ?? new Set()
          users.add(block)
          usedBy.set(part, users)
        }
        if (specimens.has(part)) {
          const named = calls.get(part) ?? new Map()
          const name = props.name ?? ""
          const previous = named.get(name)
          if (previous === undefined || previous.emphasis === props.emphasis) named.set(name, props)
          else named.set(name, {})
          calls.set(part, named)
        }
      },
    })
    if (wanted.length) {
      const place = kit.part
      kit.part = (name, props, at) => {
        const node = place(name, props, at)
        direct.set(node, { name, props: props ?? {} })
        return node
      }
    }
    const draw = (props, form = definition.forms[0], hard) => {
      calls.clear()
      const { frame } = definition.build(props, kit, form)
      const source = { calls, direct, partNamesOf, block, hard, raw: props, form }
      if (otherSamples.size) collect(frame, { ...source, specimens: otherSamples })
      if (panelSamples.size)
        collect(panelSpecimenAtBaseWidth(block, frame, partNamesOf), { ...source, specimens: panelSamples })
    }
    const sample = sampleOf(block)
    const variants = variantsOf(block).map((variant) => sampleOf(block, variant))
    for (const form of definition.forms) for (const props of [sample, ...variants, {}]) draw(props, form)
    inventory = false
    if (wanted.includes("value-axis") && block === "pareto")
      for (const [hard, scale, values] of [
        [undefined, 1, [100, 35, 15]],
        ["Number text", 1, [840, 460, 200]],
        ["Long text", 1_000_000, [840, 460, 200]],
      ])
        draw(
          {
            causes: ["Stock shortage", "Label reprint", "Carrier handoff"].map((name, i) => [name, values[i] * scale]),
          },
          undefined,
          hard,
        )
    if (wanted.includes("value-axis") && block === "column")
      draw(
        {
          rows: [
            ["Q1", 65],
            ["Q2", 42],
          ],
          focus: "",
        },
        undefined,
        "Empty text",
      )
    if (!wanted.some((name) => usedBy.get(name)?.has(block))) continue
    for (const [title, replacement, figure = replacement] of textCases) {
      for (const props of blockTextChanges(definition.props, sample, replacement, figure)) {
        try {
          draw(props, undefined, title)
        } catch (error) {
          if (!(error instanceof BlockPropertyError)) throw error
        }
      }
    }
  }
  const usage = [...usedBy]
    .map(([name, users]) => ({ name, count: users.size, blocks: [...users] }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
  for (const [name, build] of Object.entries(partSamples)) {
    if (!specimens.has(name) || Object.hasOwn(blockUses, name)) continue
    const kit = kitFor({ name: "part page" }, { theme, variables })
    specimens.set(name, build(kit))
  }
  return {
    usage,
    blocks: [...blockDefinitions.keys()],
    parts,
    specimens,
    partNamesOf,
    resolvedTree,
    textFromMarkdown,
    theme,
    size,
    measure,
    fit,
  }
}

export function specimenWidth(natural, minimum, available, column) {
  const smallest = Math.min(natural, minimum ?? natural)
  const largest = Math.max(natural, Math.min(natural * 1.25, available))
  const limit = column === 2 ? largest : natural
  return Math.min(limit, Math.round((smallest * widths[column]) / widths[0]))
}

export const numberText = /^[−+\-]?[$€£]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?\s?(?:%|[kKmMbB])?$/
const textField =
  /^(text|title|subtitle|label|caption|body|detail|source|quote|term|definition|line|attribution|heading|message|note|name|summary|description)$/

function changedText(value, replacement, figure, field) {
  if (typeof value === "string") {
    const isFigure = field === "value" && numberText.test(value.trim())
    const next = isFigure ? figure : replacement
    return (isFigure || textField.test(field)) && value !== next ? [next] : []
  }
  if (Array.isArray(value)) {
    const [first, ...rest] = value
    return changedText(first, replacement, figure, field === "rows" ? "label" : field).map((next) => [next, ...rest])
  }
  if (value === null || typeof value !== "object") return []
  return Object.entries(value).flatMap(([key, each]) =>
    changedText(each, replacement, figure, key).map((next) => ({ ...value, [key]: next })),
  )
}

function* blockTextChanges(schema, sample, replacement, figure) {
  for (const [field, property] of Object.entries(schema)) {
    if (property.options) continue
    for (const value of changedText(sample[field] ?? property.default, replacement, figure, field))
      if (property.accepts(value)) yield { ...sample, [field]: value }
  }
}

function collect(root, { specimens, calls, direct, partNamesOf, block, hard, raw, form }) {
  const visit = (node, plot) => {
    for (const name of partNamesOf(node)) {
      const samples = specimens.get(name)
      if (!samples || (hard && name === "value-axis" && !["pareto", "column"].includes(block))) continue
      const call = direct.get(node)
      const named = calls.get(name)
      const props = call?.name === name ? call.props : (named?.get(node.name) ?? named?.get("") ?? {})
      samples.push({ node, props, plot, root, block, hard, raw, form })
    }
    const mode = node.props?.layout?.mode
    for (const child of node.children ?? []) visit(child, mode === "plot" ? node : plot)
  }
  visit(root)
}

const panelSpecimenWidths = {
  "{layout.region.apiExample.w}": showValues.base["layout.region.apiExample.w"],
  "{layout.region.codeBlock.w}": showValues.base["layout.region.codeBlock.w"],
  "{layout.region.participantFlow.w}": explainValues.base["layout.region.participantFlow.w"],
}

export function panelSpecimenAtBaseWidth(block, root, partNamesOf) {
  const width = panelSpecimenWidths[root.props.box.w]
  if (width === undefined) return root

  const specimen = (node) => {
    const names = partNamesOf(node)
    if (block === "code-block" && names.includes("panel")) {
      const inset = "{part.panel.inset}"
      const layout = { ...node.props.layout, padding: { t: inset, r: inset, b: inset, l: inset } }
      return { ...node, props: { ...node.props, layout } }
    }
    if (block === "api-example" && names.includes("code-snippet")) {
      const children = node.children.map((row) =>
        row.props.layout.gap === "{gap.group}"
          ? { ...row, props: { ...row.props, layout: { ...row.props.layout, gap: "{part.code-snippet.gap}" } } }
          : row,
      )
      return { ...node, children }
    }
    if (!node.children) return node
    const children = node.children.map(specimen)
    if (block === "participant-flow" && node.name === "Trial flow") {
      const layout = { ...node.props.layout, gap: "{space.150}", padding: { ...node.props.layout.padding, t: 0 } }
      return { ...node, props: { ...node.props, layout }, children }
    }
    return children.some((child, index) => child !== node.children[index]) ? { ...node, children } : node
  }
  return { ...specimen(root), props: { ...root.props, box: { ...root.props.box, w: width } } }
}
