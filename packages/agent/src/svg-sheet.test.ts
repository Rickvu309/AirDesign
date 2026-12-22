import { expect, it } from "vitest"
import { svgTree, type Drawn } from "./testing/svg-tree.js"

const fillOf = (layer: Drawn | undefined) => {
  const [paint] = layer?.props.fills ?? []
  return paint?.kind === "solid" && typeof paint.color === "object" ? paint.color.var : undefined
}

it("applies type, class and id rules by specificity, under the inline style", async () => {
  const { answer, top } = await svgTree(
    `<svg viewBox="0 0 600 100"><style>
      #hero { fill: var(--accent4) }
      rect.bar { fill: var(--accent3) }
      .bar { fill: var(--accent2) }
      rect { fill: var(--accent1) }
      .bar.wide { fill: var(--accent6) }
    </style>
    <rect x="0" width="10" height="10" fill="var(--text2)"/>
    <rect x="20" class="bar" width="10" height="10"/>
    <rect x="40" class="bar" id="hero" width="10" height="10"/>
    <rect x="60" class="bar" width="10" height="10" style="fill:var(--accent5)"/>
    <circle cx="85" cy="5" r="5" class="bar"/>
    <rect x="100" class="wide bar" width="10" height="10"/></svg>`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  expect(top!.children.map(fillOf)).toEqual(["accent1", "accent3", "accent4", "accent5", "accent2", "accent6"])
})

it("reads CDATA sheets with comma lists and combinators, and skips at-rules and selectors it cannot read", async () => {
  const { answer, top, notes } = await svgTree(
    `<svg viewBox="0 0 400 100" fill="var(--text)"><defs><style type="text/css"><![CDATA[
      /* chart palette */
      @import url(theme.css);
      @media (prefers-color-scheme: dark) { .bar { fill: var(--accent6) } }
      .chart .bar, .chart>.total { fill: var(--accent1) }
      .bar:hover { fill: var(--accent5) }
    ]]></style></defs>
    <g class="chart"><g><rect class="bar" width="10" height="10"/><rect class="total" x="20" width="10" height="10"/></g><rect class="total" x="40" width="10" height="10"/></g>
    <rect class="bar" x="60" width="10" height="10"/></svg>`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const shapes = (layer: Drawn): readonly Drawn[] => (layer.type === "shape" ? [layer] : layer.children.flatMap(shapes))
  expect(shapes(top!).map(fillOf)).toEqual(["accent1", "text", "accent1", "text"])
  expect(notes).toEqual([expect.stringContaining(".bar:hover")])
})

it("lets a sheet style the root and pass it down", async () => {
  const { answer, top } = await svgTree(
    `<svg viewBox="0 0 100 100" class="ink"><style>.ink { fill: var(--accent1) }</style><rect width="10" height="10"/></svg>`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  expect(top!.children.map(fillOf)).toEqual(["accent1"])
})

it("styles a symbol's own class in every use of it", async () => {
  const { answer, top } = await svgTree(
    `<svg viewBox="0 0 100 50"><style>.ink { fill: var(--accent3) }</style><defs><symbol id="dot" class="ink" viewBox="0 0 10 10"><circle cx="5" cy="5" r="5"/></symbol></defs><use href="#dot" width="20" height="20" fill="var(--accent1)"/><use href="#dot" x="40" width="20" height="20"/></svg>`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const shapes = (layer: Drawn): readonly Drawn[] => (layer.type === "shape" ? [layer] : layer.children.flatMap(shapes))
  expect(shapes(top!).map(fillOf)).toEqual(["accent3", "accent3"])
})

it("matches long descendant selectors in deep nesting without stalling", async () => {
  const depth = 40
  const { answer, top } = await svgTree(
    `<svg viewBox="0 0 10 10" fill="var(--text)"><style>.c ${".a ".repeat(10)}rect { fill: var(--accent1) } ${".a ".repeat(10)}rect { stroke: var(--accent2) }</style>${'<g class="a">'.repeat(depth)}<rect width="10" height="10"/>${"</g>".repeat(depth)}</svg>`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const shapes = (layer: Drawn): readonly Drawn[] => (layer.type === "shape" ? [layer] : layer.children.flatMap(shapes))
  const [rect] = shapes(top!)
  expect(fillOf(rect)).toBe("text")
  expect(rect?.props.strokes).toEqual([{ kind: "solid", color: { var: "accent2" } }])
})
