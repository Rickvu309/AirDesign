import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, fitMeasure, formats, styles } from "./index.js"
import { labelProblems } from "./label-problems.js"

const { theme } = styles.find(({ id }) => id === "consulting")!
const { size } = formats[0]!
const at = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const words = (name: string, chars: string, box: ReturnType<typeof at>, align?: "left" | "center" | "right") => {
  const text = doom.textFromMarkdown(chars, "caption")
  return {
    type: "shape" as const,
    name,
    props: {
      box,
      text: align === undefined ? text : { ...text, paras: text.paras.map((para) => ({ ...para, align })) },
    },
  }
}
const cloud = {
  title: "",
  subtitle: "Share of European providers, 2017 to 2025, %",
  periods: ["2017", "2018", "2019", "2020", "2021", "2022", "2023", "2024", "2025"],
  series: [["European providers", [27, 22, 18, 16, 15, 15, 14, 15, 14]]],
  suffix: "%",
}
const chart = () => {
  const tree = block("line", cloud, { theme, size, room: { w: 1680, h: 680 } })
  return { ...tree, props: { ...(tree.props as object), box: at(120, 280, 1680, 680) } } as doom.TreeNode
}

function found(...children: readonly object[]) {
  const { doom: fold, slides } = doom.doomFromTree({ theme, size, slides: [{ children: children as doom.TreeNode[] }] })
  const layers = doom.resolveSlide(fold, slides[0]!, fitMeasure)
  const names = new Map([...fold.nodes.values()].map((node) => [node.id as string, doom.propOf(node, "name")]))
  return labelProblems(fold, layers).map(({ code, node, says }) => [code, names.get(node), says])
}

function pointOf(index: number) {
  const { doom: fold, slides, ids } = doom.doomFromTree({ theme, size, slides: [{ children: [chart()] }] })
  const series = ids["Series: European providers"]!
  const boxes = doom.solveLayout(fold, slides[0]!, fitMeasure)
  let x = 0
  let y = 0
  for (
    let id: doom.NodeId | undefined = series;
    id !== undefined && id !== slides[0];
    id = doom.parentOf(fold.nodes.get(id))?.id
  ) {
    x += boxes.get(id)!.x
    y += boxes.get(id)!.y
  }
  const own = boxes.get(series)!
  const d = (doom.propOf(fold.nodes.get(series), "geometry") as { d: string }).d
  const [, px, py] = [...d.matchAll(/[ML](-?[\d.e-]+) (-?[\d.e-]+)/g)][index]!
  return { x: x - own.x + own.x + Number(px) * own.w, y: y - own.y + own.y + Number(py) * own.h }
}

describe("labels an agent types onto a chart", () => {
  it("names a value typed onto a line's mark and hands the fix to the block's values", () => {
    const point = pointOf(1)
    const said = found(
      chart(),
      words("Typed value", "22%", at(Math.round(point.x - 30), Math.round(point.y - 16), 60, 32), "center"),
    )
    expect(said).toHaveLength(1)
    expect(said[0]![0]).toBe("label-on-mark")
    expect(said[0]![2]).toMatch(/props: \{ values: "all" \}/)
  })

  it("stays quiet on words beside the chart, inside a bar's own fill and across an area's bands", () => {
    const stacked = block(
      "area",
      { title: "", subtitle: "Orders by channel, millions", focus: "Online" },
      { theme, size, room: { w: 1680, h: 680 } },
    )
    const area = { ...stacked, props: { ...(stacked.props as object), box: at(120, 280, 1680, 680) } } as doom.TreeNode
    expect(
      found(
        area,
        ...[300, 500, 700, 900].map((x, i) =>
          words(`Share ${String(i)}`, "45%", at(x, 700 + i * 37, 60, 32), "center"),
        ),
      ),
    ).toEqual([])
    const bar = {
      type: "shape",
      name: "Bar",
      props: {
        box: at(200, 400, 200, 300),
        geometry: { kind: "rect" },
        fills: [{ kind: "solid", color: { var: "accent1" } }],
      },
    }
    expect(found(chart(), words("Beside", "27% in 2017", at(1500, 120, 300, 32)))).toEqual([])
    expect(found(bar, words("Inside", "1,011", at(250, 500, 100, 32)))).toEqual([])
  })

  it("names two numbers that run together and says where one moves", () => {
    const said = found(
      words("Left", "1,245", at(400, 500, 80, 32), "right"),
      words("Right", "964", at(480, 500, 80, 32), "left"),
    )
    expect(said.map(([code, name]) => [code, name])).toEqual([["numbers-touch", "Right"]])
    expect(said[0]![2]).toMatch(/box: \{ x: \d+ \}/)
  })

  it("stays quiet on numbers set apart, on a number beside its unit, and on numbers stacked in a column", () => {
    expect(
      found(
        words("One", "256", at(400, 500, 80, 32), "center"),
        words("Two", "494", at(500, 500, 80, 32), "center"),
        words("Big", "71", at(400, 600, 80, 32), "right"),
        words("Unit", "%", at(480, 600, 40, 32)),
        words("Top", "1,245", at(700, 500, 80, 32)),
        words("Under", "964", at(700, 532, 80, 32)),
        words("Plan", "Enter Benelux in 2027", at(900, 500, 400, 32)),
        words("Title", "Q3 plan", at(1150, 500, 200, 32)),
      ),
    ).toEqual([])
  })
})
