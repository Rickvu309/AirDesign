export const textCases = [
  ["Long text", "Revenue grew across all regions in the second half", "1,248,750,001.75"],
  ["Empty text", ""],
  ["Number text", "1,248.75"],
]

export function bigNumberSpecimens(kit) {
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, text: "−38.4%" })),
    { hard: "Long text", text: "12,480,001.75" },
    { hard: "Empty text", text: "" },
    { hard: "Number text", text: "$1,248.75" },
  ]
  return cases.flatMap(({ hard, ...sample }) =>
    ["small", "medium", "regular"].map((size) => {
      const props = { ...sample, size, align: "center" }
      return { hard, props, node: kit.part("big-number", props) }
    }),
  )
}

export function lineSpecimens(kit) {
  const points = [
    [0, 0.82],
    [0.23, 1],
    [0.5, 0.44],
    [0.72, 0.56],
    [1, 0],
  ]
  return ["default", "emphasised", "muted"].map((emphasis) => {
    const props = { emphasis, points, on: emphasis === "default" ? "columns" : "page" }
    return { props, node: kit.part("line", props) }
  })
}

export function leaderLineSpecimens(kit) {
  const axis = { kind: "linear", min: 0, max: 1 }
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, text: "Delivery exception" })),
    { hard: "Long text", text: "Orders awaiting a manual address check" },
    { hard: "Empty text", text: "" },
    { hard: "Number text", text: "1,248.75" },
  ]
  return cases.map(({ hard, text, emphasis = "default" }) => {
    const props = { from: "Anchor", to: "Annotation", toSite: "l", start: "dot", emphasis }
    return {
      hard,
      props,
      empty: text === "",
      node: {
        type: "frame",
        name: "Leader and annotation",
        props: {
          box: { x: 0, y: 0, w: 0, h: 104, rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fill", h: "fixed" },
          layout: { mode: "plot", x: axis, y: axis, padding: { t: 0, r: 0, b: 0, l: 0 } },
        },
        children: [
          {
            type: "frame",
            name: props.from,
            props: {
              box: { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false },
              sizing: { w: "fixed", h: "fixed" },
              plot: { x: 0.02, y: 0.5 },
            },
            children: [],
          },
          kit.part(
            "label",
            { name: props.to, text, emphasis, side: "right", size: "small", figures: "tabular" },
            { plot: { x: [0.26, 1], y: 0.5 } },
          ),
          kit.part("leader-line", props),
        ],
      },
    }
  })
}

export function titledBoxSpecimens(kit) {
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({
      emphasis,
      title: "Delivery performance",
      text: "Orders arrive on time.",
    })),
    { hard: "Long text", title: "Delivery times across regions", text: "Orders arrive on time." },
    { hard: "Empty text", title: "Delivery performance", text: "" },
    { hard: "Number text", title: "98.6%", text: "Orders arrive on time." },
  ]
  const sizes = [
    { size: "caption", w: 320 },
    { size: "small", w: 408 },
    { size: "regular", w: 570 },
  ]
  return cases.flatMap(({ hard, emphasis = "default", title, text }) =>
    sizes.map(({ size, w }) => {
      const props = { emphasis, title, size, spacing: "compact", treatment: "strip" }
      const node = kit.part("titled-box", props, {
        box: { x: 0, y: 0, w, h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        children: text === "" ? [] : [kit.part("caption", { text, size: "compact", ink: "inherit" })],
      })
      return { hard, props, node, empty: text === "" }
    }),
  )
}

const branchBox = (x, y, w, h) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const branchFixed = { w: "fixed", h: "fixed" }
const branchChip = { w: 108, h: 64 }
const branchColumns = [
  { span: 228, wrap: true },
  { span: 240, wrap: true },
  { span: 388, wrap: false },
]

function branchLabelGap(node) {
  const text = node.props?.text
  if (typeof text !== "object" || text.chars === "") return node
  return { ...node, props: { ...node.props, text: { ...text, padding: { t: 0, r: 16, b: 0, l: 16 } } } }
}

export function branchSpecimens(kit) {
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, label: "Approved" })),
    { hard: "Long text", label: "Await address approval by QA" },
    { hard: "Empty text", label: "", route: "elbow" },
    {
      hard: "Number text",
      label: "1,248.75",
      weight: "cardinality",
      dash: "dash",
      fromCardinality: "exactly-one",
      toCardinality: "zero-or-many",
    },
  ]
  return cases.flatMap(({ hard, route = "straight", label, ...sample }) =>
    branchColumns.map(({ span, wrap }, column) => {
      const cardinality = sample.weight === "cardinality"
      const from = cardinality ? "Cart" : "Plan"
      const to = cardinality ? "Item" : "Ship"
      const written = hard === "Long text" && wrap ? "Await address\napproval by QA" : label
      const props = { from, to, route, ...sample, label: written }
      const elbow = route === "elbow"
      const height = elbow ? 136 : 104
      const fromY = elbow ? 64 : (height - branchChip.h) / 2
      const toY = elbow ? 8 : fromY
      const endpoint = (name, x, y) =>
        kit.part(
          "node",
          { name, text: name, size: "detail", inset: "default", align: "center" },
          { absolute: true, box: branchBox(x, y, branchChip.w, branchChip.h), sizing: branchFixed },
        )
      return {
        hard,
        column,
        props,
        empty: written === "",
        node: {
          type: "frame",
          name: "Branch and endpoints",
          props: {
            box: branchBox(0, 0, branchChip.w * 2 + span, height),
            sizing: branchFixed,
          },
          children: [
            endpoint(from, 0, fromY),
            endpoint(to, branchChip.w + span, toY),
            branchLabelGap(kit.part("branch", props)),
          ],
        },
      }
    }),
  )
}

