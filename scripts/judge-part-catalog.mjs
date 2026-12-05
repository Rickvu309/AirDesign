import { packageBuild } from "./package-build.mjs"
import { panelSpecimenAtBaseWidth } from "./judge-panel-specimens.mjs"
import {
  avatarSpecimens,
  branchSpecimens,
  cardSpecimens,
  leaderLineSpecimens,
  bigNumberSpecimens,
  flowArrowSpecimens,
  lineSpecimens,
  milestoneSpecimens,
  nodeSpecimens,
  pointSpecimens,
  ruleSpecimens,
  statusMarkSpecimens,
  tableSpecimens,
  textCases,
  tickSpecimens,
  titledBoxSpecimens,
} from "./judge-part-specimens.mjs"
import { tileSpecimens } from "./judge-tile-specimens.mjs"

import { calloutSpecimens } from "./judge-callout-specimens.mjs"
import { chevronSpecimens } from "./judge-chevron-specimens.mjs"
import { cycleArcSpecimens } from "./judge-cycle-arc-specimens.mjs"
import { deltaSpecimens } from "./judge-delta-specimens.mjs"
import { quoteSpecimens } from "./judge-quote-specimens.mjs"
import { tierSpecimens } from "./judge-tier-specimens.mjs"
import { kickerSpecimens } from "./judge-kicker-specimens.mjs"
import { heatCellSpecimens } from "./judge-heat-cell-specimens.mjs"
import { setSpecimens } from "./judge-set-specimens.mjs"
import { operatorSpecimens } from "./judge-operator-specimens.mjs"
import { trackSpecimens } from "./judge-track-specimens.mjs"
import { codeMarkSpecimens, codeSnippetSpecimens } from "./judge-code-specimens.mjs"
import { keyValueSpecimens } from "./judge-key-value-specimens.mjs"

export { textCases }

