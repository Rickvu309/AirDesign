import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

export const textCases: readonly (readonly [string, string, string?])[] = [
  ["Long text", "Revenue grew across all regions in the second half", "1,248,750,001.75"],
  ["Empty text", ""],
  ["Number text", "1,248.75"],
]

export function bigNumberSpecimens(kit: Kit): readonly PartSample[] {
  const cases: readonly (Case & { readonly text: string })[] = [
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

export function lineSpecimens(kit: Kit): readonly PartSample[] {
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

export function leaderLineSpecimens(kit: Kit): readonly PartSample[] {
  const axis = { kind: "linear", min: 0, max: 1 }
  const cases: readonly (Case & { readonly text: string })[] = [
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

export function statusMarkSpecimens(kit: Kit): readonly PartSample[] {
  const signals: readonly (readonly [string, string])[] = [
    ["positive", "On track"],
    ["caution", "At risk"],
    ["negative", "Behind"],
    ["neutral", "Pending"],
  ]
  const answers: readonly (readonly [string, string])[] = [
    ["positive", "Yes"],
    ["caution", "Partly"],
    ["negative", "No"],
  ]
  const steps: readonly (readonly [string, string])[] = [
    ["done", "Done"],
    ["current", "Current"],
    ["later", "Next"],
  ]
  const cases: readonly (Case & {
    readonly treatment: string
    readonly entries: readonly (readonly [string, string])[]
  })[] = [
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
            sizing: { w: "fill", h: "hug" },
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