export function avatarSpecimens(kit, { person, picture }) {
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, person })),
    { hard: "Long text", person: "Alexandria Morgan Montgomery" },
    { hard: "Empty text", person, appearance: "person" },
    { hard: "Number text", person: "1,248.75" },
  ]
  return cases.flatMap(({ hard, emphasis = "default", person, appearance = "initials" }) =>
    ["small", "medium", "large"].map((size) => {
      const props = { emphasis, person, size }
      const avatar = kit.part("avatar", { ...props, appearance, name: "Fallback" })
      if (hard === "Empty text") return { hard, props, node: avatar, empty: true }
      const example =
        hard === undefined
          ? kit.part("avatar", { ...props, picture, name: "Photo" })
          : kit.part("caption", { name: "Input", text: person, size: "compact" }, { sizing: { w: "hug", h: "hug" } })
      return {
        hard,
        props,
        node: {
          type: "frame",
          name: "Avatar comparison",
          props: {
            sizing: { w: "hug", h: "hug" },
            layout: {
              mode: "row",
              gap: 24,
              padding: { t: 0, r: 0, b: 0, l: 0 },
              align: "center-center",
            },
          },
          children: hard === undefined ? [example, avatar] : [avatar, example],
        },
      }
    }),
  )
}

export function statusMarkSpecimens(kit) {
  const signals = [
    ["positive", "On track"],
    ["caution", "At risk"],
    ["negative", "Behind"],
    ["neutral", "Pending"],
  ]
  const answers = [
    ["positive", "Yes"],
    ["caution", "Partly"],
    ["negative", "No"],
  ]
  const steps = [
    ["done", "Done"],
    ["current", "Current"],
    ["later", "Next"],
  ]
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, treatment: "signal", entries: signals })),
    { hard: "Long text", treatment: "signal", entries: [["caution", "Orders awaiting a manual address check"]] },
    { hard: "Empty text", treatment: "rating-glyph", entries: answers.map(([state]) => [state, ""]) },
    { hard: "Number text", treatment: "step-number", entries: steps },
  ]
  const padding = { t: 0, r: 0, b: 0, l: 0 }
  return cases.flatMap(({ hard, emphasis = "default", treatment, entries }) =>
    ["small", "regular", "large"].map((size) => {
      const long = hard === "Long text"
      const props = { emphasis, treatment, size }
      const children = entries.flatMap(([state, words], column) => {
        const name = words || `${state} answer`
        const mark = kit.part("status-mark", {
          ...props,
          name: `${name} mark`,
          ...(treatment === "step-number" ? { stepState: state, step: column + 2 } : { state }),
        })
        const label = words
          ? [
              kit.part(
                "label",
                {
                  name: `${name} label`,
                  text: words,
                  size: "small",
                  ...(emphasis === "emphasised" ? { weight: "bold" } : { emphasis }),
                  align: long ? "left" : "center",
                },
                long ? undefined : { cell: { row: 1, col: column } },
              ),
            ]
          : []
        if (long) return [mark, ...label]
        return [
          {
            type: "frame",
            name,
            props: {
              cell: { row: 0, col: column },
              sizing: { w: "fill", h: "fill" },
              layout: { mode: "row", gap: 0, padding, align: "center-center" },
            },
            children: [mark],
          },
          ...label,
        ]
      })
      return {
        hard,
        props,
        empty: hard === "Empty text",
        node: {
          type: "frame",
          name: "Status examples",
          props: {
            box: { x: 0, y: 0, w: 432, h: 0, rotation: 0, flipH: false, flipV: false },
            sizing: { w: "fixed", h: "hug" },
            layout: long
              ? { mode: "row", gap: 12, padding, align: "center-left" }
              : { mode: "grid", columns: entries.map(() => ({ fr: 1 })), rows: ["hug", "hug"], gap: 8, padding },
          },
          children,
        },
      }
    }),
  )
}

export function flowArrowSpecimens(kit) {
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, label: "Hands off to" })),
    { hard: "Long text", label: "Route after the review closes" },
    { hard: "Empty text", label: "" },
    { hard: "Number text", label: "1,248.75" },
  ]
  return cases.map(({ hard, label, emphasis = "default" }) => {
    const route = label === "" ? "elbow" : "straight"
    const props = { from: "Source", to: "Target", route, label, emphasis }
    return { hard, props, node: kit.part("flow-arrow", props), empty: label === "" }
  })
}
