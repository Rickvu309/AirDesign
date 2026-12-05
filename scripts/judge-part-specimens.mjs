export const textCases = [
  ["Long text", "Revenue grew across all regions in the second half", "1,248,750,001.75"],
  ["Empty text", ""],
  ["Number text", "1,248.75"],
]

export function cardSpecimens(kit) {
  const props = { corners: "round" }
  const inset = "{inset.card}"
  return textCases.slice(1).map(([hard, text]) => {
    const empty = text === ""
    const node = kit.part("card", props, {
      sizing: { w: "fill", h: "hug", minH: 124 },
      layout: {
        mode: "column",
        gap: "{gap.related}",
        padding: { t: inset, r: inset, b: inset, l: inset },
        align: "top-left",
      },
      children: [
        kit.part("label", { text: "Orders per day", size: "small" }),
        ...(empty ? [] : [kit.part("big-number", { text, size: "small" })]),
      ],
    })
    return { hard, props, node, empty }
  })
}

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

export function ruleSpecimens(kit) {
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

export function pointSpecimens(kit) {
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

export function nodeSpecimens(kit) {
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

export function tableSpecimens(kit, name) {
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

export function tickSpecimens(kit) {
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
              plot: { x: 0.08, y: 0.5 },
            },
            children: [],
          },
          kit.part(
            "label",
            { name: props.to, text, emphasis, side: "right", size: "small", figures: "tabular" },
            { plot: { x: [0.38, 0.98], y: 0.5 } },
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

export function milestoneSpecimens(kit) {
  const regular = kit.number("{part.milestone.size}")
  const large = kit.number("{part.milestone.large}")
  const thickness = kit.number("{part.track.thickness}")
  const width = 320
  const railY = 34
  const at = (x, y, w, h, height = "fixed") => ({
    absolute: true,
    box: { x, y, w, h, rotation: 0, flipH: false, flipV: false },
    sizing: { w: "fixed", h: height },
  })
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis })),
    { hard: "Long text", text: "Warehouse receives its first inbound delivery" },
    { hard: "Empty text", text: "" },
    { hard: "Number text", text: "1,248.75" },
  ]
  return cases.flatMap(({ hard, text, emphasis = "default" }) =>
    [Math.round(regular * 0.7), regular, large].map((diameter, column) => {
      const marker = (name, state, shape, x) =>
        kit.part(
          "milestone",
          { name, state, shape, emphasis, size: column === 2 ? "large" : "small" },
          at(x - diameter / 2, railY - diameter / 2, diameter, diameter),
        )
      const label = (text, x, w) =>
        kit.part("label", { name: text, text, size: "caption", align: "center", emphasis }, at(x, 60, w, 0, "hug"))
      const examples =
        hard === undefined
          ? [
              marker("Done dot", "done", "dot", 56),
              marker("Done diamond", "done", "diamond", 104),
              marker("Planned dot", "planned", "dot", 216),
              marker("Planned diamond", "planned", "diamond", 264),
              label("Done", 0, width / 2),
              label("Planned", width / 2, width / 2),
            ]
          : [marker("Milestone", "planned", "dot", width / 2), ...(text === "" ? [] : [label(text, 0, width)])]
      return {
        props: { emphasis },
        hard,
        column,
        empty: text === "",
        node: {
          type: "frame",
          name: "Milestones on a rail",
          props: { ...at(0, 0, width, 126), absolute: false },
          children: [
            kit.part("track", { name: "Rail" }, at(16, railY - thickness / 2, width - 32, thickness)),
            ...examples,
          ],
        },
      }
    }),
  )
}

export function branchSpecimens(kit) {
  const axis = { kind: "linear", min: 0, max: 1 }
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, label: "Approved" })),
    { hard: "Long text", label: "Await address\napproval by QA" },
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
  return cases.map(({ hard, route = "straight", ...sample }) => {
    const cardinality = sample.weight === "cardinality"
    const props = { from: cardinality ? "Cart" : "Plan", to: cardinality ? "Item" : "Ship", route, ...sample }
    const elbow = route === "elbow"
    const endpoint = (name, x, y) =>
      kit.part("node", { name, text: name, size: "detail", inset: "compact", align: "center" }, { plot: { x, y } })
    return {
      hard,
      props,
      empty: sample.label === "",
      node: {
        type: "frame",
        name: "Branch and endpoints",
        props: {
          box: { x: 0, y: 0, w: 0, h: 112, rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fill", h: "fixed" },
          layout: { mode: "plot", x: axis, y: axis, padding: { t: 0, r: 0, b: 0, l: 0 } },
        },
        children: [
          endpoint(props.from, [0, 0.2], elbow ? 0.31 : 0.5),
          endpoint(props.to, [0.8, 1], elbow ? 0.69 : 0.5),
          kit.part("branch", props),
        ],
      },
    }
  })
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
    ["neutral", ""],
  ]
  const steps = [
    ["done", "Done"],
    ["current", "Current"],
    ["later", "Next"],
  ]
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, treatment: "signal", entries: signals })),
    { hard: "Long text", treatment: "signal", entries: [["caution", "Orders awaiting a manual address check"]] },
    { hard: "Empty text", treatment: "rating-glyph", entries: answers },
    { hard: "Number text", treatment: "step-number", entries: steps },
  ]
  const padding = { t: 0, r: 0, b: 0, l: 0 }
  return cases.flatMap(({ hard, emphasis = "default", treatment, entries }) =>
    ["small", "regular", "large"].map((size) => {
      const long = hard === "Long text"
      const props = { emphasis, treatment, size }
      const children = entries.flatMap(([state, words], column) => {
        const name = words || "No answer provided"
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
