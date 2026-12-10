import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, fitMeasure, formats, styles, valuesNote } from "../../../index.js"

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const cloud = {
  title: "Cloud's share of IT spend levels off at about 15%",
  subtitle: "Cloud share of enterprise IT spend, 2015–2024, %",
  periods: ["2015", "2016", "2017", "2018", "2019", "2020", "2021", "2022", "2023", "2024"],
  series: [["Cloud share", [27, 22, 18, 16, 15, 15, 14, 15, 14, 15]]],
  suffix: "%",
  values: "all",
}

function laid(props: object, w: number, h: number, style = "house") {
  const { theme } = styles.find(({ id }) => id === style)!
  const { size } = formats[0]!
  const tree = block("line", props, { theme, size, room: { w, h } })
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  const [drawn] = doom.resolveSlide(grown.doom, grown.slides[0]!, fitMeasure)
  const texts: { name: string; chars: string; ink: Rect }[] = []
  const lines: { name: string; points: { x: number; y: number }[] }[] = []
  const walk = (node: doom.Resolved, x: number, y: number) => {
    const at = { x: x + node.box.x, y: y + node.box.y }
    const name = doom.propOf(grown.doom.nodes.get(node.id as doom.NodeId), "name") ?? ""
    for (const line of node.text?.lines ?? [])
      texts.push({
        name,
        chars: line.runs.map(({ text }) => text).join(""),
        ink: { x: at.x + line.x, y: at.y + line.y, w: line.ink, h: line.h },
      })
    if (node.geometry?.kind === "path" && name.startsWith("Series"))
      lines.push({
        name,
        points: [...node.geometry.d.matchAll(/[ML](-?[\d.e-]+) (-?[\d.e-]+)/g)].map(([, px, py]) => ({
          x: at.x + Number(px),
          y: at.y + Number(py),
        })),
      })
    for (const kid of node.children) walk(kid, at.x, at.y)
  }
  walk(drawn!, 0, 0)
  return { texts, lines, note: valuesNote(grown.doom, grown.ids["Line chart"]!) }
}

const crosses = (rect: Rect, a: { x: number; y: number }, b: { x: number; y: number }) => {
  const steps = 64
  for (let at = 0; at <= steps; at += 1) {
    const x = a.x + ((b.x - a.x) * at) / steps
    const y = a.y + ((b.y - a.y) * at) / steps
    if (x > rect.x && x < rect.x + rect.w && y > rect.y && y < rect.y + rect.h) return true
  }
  return false
}

const apart = (one: Rect, two: Rect) =>
  one.x + one.w + 4 <= two.x ||
  two.x + two.w + 4 <= one.x ||
  one.y + one.h <= two.y + one.h / 2 ||
  two.y + two.h <= one.y + two.h / 2

describe("the line block's point values", () => {
  it("prints every point's own value, off the line and apart from every other label", () => {
    const { texts, lines, note } = laid(cloud, 1680, 680)
    expect(note).toBeUndefined()
    const values = texts.filter(({ name }) => name.startsWith("Point value"))
    expect(values.map(({ chars }) => chars)).toEqual(["27%", "22%", "18%", "16%", "15%", "15%", "14%", "15%", "14%"])
    for (const value of values) {
      for (const { points } of lines)
        for (const [at, from] of points.slice(0, -1).entries())
          expect(crosses(value.ink, from, points[at + 1]!), value.name).toBe(false)
      for (const other of texts)
        if (other !== value) expect(apart(value.ink, other.ink), `${value.name} ${other.name}`).toBe(true)
    }
  })

  it("leaves values out by the stated rule when they cannot all sit apart, first and extremes kept", () => {
    const periods = Array.from({ length: 20 }, (_, at) => String(2005 + at))
    const share = periods.map((_, at) => 30 - at + (at % 2) * 0.5)
    const { texts, note } = laid({ ...cloud, periods, series: [["Cloud share", share]] }, 900, 580)
    const values = texts.filter(({ name }) => name.startsWith("Point value"))
    expect(values.length).toBeLessThan(19)
    expect(values.map(({ chars }) => chars)).toContain("30.0%")
    expect(values.map(({ chars }) => chars)).toContain("12.0%")
    expect(note).toBe(
      `(values: ${String(values.length)} of 19 printed; the rest would sit on a line or touch a label, so it kept the first, highest and lowest first; a wider or taller box prints more)`,
    )
    for (const value of values)
      for (const other of texts) if (other !== value) expect(apart(value.ink, other.ink)).toBe(true)
  })

  it("prints the focus series' first, highest and lowest values with values key", () => {
    const { texts } = laid(
      {
        ...cloud,
        values: "key",
        series: [
          ["Cloud share", [27, 22, 18, 16, 15, 15, 13, 15, 14, 15]],
          ["On-premise share", [60, 62, 63, 64, 64, 65, 66, 66, 67, 67]],
        ],
        focus: "Cloud share",
      },
      1680,
      680,
    )
    const values = texts.filter(({ name }) => name.startsWith("Point value"))
    expect(values.map(({ name, chars }) => [name, chars])).toEqual([
      ["Point value: Cloud share 1", "27%"],
      ["Point value: Cloud share 7", "13%"],
    ])
  })

  it("draws a saved line without values exactly as before", () => {
    const { values: _values, ...saved } = cloud
    const { texts } = laid(saved, 1680, 680)
    expect(texts.some(({ name }) => name.startsWith("Point value"))).toBe(false)
  })
})
