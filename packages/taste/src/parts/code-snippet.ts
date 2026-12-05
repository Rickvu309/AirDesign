import { BlockPropertyError, choice, emphasis, emphases, list, reference, text, whole } from "../block-props.js"
import type { LayoutProps } from "../block-tree.js"
import { definePart } from "./define-part.js"

import { codeExcerpt, codeLineLimit, codeLines } from "../code-property.js"

const settings = {
  heights: { regular: "{part.code-snippet.height}", compact: "{part.code-snippet.height.compact}" },
  inset: "{part.code-snippet.inset}",
  gutter: "{part.code-snippet.gutter}",
  gap: "{part.code-snippet.gap}",
  noteGap: "{gap.group}",
} as const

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
    { heights, inset, gap, noteGap, gutter },
    kit,
  ) => {
    const height = heights[density]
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
            gap: annotated ? noteGap : gap,
            padding: { t: 0, r: inset, b: 0, l: inset },
            align: annotated ? "top-left" : "center-left",
          },
        }
        const on = focused ? "highlight" : "page"
        const children = [
          ...(numbers === "hide"
            ? []
            : [
                kit.part(
                  "code-mark",
                  { name: `${label} number`, treatment: "gutter", line: String(n), density, emphasis: "muted", on },
                  { box: { x: 0, y: 0, w: gutter, h: height, rotation: 0, flipH: false, flipV: false } },
                ),
              ]),
          kit.part("code-mark", { name: `${label} text`, treatment: "line", line, density, emphasis, on }),
          ...(annotated ? [kit.part("label", { name: noteName, text: note, emphasis: "muted", size: "caption" })] : []),
        ]
        return focused
          ? kit.part("highlight", { name: label, look: "code-line" }, { ...at, children })
          : { type: "frame", name: label, props: at, children }
      }),
    }
  },
})
