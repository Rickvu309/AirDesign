import { packageBuild } from "./package-build.mjs"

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
      if (wanted.length) collect(frame, { specimens, calls, direct, partNamesOf, block, hard, raw: props, form })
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
  if (specimens.has("tick")) {
    specimens.set("tick", tickSpecimens(kitFor({ name: "part page" }, { theme, variables })))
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
  if (specimens.has("rule")) {
    specimens.set("rule", ruleSpecimens(kitFor({ name: "part page" }, { theme, variables })))
  }
  for (const name of ["header-row", "cell"]) {
    if (specimens.has(name))
      specimens.set(name, tableSpecimens(kitFor({ name: "part page" }, { theme, variables }), name))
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

function ruleSpecimens(kit) {
  const samples = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, text: "Delivery performance" })),
    { hard: "Long text", text: "Orders delivered on the promised day" },
    { hard: "Empty text", text: "" },
    { hard: "Number text", text: "1,248.75" },
  ]
  return samples.map(({ hard, text, emphasis = "default" }) => {
    const props = { emphasis }
    const empty = text === ""
    const node = kit.part("rule", props, {
      sizing: { w: "fill", h: "hug", minH: 36 },
      layout: { mode: "column", gap: 0, padding: { t: 14, r: 0, b: 0, l: 0 }, align: "top-left" },
      children: empty ? [] : [kit.part("caption", { text, ink: "inherit" })],
    })
    return { hard, props, node, empty }
  })
}

function pointSpecimens(kit) {
  const diameter = kit.number("{part.point.size}")
  const cases = [
    { fill: "ring" },
    { emphasis: "emphasised" },
    { emphasis: "muted" },
    { hard: "Long text", text: "Manual identity checks pending" },
    { hard: "Empty text", text: "" },
    { hard: "Number text", text: "1,248.75" },
  ]
  return cases.map(({ hard, ...sample }) => {
    const props = { ...sample, treatment: hard === undefined ? "dot" : "label" }
    return {
      props,
      hard,
      node: kit.part("point", props),
      empty: hard === "Empty text",
      diameter: sample.text ? undefined : diameter,
    }
  })
}

function nodeSpecimens(kit) {
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, text: "Take the order" })),
    ...textCases.map(([hard, text]) => ({ hard, text })),
  ]
  const sizes = [
    { size: "detail", w: 224, longW: 352 },
    { size: "small", w: 264, longW: 448 },
    { size: "regular", w: 336, longW: 620 },
  ]
  return cases.flatMap(({ hard, ...sample }) =>
    sizes.map(({ size, w, longW }) => {
      const long = hard === "Long text"
      const props = { ...sample, size, tone: long || sample.emphasis === "emphasised" ? "soft" : "quiet" }
      const box = { x: 0, y: 0, w: long ? longW : w, h: 0, rotation: 0, flipH: false, flipV: false }
      const node = kit.part("node", props, { box, sizing: { w: "fixed", h: "hug" } })
      return { props, hard, node }
    }),
  )
}

function tableSpecimens(kit, name) {
  const head = name === "header-row"
  const text = head ? "Segment" : "Enterprise"
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, text })),
    { hard: "Long text", text: "Delivery exceptions that prevent a booked slot" },
    { hard: "Empty text", text: "" },
    { hard: "Number text", text: "1,248.75" },
  ]
  return cases.map(({ hard, text, emphasis = "default" }) => {
    const numeric = hard === "Number text"
    const props = { emphasis, text }
    const word = kit.part("cell", {
      ...props,
      name: "Entry",
      role: head ? "head" : "body",
      align: numeric && name === "cell" ? "end" : "start",
    })
    const node =
      name === "cell"
        ? word
        : kit.part(
            name,
            { emphasis },
            {
              sizing: { w: "fill", h: "hug" },
              layout: {
                mode: "grid",
                columns: [{ fr: 1 }, "hug"],
                rows: ["hug"],
                gap: "{space.300}",
                padding: { t: "{space.100}", r: 0, b: "{space.150}", l: 0 },
              },
              children: [
                numeric
                  ? kit.part("cell", {
                      name: "Entry",
                      text: head ? "Revenue" : "Enterprise",
                      role: head ? "head" : "body",
                    })
                  : word,
                kit.part("cell", {
                  name: "Second entry",
                  text: numeric ? text : head ? "Region" : "Europe",
                  role: head ? "head" : "body",
                  align: "end",
                }),
              ],
            },
          )
    return { hard, props, node, empty: hard === "Empty text" }
  })
}

function tickSpecimens(kit) {
  const positions = [0, 25, 50, 75, 100]
  const percent = positions.map((at) => `${at}%`)
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, labels: percent })),
    { hard: "Long text", labels: ["", "", "1,248,750,001.75", "", ""] },
    { hard: "Empty text", labels: ["0%", "25%", "", "75%", "100%"] },
    { hard: "Number text", labels: ["0", "625", "1,250", "1,875", "2,500"] },
  ]
  return cases.map(({ hard, emphasis = "default", labels }) => ({
    hard,
    props: { emphasis },
    node: {
      type: "frame",
      name: "Tick scale",
      props: {
        box: { x: 0, y: 0, w: 580, h: 84, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        layout: {
          mode: "plot",
          x: { kind: "linear", min: 0, max: 100 },
          y: { kind: "linear", min: 0, max: 1 },
          padding: { t: 0, r: 24, b: 0, l: 24 },
        },
      },
      children: [
        kit.part("value-axis", { side: "bottom", at: 0, baseline: "default", ticks: [] }),
        ...positions.map((at, index) =>
          kit.part(
            "tick",
            {
              name: `Tick ${at}`,
              text: labels[index],
              side: "bottom",
              spacing: "close",
              mark: "long",
              emphasis: emphasis === "emphasised" && at !== 50 ? "muted" : emphasis,
            },
            { plot: { x: at, y: 0 } },
          ),
        ),
      ],
    },
  }))
}

export const textCases = [
  ["Long text", "Revenue grew across all regions in the second half", "1,248,750,001.75"],
  ["Empty text", ""],
  ["Number text", "1,248.75"],
]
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