export async function partCatalog(repo, wanted = []) {
  const { style, formats, variablesOf } = await packageBuild(repo, "@airdesign/taste")
  const {
    block: fitBlock,
    blockDefinitions,
    resolvedTree,
  } = await packageBuild(repo, "@airdesign/taste", "blocks/index.js")
  const { childrenOf: templateChildren, partNamesOf } = await packageBuild(repo, "@airdesign/taste", "block-tree.js")
  const { BlockPropertyError } = await packageBuild(repo, "@airdesign/taste", "block-props.js")
  const { kitFor, parts } = await packageBuild(repo, "@airdesign/taste", "parts/index.js")
  const { sampleOf, variantsOf } = await packageBuild(repo, "@airdesign/taste", "testing/samples.js")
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
    if (wanted.includes("value-axis") && block === "pareto") {
      draw(
        {
          causes: [
            ["Stock shortage", 840],
            ["Label reprint", 460],
            ["Carrier handoff", 200],
          ],
        },
        undefined,
        "Number text",
      )
      draw(
        {
          causes: [
            ["Stock shortage", 840_000_000],
            ["Label reprint", 460_000_000],
            ["Carrier handoff", 200_000_000],
          ],
        },
        undefined,
        "Long text",
      )
    }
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
  if (specimens.has("arrow")) {
    const kit = kitFor({ name: "part page" }, { theme, variables })
    const cases = [
      ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, label: "Routes to" })),
      { hard: "Long text", label: "Reads and writes orders [SQL]" },
      { hard: "Empty text", label: "" },
      { hard: "Number text", label: "1,248.75" },
    ]
    specimens.set(
      "arrow",
      cases.map(({ hard, label, emphasis = "default" }) => {
        const props = { from: "Source", to: "Target", label, emphasis, route: "straight" }
        return { hard, props, node: kit.part("arrow", props), empty: label === "" }
      }),
    )
  }
  if (specimens.has("flow-arrow")) {
    specimens.set("flow-arrow", flowArrowSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  if (specimens.has("chevron")) {
    specimens.set("chevron", chevronSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  if (specimens.has("cycle-arc")) {
    specimens.set("cycle-arc", cycleArcSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  if (specimens.has("bar")) {
    const kit = kitFor({ name: "part page" }, { theme, variables })
    specimens.set(
      "bar",
      ["default", "emphasised", "muted"].map((emphasis) => {
        const props = { emphasis }
        return { props, node: kit.part("bar", props) }
      }),
    )
  }
  if (specimens.has("line")) {
    specimens.set("line", lineSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  if (specimens.has("leader-line")) {
    specimens.set("leader-line", leaderLineSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  if (specimens.has("milestone")) {
    specimens.set("milestone", milestoneSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  if (specimens.has("branch")) {
    specimens.set("branch", branchSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  if (specimens.has("caption")) {
    const kit = kitFor({ name: "part page" }, { theme, variables })
    const samples = [
      ...["default", "emphasised", "muted"].map((emphasis) => ({ text: "Volume by region", emphasis })),
      ...textCases.map(([hard, text]) => ({ hard, text })),
    ]
    specimens.set(
      "caption",
      samples.flatMap(({ hard, ...sample }) =>
        ["compact", "regular", "body"].map((size) => {
          const props = { ...sample, size }
          return { props, hard, node: kit.part("caption", props) }
        }),
      ),
    )
  }
  if (specimens.has("kicker")) {
    specimens.set("kicker", kickerSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  if (specimens.has("value-label")) {
    const kit = kitFor({ name: "part page" }, { theme, variables })
    const cases = [
      ...["default", "emphasised", "muted"].map((emphasis) => ({ text: "+12.4 pts", emphasis })),
      { hard: "Long text", text: "£1,248.75 per household per year" },
      { hard: "Empty text", text: "" },
      { hard: "Number text", text: "1,248.75" },
    ]
    specimens.set(
      "value-label",
      cases.flatMap(({ hard, ...sample }) =>
        ["regular", "large", "headline"].map((size) => {
          const props = { ...sample, size, side: "none", align: "center", ink: "accent", figures: "tabular" }
          return { props, hard, node: kit.part("value-label", props) }
        }),
      ),
    )
  }
  if (specimens.has("list-item")) {
    const kit = kitFor({ name: "part page" }, { theme, variables })
    const samples = [
      ...["default", "emphasised", "muted"].map((emphasis) => ({ text: "Card payments\nEmail receipts", emphasis })),
      ...textCases.map(([hard, text]) => ({ hard, text, ...(hard === "Number text" ? { marker: "number" } : {}) })),
    ]
    specimens.set(
      "list-item",
      samples.flatMap(({ hard, ...sample }) =>
        ["caption", "small", "regular"].map((size) => {
          const props = { ...sample, size }
          return { props, hard, node: kit.part("list-item", props) }
        }),
      ),
    )
  }
  if (specimens.has("note")) {
    const kit = kitFor({ name: "part page" }, { theme, variables })
    const samples = [
      ...["default", "emphasised", "muted"].map((emphasis) => ({ text: "Priorities and pilot agreed", emphasis })),
      ...textCases.map(([hard, text]) => ({ hard, text })),
    ]
    specimens.set(
      "note",
      samples.flatMap(({ hard, ...sample }) =>
        ["small", "regular"].map((size) => {
          const props = { ...sample, size }
          return { props, hard, node: kit.part("note", props) }
        }),
      ),
    )
  }
  if (specimens.has("point")) {
    specimens.set("point", pointSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  if (specimens.has("big-number")) {
    specimens.set("big-number", bigNumberSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  if (specimens.has("marker-number")) {
    const kit = kitFor({ name: "part page" }, { theme, variables })
    const cases = [
      ...["default", "emphasised", "muted"].map((emphasis) => ({ number: 7, emphasis })),
      { hard: "Number text", number: 99, emphasis: "muted" },
    ]
    const treatments = [
      { treatment: "axis", size: "regular" },
      { treatment: "badge", size: "regular" },
      { treatment: "badge", size: "large" },
    ]
    specimens.set(
      "marker-number",
      cases.flatMap(({ hard, ...sample }) =>
        treatments.map((treatment) => {
          const props = { ...sample, ...treatment }
          return { hard, props, node: kit.part("marker-number", props) }
        }),
      ),
    )
  }
  if (specimens.has("tick")) {
    specimens.set("tick", tickSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  if (specimens.has("titled-box")) {
    specimens.set("titled-box", titledBoxSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  if (specimens.has("tag")) {
    const kit = kitFor({ name: "part page" }, { theme, variables })
    const samples = [
      { text: "Commercial" },
      { text: "Recommended", emphasis: "emphasised" },
      { text: "25% likely", emphasis: "muted" },
      { hard: "Long text", text: "Commercial operations review" },
      { hard: "Empty text", text: "" },
      { hard: "Number text", text: "1,248.75", emphasis: "emphasised" },
    ]
    specimens.set(
      "tag",
      samples.map(({ hard, ...props }) => ({ props, hard, node: kit.part("tag", props) })),
    )
  }
  if (specimens.has("node")) {
    specimens.set("node", nodeSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  if (specimens.has("card"))
    specimens.get("card").push(...cardSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  if (specimens.has("rule")) {
    specimens.set("rule", ruleSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  if (specimens.has("avatar")) {
    specimens.set(
      "avatar",
      avatarSpecimens(kitFor({ name: "part page" }, { theme, variables }), sampleOf("customer-quote")),
    )
  }
  if (specimens.has("status-mark")) {
    specimens.set("status-mark", statusMarkSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  if (specimens.has("delta")) {
    specimens.set("delta", deltaSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  if (specimens.has("track")) {
    specimens.set("track", trackSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  if (specimens.has("callout")) {
    specimens.set("callout", calloutSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  if (specimens.has("heat-cell")) {
    specimens.set("heat-cell", heatCellSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  if (specimens.has("operator")) {
    specimens.set("operator", operatorSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  if (specimens.has("quote")) {
    specimens.set("quote", quoteSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  for (const [name, examples] of [
    ["code-mark", codeMarkSpecimens],
    ["code-snippet", codeSnippetSpecimens],
  ]) {
    if (specimens.has(name)) specimens.set(name, examples(kitFor({ name: "part page" }, { theme, variables })))
  }
  if (specimens.has("key-value")) {
    specimens.set("key-value", keyValueSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  if (specimens.has("tier")) {
    specimens.set("tier", tierSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  for (const name of ["header-row", "cell"]) {
    if (specimens.has(name))
      specimens.set(name, tableSpecimens(kitFor({ name: "part page" }, { theme, variables }), name))
  }
  if (specimens.has("tile")) {
    specimens.set("tile", tileSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  if (specimens.has("set")) {
    specimens.set("set", setSpecimens(kitFor({ name: "part page" }, { theme, variables })))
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

export const widths = [376, 488, 710]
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
