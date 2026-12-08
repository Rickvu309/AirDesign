import { describe, expect, it } from "vitest"
import { rules } from "../testing/problem-rules.js"
import { type TreeNode, doomFromTree } from "../history/doom-tree.js"
import { layoutProblems } from "../findings/layout-problems.js"
import { block, label, measure, plainTheme, spot } from "../testing/doom-fixtures-art.js"

const ruled = { ...rules, thinRule: 4 }

const bar = (opacity = 1) =>
  block("Bar", 300, 60, {
    box: spot(100, 100, 300, 60),
    fills: [{ kind: "solid", color: { var: "accent1" }, opacity }],
  })

const name = label("Name", "Rebuild the app", { box: spot(110, 110, 280, 40) })

const periodRule = block("Period rule", 2, 200, {
  box: spot(200, 40, 2, 200),
  fills: [{ kind: "solid", color: { var: "text" } }],
})

const periodLine: TreeNode = {
  type: "shape",
  name: "Period line",
  props: {
    box: spot(200, 40, 0, 200),
    geometry: {
      kind: "line",
      start: { x: 200, y: 40 },
      end: { x: 200, y: 240 },
      route: "straight",
      arrows: ["none", "none"],
    },
    strokes: [{ kind: "solid", color: { var: "text" } }],
    stroke: { weight: 2, align: "center", dash: "solid" },
  },
}

function found(children: readonly TreeNode[]) {
  const grown = doomFromTree({ theme: plainTheme, slides: [{ children }] })
  return { ids: grown.ids, problems: layoutProblems(grown.doom, grown.slides, measure, ruled) }
}

describe("layout problems: a stroke a layer hides", () => {
  it.each([
    ["rule", periodRule],
    ["line", periodLine],
  ])("leaves alone words on an opaque bar painted over the %s", (_, stroke) => {
    expect(found([stroke, bar(), name]).problems).toEqual([])
  })

  it.each([
    ["rule", periodRule, "Period rule", "rule-crosses-text"],
    ["line", periodLine, "Period line", "line-crosses-text"],
  ])("names words the %s crosses through a see-through bar, or over the bar", (_, stroke, named, code) => {
    const under = found([stroke, bar(0.5), name])
    expect(under.problems).toEqual([{ code, node: under.ids.Name, with: under.ids[named] }])
    const over = found([bar(), stroke, name])
    expect(over.problems).toEqual([{ code, node: over.ids.Name, with: over.ids[named] }])
  })
})
