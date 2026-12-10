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

  it.for([
    ["the minimum box", 624, 560],
    ["the whole body", 1680, 680],
  ] as const)("keeps every printed value true to its data, off every line and apart, at %s", ([, w, h]) => {
    const periods = ["Q1", "Q2", "Q3", "Q4", "Q5", "Q6", "Q7", "Q8"]
    const series = [
      ["North", [1234567.25, 1534567.5, 1134567.75, 1934567.25, 1234567.5, 1834567.75, 1334567.25, 2134567.5]],
      ["South", [1534567.5, 1134567.75, 1834567.25, 1234567.5, 1734567.75, 1234567.25, 1634567.5, 1534567.75]],
      ["East", [1334567.75, 1434567.25, 1534567.5, 1434567.75, 1334567.25, 1534567.5, 1434567.75, 934567.25]],
      ["West", [1934567.25, 1834567.5, 1734567.75, 1634567.25, 1534567.5, 1434567.75, 1334567.25, 334567.5]],
    ] as const
    for (const values of ["all", "key"])
      for (const style of ["house", "consulting", "editorial"]) {
        const { texts, lines } = laid({ ...cloud, periods, series, suffix: "", values, focus: "North" }, w, h, style)
        const printed = texts.filter(({ name }) => name.startsWith("Point value"))
        if (w === 1680 && values === "key") expect(printed.length, style).toBeGreaterThan(0)
        for (const value of printed) {
          const [, key, at] = value.name.match(/^Point value: (.+) (\d+)$/)!
          const data = series.find(([name]) => name === key)![1][Number(at) - 1]!
          expect(value.chars, value.name).toBe(data.toFixed(2))
          for (const { points } of lines)
            for (const [step, from] of points.slice(0, -1).entries())
              expect(crosses(value.ink, from, points[step + 1]!), `${style} ${value.name}`).toBe(false)
          for (const other of texts)
            if (other !== value) expect(apart(value.ink, other.ink), `${style} ${value.name} ${other.name}`).toBe(true)
        }
      }
  })
})
