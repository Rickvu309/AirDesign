import { BlockPropertyError, choice, emphasis, emphases, list, reference, text, whole } from "../block-props.js"
import type { TemplateNode } from "../block-tree.js"
import { definePart } from "./define-part.js"

import { codeExcerpt, codeLineLimit, codeLines } from "../code-property.js"

const settings = {
  size: "{part.code-snippet.size}",
  height: "{part.code-snippet.height}",
  inset: "{part.code-snippet.inset}",
  gutter: "{part.code-snippet.gutter}",
  gap: "{part.code-snippet.gap}",
  font: "{font.mono}",
  ink: "text",
  quiet: "text2",
  highlight: "accent1",
  onHighlight: "background",
} as const

type CodeInk = (typeof settings)["ink" | "quiet" | "onHighlight"]

function codeText(name: string, chars: string, ink: CodeInk, kind: "code" | "number"): TemplateNode {
  const number = kind === "number"
  const { height, gutter, font, size } = settings
  return {
    type: "shape",
    name,
    props: {
      ...(number
        ? {
            sizing: { w: "fixed", h: "fixed" },
            box: { x: 0, y: 0, w: gutter, h: height, rotation: 0, flipH: false, flipV: false },
          }
        : { sizing: { w: "hug", h: "hug" } }),
      geometry: { kind: "rect" },
      text: {
        chars,
        spans: chars === "" ? [] : [{ end: chars.length, font, size, color: { var: ink } }],
        paras: [{ align: number ? "right" : "left" }],
        style: "body2",
        resize: number ? "fixed" : "widthAndHeight",
        alignV: "center",
        wrap: "none",
      },
    },
  }
}

export const codeSnippet = definePart({
  name: "code-snippet",
  group: "text",
  tier: "simple",
  props: {
    name: text("Code"),
    code: codeExcerpt("if (stock > 0) {\n    reserve(item);\n}"),
    numbers: choice(["show", "hide"], "show"),
    highlight: reference(null, "a line number to highlight, starting at 1, or null for none"),
    highlights: list(whole(1, codeLineLimit), [], codeLineLimit),
    emphasis,
  },
  variants: emphases,
  settings,
  build: (
    { name, code, numbers, highlight, highlights, emphasis },
    { height, inset, gap, ink, quiet, highlight: fill, onHighlight },
  ) => {
    const lines = codeLines(code)
    const focusedLines = highlight === null ? highlights : [...highlights, highlight]
    if (focusedLines.some((line) => !Number.isInteger(line) || line < 1 || line > lines.length))
      throw new BlockPropertyError("highlight", "code-snippet: highlight must be a line in the snippet")
    return {
      type: "frame",
      name,
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "column", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
      },
      children: lines.map((line, index) => {
        const n = index + 1
        const label = `${name} line ${String(n)}`
        const focused = focusedLines.includes(n)
        return {
          type: "frame",
          name: label,
          props: {
            sizing: { w: "fill", h: "hug", minH: height },
            layout: { mode: "row", gap, padding: { t: 0, r: inset, b: 0, l: inset }, align: "center-left" },
            ...(focused ? { fills: [{ kind: "solid", color: { var: fill } }] } : {}),
          },
          children: [
            ...(numbers === "hide"
              ? []
              : [codeText(`${label} number`, String(n), focused ? onHighlight : quiet, "number")]),
            codeText(`${label} text`, line, focused ? onHighlight : emphasis === "muted" ? quiet : ink, "code"),
          ],
        }
      }),
    }
  },
})
