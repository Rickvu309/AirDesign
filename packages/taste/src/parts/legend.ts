import { BlockPropertyError, blockRules, choice, emphasis, emphases, items, text } from "../block-props.js"
import type { TemplateNode } from "../block-tree.js"
import { definePart } from "./define-part.js"
import { lightNode } from "./node.js"
import { textLayer } from "./text-layer.js"

export const legendMarks = ["part", "line", "path", "group", "highlighted-node"] as const
type Mark = (typeof legendMarks)[number]
type Look = {
  readonly swatch: `{${string}}`
  readonly line: `{${string}}`
  readonly path: `{${string}}`
  readonly group: `{${string}}`
}

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const limits = blockRules({ swatches: 6, keys: 12 })
const isMark = (mark: string): mark is Mark => legendMarks.some((each) => each === mark)

function swatchOf(mark: Mark, name: string, look: Look): readonly TemplateNode[] {
  const box = { x: 0, y: 0, w: look.swatch, h: 0, rotation: 0, flipH: false, flipV: false }
  const sized = { box, sizing: { w: "fixed", h: "fill" } } as const
  if (mark === "part")
    return [{ type: "shape", name, props: { ...sized, fills: [{ kind: "solid", color: { var: "background2" } }] } }]
  if (mark === "group")
    return [
      {
        type: "shape",
        name,
        props: {
          ...sized,
          strokes: [{ kind: "solid", color: { var: "text2" } }],
          stroke: { weight: look.group, align: "inside", dash: "dash" },
        },
      },
    ]
  if (mark === "path" || mark === "highlighted-node")
    return [
      {
        type: "shape",
        name,
        props: {
          ...sized,
          fills: [
            mark === "highlighted-node"
              ? { kind: "solid", color: { var: lightNode.color }, opacity: lightNode.opacity }
              : { kind: "solid", color: { var: "background2" } },
          ],
          strokes: [{ kind: "solid", color: { var: lightNode.color } }],
          stroke: {
            weight: mark === "highlighted-node" ? lightNode.weight : look.path,
            align: "inside",
            dash: "solid",
          },
        },
      },
    ]
  return [
    { type: "frame", name, props: sized },
    {
      type: "shape",
      name: `${name} line`,
      props: {
        strokes: [{ kind: "solid", color: { var: "text2" } }],
        stroke: { weight: look.line, align: "center", dash: "solid" },
        geometry: {
          kind: "line",
          start: { node: name as never, site: "l" },
          end: { node: name as never, site: "r" },
          route: "straight",
          arrows: ["none", "triangle"],
        },
      },
    },
  ]
}

export const legend = definePart({
  name: "legend",
  group: "annotation",
  tier: "simple",
  props: {
    name: text("Key"),
    entries: items(
      ["mark", "words"],
      [
        { mark: "part", words: "Part" },
        { mark: "line", words: "Call" },
        { mark: "path", words: "Path" },
        { mark: "group", words: "Group" },
      ],
      { min: 1, max: limits.keys },
      ["key"],
    ),
    flow: choice(["row", "column"], "row"),
    emphasis,
  },
  variants: emphases,
  settings: {
    swatch: "{part.legend.swatch}",
    gap: "{part.legend.gap}",
    near: "{part.legend.near}",
    line: "{part.legend.line}",
    path: "{part.legend.path}",
    group: "{part.legend.group}",
  },
  build: ({ name, entries, flow }, { gap, near, ...look }) => {
    if (flow === "row" && entries.length > limits.swatches)
      throw new BlockPropertyError("entries", `legend: use at most ${String(limits.swatches)} entries in a row.`)
    return {
      type: "frame",
      name,
      props: {
        layout:
          flow === "row"
            ? { mode: "row", gap, padding: flat, align: "center-left", wrap: true }
            : { mode: "column", gap: 0, padding: flat, align: "top-left" },
      },
      children: entries.map(({ mark, words, key }) => {
        if (flow === "column" && mark === "key" && key !== undefined)
          return textLayer({ name: `${name}: ${key}`, text: words, emphasis: "default" }, { style: "caption" })
        if (!isMark(mark))
          throw new BlockPropertyError("entries", `legend: mark must be one of ${legendMarks.join(", ")}, not ${mark}`)
        const said = textLayer({ name: `${name}: ${words}`, text: words, emphasis: "default" }, { style: "caption" })
        const text = said.props?.text
        return {
          type: "frame",
          name: `${name}: ${words} entry`,
          props: {
            sizing: { w: "hug", h: "hug" },
            layout: { mode: "row", gap: near, padding: flat, align: "center-left" },
          },
          children: [
            ...swatchOf(mark, `${name}: ${words} swatch`, look),
            {
              ...said,
              props: {
                ...said.props,
                sizing: { w: "hug", h: "hug" },
                ...(typeof text === "object" ? { text: { ...text, resize: "widthAndHeight" } } : {}),
              },
            },
          ],
        }
      }),
    }
  },
})
