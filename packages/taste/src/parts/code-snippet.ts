import { BlockPropertyError, choice, emphasis, emphases, list, reference, text, whole } from "../block-props.js"
import { markPart, type LayoutProps, type TemplateNode } from "../block-tree.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

import { codeExcerpt, codeLineLimit, codeLines } from "../code-property.js"

const settings = {
  size: "{part.code-snippet.size}",
  heights: { regular: "{part.code-snippet.height}", compact: "{part.code-snippet.height.compact}" },
  inset: "{part.code-snippet.inset}",
  gutter: "{part.code-snippet.gutter}",
  gap: "{part.code-snippet.gap}",
  font: "{font.mono}",
  ink: "text",
  quiet: "text2",
  onHighlight: "background",
} as const

type CodeInk = (typeof settings)["ink" | "quiet" | "onHighlight"]

function codeText(
  name: string,
  chars: string,
  ink: CodeInk,
  kind: "code" | "number",
  look: { readonly height: (typeof settings.heights)[keyof typeof settings.heights]; readonly compact: boolean },
): TemplateNode {
  const number = kind === "number"
  const { gutter, font, size } = settings
  const { height, compact } = look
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
        style: compact ? "caption" : "body2",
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
  tier: "compound",
  props: {
    name: text("Code"),
    code: codeExcerpt("if (stock > 0) {\n    reserve(item);\n}"),
    density: choice(["regular", "compact"], "regular"),
    numbers: choice(["show", "hide"], "show"),
    highlight: reference(null, "a line number to highlight, starting at 1, or null for none"),
    highlights: list(whole(1, codeLineLimit), [], codeLineLimit),
    note: text(""),
    noteName: text("Field note"),
    noteLine: reference(null, "the line number for a supplied note, starting at 1"),
    emphasis,
  },
  variants: emphases,
  settings,
  build: (
    { name, code, density, numbers, highlight, highlights, note, noteName, noteLine, emphasis },
    { heights, inset, gap, ink, quiet, onHighlight },
    kit,
  ) => {
    const height = heights[density]
    const look = { height, compact: density === "compact" }
    const lines = codeLines(code)
    if (noteLine !== null && (!Number.isInteger(noteLine) || noteLine < 1 || noteLine > lines.length))
      throw new BlockPropertyError("noteLine", "code-snippet: put the note beside a line in the snippet")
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
        const annotated = n === noteLine && note.trim() !== ""
        const at: LayoutProps = {
          sizing: { w: "fill", h: "hug", minH: height },
          layout: {
            mode: "row",
            gap,
            padding: { t: 0, r: inset, b: 0, l: inset },
            align: annotated ? "top-left" : "center-left",
          },
        }
        const children = [
          ...(numbers === "hide"
            ? []
            : [codeText(`${label} number`, String(n), focused ? onHighlight : quiet, "number", look)]),
          codeText(`${label} text`, line, focused ? onHighlight : emphasis === "muted" ? quiet : ink, "code", look),
          ...(annotated ? [textLayer({ name: noteName, text: note, emphasis: "muted" }, { style: "caption" })] : []),
        ].map((node) => markPart(node))
        return focused
          ? kit.part("highlight", { name: label, look: "code-line" }, { ...at, children })
          : { type: "frame", name: label, props: at, children }
      }),
    }
  },
})
