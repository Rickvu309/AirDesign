import { describe, expect, it } from "vitest"
import { type TreeNode, doomFromTree } from "../history/doom-tree.js"
import type { Geometry } from "../model/geometry.js"
import { layoutProblems } from "../findings/layout-problems.js"
import { measure, plainTheme, words } from "../testing/doom-fixtures-art.js"
import { rules } from "../testing/problem-rules.js"

type Line = Extract<Geometry, { kind: "line" }>

function connector(name: string, geometry: Line, weight: number, text?: string): TreeNode {
  return {
    type: "shape",
    name,
    props: {
      geometry,
      strokes: [{ kind: "solid", color: { var: "text" } }],
      stroke: { weight, align: "center", dash: "solid" },
      ...(text === undefined ? {} : { text: words(text) }),
    },
  }
}

const theme = (size: number, lineHeight: number) => ({
  ...plainTheme,
  textStyles: { ...plainTheme.textStyles, body: { ...plainTheme.textStyles.body, size, lineHeight } },
})

function found(children: readonly TreeNode[], textTheme = theme(24, 1.35)) {
  const { doom, ids, slides } = doomFromTree({ theme: textTheme, slides: [{ children }] })
  return { ids, problems: layoutProblems(doom, slides, measure, rules) }
}

const triangle: Line["arrows"] = ["none", "triangle"]

describe("layout problems: clearance around connector labels", () => {
  it.each([
    ["horizontal overlap without room to move", { x: 544, y: 400 }, 0.5, 3, "complement", true],
    ["horizontal clearance", { x: 560, y: 400 }, 0.5, 2, "complement", false],
    ["vertical overlap", { x: 400, y: 484.4 }, 62.2 / 84.4, 3, "prompt", false],
  ] as const)("resolves %s at the label's own arrowhead when room allows", (_, end, labelAt, weight, text, blocked) => {
    const { ids, problems } = found([
      connector(
        "Labelled link",
        { kind: "line", start: { x: 400, y: 400 }, end, route: "straight", arrows: triangle, labelAt },
        weight,
        text,
      ),
    ])
    expect(problems).toEqual(
      blocked ? [{ code: "line-crosses-text", node: ids["Labelled link"], with: ids["Labelled link"] }] : [],
    )
  })

  function branch(top: number, adjacent: boolean) {
    const from = { x: 400, y: 400 }
    const bend = { x: 520, y: 400 }
    const to = { x: 520, y: 500 }
    const route: Line = adjacent
      ? { kind: "line", start: bend, end: to, route: "straight", arrows: triangle, labelAt: (top + 15) / 100 }
      : {
          kind: "line",
          start: from,
          end: to,
          route: "elbow",
          channels: [{ axis: "x", at: bend.x }],
          arrows: triangle,
          labelAt: (120 + top + 15) / 220,
        }
    const link = connector("Labelled link", route, 2, "prompt")
    const bar = connector(
      "Branch bar",
      { kind: "line", start: from, end: bend, route: "straight", arrows: ["none", "none"] },
      2,
    )
    return found(adjacent ? [link, bar] : [link], theme(20, 1.1))
  }

  it.each([
    [-1, false],
    [2, false],
    [-1, true],
    [2, true],
  ])("reports a label %s px below a branch bar when adjacent is %s", (top, adjacent) => {
    const { ids, problems } = branch(top, adjacent)
    expect(problems).toEqual([
      {
        code: "line-crosses-text",
        node: ids["Labelled link"],
        with: adjacent ? ids["Branch bar"] : ids["Labelled link"],
        part: "bar",
      },
    ])
  })

  it("clears a triangle reaching the plate padding before the letters", () => {
    expect(branch(64, false).problems).toEqual([])
  })

  it.each([false, true])("passes a clear label with its own shaft masked when adjacent is %s", (adjacent) => {
    expect(branch(24, adjacent).problems).toEqual([])
  })

  it("passes the horizontal and vertical links after their label gaps were widened", () => {
    const horizontal = connector(
      "Slow flow",
      { kind: "line", start: { x: 400, y: 200 }, end: { x: 600, y: 200 }, route: "straight", arrows: triangle },
      2,
      "slow flow to",
    )
    const vertical = connector(
      "Prompt",
      {
        kind: "line",
        start: { x: 400, y: 400 },
        end: { x: 400, y: 509.4 },
        route: "straight",
        arrows: triangle,
        labelAt: 77.7 / 109.4,
      },
      2,
      "prompt",
    )
    expect(found([horizontal, vertical]).problems).toEqual([])
  })
})
