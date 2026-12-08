import { describe, expect, it } from "vitest"
import { type Layout, type Theme, TreeRefused, props, solveLayout } from "../index.js"
import type { PlotPlace, Scale } from "../model/layout.js"
import { type TreeNode, doomFromTree } from "../history/doom-tree.js"
import { block, label, measure, padding, plainTheme, spot } from "../testing/doom-fixtures-art.js"

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const band = (count: number, share: number, max?: number): Scale => ({
  kind: "band",
  count,
  share,
  ...(max === undefined ? {} : { max }),
})
const linear = (min: number, max: number): Scale => ({ kind: "linear", min, max })
const plot = (x: Scale, y: Scale, pad = padding(0)): Layout => ({ mode: "plot", x, y, padding: pad })
const chart = (layout: Layout, children: readonly TreeNode[], box = spot(0, 0, 1000, 500)): TreeNode => ({
  type: "frame",
  name: "chart",
  props: { box, layout },
  children,
})
const hugText = (name: string, chars: string, place: PlotPlace) =>
  label(name, chars, { plot: place }, { resize: "widthAndHeight" })
const wrapText = (name: string, chars: string, place: PlotPlace) =>
  label(name, chars, { plot: place }, { resize: "height", paras: [{ align: "center" }] })
const mark = (name: string, place: PlotPlace, sizing = { w: "fill", h: "fixed" }) =>
  block(name, 1, 1, { plot: place, sizing })

const right = (box: Box) => box.x + box.w
const bottom = (box: Box) => box.y + box.h
const middle = (box: Box) => box.y + box.h / 2
const centre = (box: Box) => box.x + box.w / 2
const near = (box: Box, wanted: Partial<Box>) => {
  for (const [key, value] of Object.entries(wanted)) expect(box[key as keyof Box], key).toBeCloseTo(value)
}

function solved(tree: TreeNode, theme: Theme = plainTheme) {
  const grown = doomFromTree({ theme, slides: [{ children: [tree] }] })
  const boxes = solveLayout(grown.doom, grown.slides[0]!, measure)
  return (name: string): Box => {
    const box = boxes.get(grown.ids[name]!)
    if (box === undefined) throw new Error(`no box for ${name}`)
    return box
  }
}

describe("a plot of ranked horizontal bars", () => {
  const rows = [
    ["Germany", 412],
    ["France", 268],
    ["United Kingdom", 231],
    ["Spain", 164],
    ["Italy", 120],
    ["Other", 96],
  ] as const
  const bars = (box = spot(0, 0, 1000, 480)) =>
    chart(
      plot(linear(0, 412), band(rows.length, 0.6, 64), padding(72, 0, 0, 0)),
      [
        block("zero", 2, 1, { plot: { x: 0, align: "center-right" } }),
        ...rows.flatMap(([name, value], i) => [
          hugText(`name ${i}`, name, { x: "start", y: i, offset: { x: -24 } }),
          mark(`bar ${i}`, { x: [0, value], y: i }, { w: "fixed", h: "fill" }),
          hugText(`value ${i}`, String(value), { x: value, y: i, align: "center-left", offset: { x: 16 } }),
        ]),
      ],
      box,
    )

  it("starts every bar at the zero line, in proportion, with the names right-aligned before it", () => {
    const at = solved(bars())
    const left = Math.max(...rows.map((_, i) => at(`name ${i}`).w)) + 24
    rows.forEach(([, value], i) => {
      expect(right(at(`name ${i}`))).toBeCloseTo(left - 24)
      expect(at(`bar ${i}`).x).toBeCloseTo(left)
      expect(at(`bar ${i}`).w).toBeCloseTo((at("bar 0").w * value) / 412)
    })
    near(at("zero"), { x: left - 2, y: 72, w: 2, h: 408 })
  })

  it("gives each bar its share of the row, never thicker than the most, level with its name and value", () => {
    const at = solved(bars())
    rows.forEach((_, i) => {
      expect(at(`bar ${i}`).h).toBeCloseTo(40.8)
      expect(middle(at(`bar ${i}`))).toBeCloseTo(72 + (i + 0.5) * 68)
      expect(middle(at(`name ${i}`))).toBeCloseTo(middle(at(`bar ${i}`)))
      expect(middle(at(`value ${i}`))).toBeCloseTo(middle(at(`bar ${i}`)))
    })
    expect(solved(bars(spot(0, 0, 1000, 1272)))("bar 0").h).toBe(64)
  })

  it("puts each value just past its bar's end and leaves the track exactly the room the longest needs", () => {
    const at = solved(bars())
    rows.forEach((_, i) => {
      expect(at(`value ${i}`).x).toBeCloseTo(right(at(`bar ${i}`)) + 16)
      expect(right(at(`value ${i}`))).toBeLessThanOrEqual(1000 + 1e-9)
    })
    expect(right(at("value 0"))).toBeCloseTo(1000)
  })

  it("lays out again for a new width or a new text size, with no rebuild", () => {
    const wide = solved(bars())
    const narrow = solved(bars(spot(0, 0, 600, 480)))
    expect(narrow("bar 0").w).toBeCloseTo(wide("bar 0").w - 400)
    expect(right(narrow("value 0"))).toBeCloseTo(600)
    const body = { ...plainTheme.textStyles.body, size: 40 }
    const large = solved(bars(), { ...plainTheme, textStyles: { ...plainTheme.textStyles, body } })
    expect(large("name 2").w).toBeGreaterThan(wide("name 2").w)
    expect(large("bar 0").x).toBeCloseTo(large("name 2").w + 24)
    expect(right(large("value 0"))).toBeCloseTo(1000)
  })
})

describe("a plot of columns with values below zero", () => {
  const years = [
    ["2021", 38],
    ["2022", -12],
    ["2023", 25],
    ["2024", -30],
    ["2025", 46],
  ] as const
  const drawn = () => {
    const at = solved(
      chart(plot(band(5, 0.6, 120), linear(-30, 46)), [
        block("zero", 1, 2, { plot: { y: 0, align: "top-center" } }),
        ...years.flatMap(([name, value], i) => [
          mark(`column ${i}`, { x: i, y: [0, value] }),
          hugText(`value ${i}`, String(value), {
            x: i,
            y: value,
            ...(value >= 0
              ? { align: "bottom-center", offset: { y: -12 } }
              : { align: "top-center", offset: { y: 12 } }),
          }),
          wrapText(`name ${i}`, name, { x: [i - 0.5, i + 0.5], y: "end", offset: { y: 16 } }),
        ]),
      ]),
    )
    const top = at("value 4").h + 12
    const base = 500 - 16 - at("name 0").h
    return { at, base, yOf: (value: number) => top + ((base - top) * (46 - value)) / 76 }
  }

  it("hangs a negative column below the zero line and stands a positive one on it", () => {
    const { at, yOf } = drawn()
    near(at("zero"), { x: 0, y: yOf(0), w: 1000, h: 2 })
    years.forEach(([, value], i) => {
      const column = at(`column ${i}`)
      near(column, { x: 200 * i + 40, w: 120, y: yOf(Math.max(0, value)) })
      expect(bottom(column)).toBeCloseTo(yOf(Math.min(0, value)))
    })
  })

  it("labels each column past its end and names each slot under the plot, all inside the frame", () => {
    const { at, base } = drawn()
    years.forEach(([, value], i) => {
      const label = at(`value ${i}`)
      const column = at(`column ${i}`)
      expect(centre(label)).toBeCloseTo(centre(column))
      if (value >= 0) expect(bottom(label)).toBeCloseTo(column.y - 12)
      else expect(label.y).toBeCloseTo(bottom(column) + 12)
      near(at(`name ${i}`), { x: 200 * i, y: base + 16, w: 200 })
    })
    expect(at("value 4").y).toBeCloseTo(0)
  })
})

describe("a plot of lines over periods", () => {
  const periods = Array.from({ length: 12 }, (_, i) => `W${i + 1}`)
  const series = [
    ["Pilot", [3.1, 3.0, 3.2, 3.1, 3.2, 3.1, 3.9, 4.2, 4.3, 4.4, 4.3, 4.5]],
    ["Control", [3.0, 3.1, 3.1, 3.0, 3.2, 3.1, 3.2, 3.3, 3.2, 3.3, 3.2, 3.3]],
  ] as const
  const ticks = [0, 1, 2, 3, 4, 5]
  const shown = [0, 2, 4, 6, 8, 10, 11]
  const drawn = () => {
    const at = solved(
      chart(
        plot(linear(0, 11), linear(0, 5), padding(72, 0, 0, 0)),
        [
          ...ticks.flatMap((tick) => [
            block(`grid ${tick}`, 1, 2, { plot: { y: tick } }),
            hugText(`tick ${tick}`, String(tick), { x: "start", y: tick, offset: { x: -24 } }),
          ]),
          ...shown.map((i) => hugText(`period ${i}`, periods[i]!, { x: i, y: "end", offset: { y: 16 } })),
          block("marker", 2, 1, { plot: { x: 6 } }),
          hugText("marker label", "Pilot starts", { x: 6, y: "start", align: "bottom-center", offset: { y: -12 } }),
          ...series.flatMap(([name, values], s) => [
            {
              type: "shape",
              name: `series ${s}`,
              props: { box: spot(0, 0, 1, 1), geometry: { kind: "path", d: "M0 0" } },
            } satisfies TreeNode,
            block(`end ${s}`, 16, 16, { plot: { x: 11, y: values[11] } }),
            hugText(`label ${s}`, `${values[11]} ${name}`, { x: "end", y: values[11], offset: { x: 40 } }),
          ]),
        ],
        spot(0, 0, 1000, 480),
      ),
    )
    const left = Math.max(...ticks.map((tick) => at(`tick ${tick}`).w)) + 24
    const end = 1000 - 40 - Math.max(at("label 0").w, at("label 1").w)
    const top = 72 + at("marker label").h + 12
    const base = 480 - 16 - at("period 0").h
    return {
      at,
      area: { x: left, y: top, w: end - left, h: base - top },
      xOf: (i: number) => left + ((end - left) * i) / 11,
      yOf: (value: number) => top + ((base - top) * (5 - value)) / 5,
    }
  }

  it("spans a path with no place over the data area, so its points read 0 to 1", () => {
    const { at, area } = drawn()
    for (const s of [0, 1]) near(at(`series ${s}`), area)
  })

  it("rules each tick across the area with its label right-aligned before it", () => {
    const { at, area, yOf } = drawn()
    for (const tick of ticks) {
      near(at(`grid ${tick}`), { x: area.x, w: area.w, h: 2 })
      expect(middle(at(`grid ${tick}`))).toBeCloseTo(yOf(tick))
      expect(middle(at(`tick ${tick}`))).toBeCloseTo(yOf(tick))
      expect(right(at(`tick ${tick}`))).toBeCloseTo(area.x - 24)
    }
  })

  it("centres period names under their points and marks a period with a rule and a name above", () => {
    const { at, area, xOf } = drawn()
    for (const i of shown) {
      expect(centre(at(`period ${i}`))).toBeCloseTo(xOf(i))
      expect(at(`period ${i}`).y).toBeCloseTo(bottom(area) + 16)
    }
    expect(centre(at("marker"))).toBeCloseTo(xOf(6))
    near(at("marker"), { y: area.y, h: area.h, w: 2 })
    expect(centre(at("marker label"))).toBeCloseTo(xOf(6))
    expect(bottom(at("marker label"))).toBeCloseTo(area.y - 12)
  })

  it("dots each line's last point and names the series beside the area, level with it", () => {
    const { at, area, xOf, yOf } = drawn()
    series.forEach(([, values], s) => {
      expect(centre(at(`end ${s}`))).toBeCloseTo(xOf(11))
      expect(middle(at(`end ${s}`))).toBeCloseTo(yOf(values[11]))
      expect(at(`label ${s}`).x).toBeCloseTo(right(area) + 40)
      expect(middle(at(`label ${s}`))).toBeCloseTo(yOf(values[11]))
    })
  })
})

describe("a plot of stacked columns", () => {
  const periods = ["2022", "2023", "2024", "2025", "2026E"]
  const parts = [
    ["Cloud", [12, 21, 33, 46, 60]],
    ["Licences", [41, 39, 36, 32, 29]],
    ["Services", [18, 19, 20, 21, 22]],
    ["Support", [9, 10, 10, 11, 11]],
  ] as const
  const totals = periods.map((_, i) => parts.reduce((sum, [, values]) => sum + values[i]!, 0))
  const below = (k: number, i: number) => parts.slice(0, k).reduce((sum, [, values]) => sum + values[i]!, 0)
  const last = periods.length - 1
  const drawn = () => {
    const at = solved(
      chart(plot(band(5, 0.6, 140), linear(0, 122)), [
        ...parts.flatMap(([name, values], k) => [
          ...values.map((value, i) => mark(`segment ${k} ${i}`, { x: i, y: [below(k, i), below(k, i) + value] })),
          hugText(`part ${k}`, name, { x: "end", y: below(k, last) + values[last]! / 2, offset: { x: 24 } }),
        ]),
        ...periods.flatMap((name, i) => [
          hugText(`total ${i}`, String(totals[i]), { x: i, y: totals[i]!, align: "bottom-center", offset: { y: -8 } }),
          wrapText(`name ${i}`, name, { x: [i - 0.5, i + 0.5], y: "end", offset: { y: 16 } }),
        ]),
      ]),
    )
    const end = 1000 - 24 - Math.max(...parts.map((_, k) => at(`part ${k}`).w))
    return { at, end, top: at("total 4").h + 8, base: 500 - 16 - at("name 0").h }
  }

  it("stacks each part on the one below, in proportion to the largest total", () => {
    const { at, end, top, base } = drawn()
    periods.forEach((_, i) => {
      expect(bottom(at(`segment 0 ${i}`))).toBeCloseTo(base)
      parts.forEach(([, values], k) => {
        const segment = at(`segment ${k} ${i}`)
        expect(segment.w).toBeCloseTo(Math.min(140, (end / 5) * 0.6))
        expect(centre(segment)).toBeCloseTo((end * (i + 0.5)) / 5)
        expect(segment.h).toBeCloseTo(((base - top) * values[i]!) / 122)
        if (k > 0) expect(bottom(segment)).toBeCloseTo(at(`segment ${k - 1} ${i}`).y)
      })
      expect(bottom(at(`total ${i}`))).toBeCloseTo(at(`segment 3 ${i}`).y - 8)
    })
    expect(at("total 4").y).toBeCloseTo(0)
  })

  it("names the parts beside the area, level with the latest column's segments", () => {
    const { at, end } = drawn()
    parts.forEach((_, k) => {
      expect(at(`part ${k}`).x).toBeCloseTo(end + 24)
      expect(middle(at(`part ${k}`))).toBeCloseTo(middle(at(`segment ${k} ${last}`)))
    })
  })
})

describe("a plot of a waterfall", () => {
  const steps = [
    ["FY25", 0, 412],
    ["Volume", 412, 476],
    ["Price", 476, 514],
    ["Mix", 514, 502],
    ["Input costs", 502, 431],
    ["Productivity", 431, 476],
    ["Currency", 476, 467],
    ["FY26", 0, 467],
  ] as const
  const drawn = () => {
    const at = solved(
      chart(plot(band(8, 0.6, 120), linear(0, 514)), [
        ...steps.slice(1).map((_, i) => block(`step ${i + 1}`, 1, 2, { plot: { x: [i, i + 1], y: steps[i]![2] } })),
        ...steps.flatMap(([name, from, to], i) => [
          mark(`bar ${i}`, { x: i, y: [from, to] }),
          hugText(`value ${i}`, String(to - from), {
            x: i,
            y: Math.max(from, to),
            align: "bottom-center",
            offset: { y: -8 },
          }),
          wrapText(`name ${i}`, name, { x: [i - 0.5, i + 0.5], y: "end", offset: { y: 16 } }),
        ]),
        block("zero", 1, 2, { plot: { y: 0, align: "top-center" } }),
      ]),
    )
    const top = at("value 2").h + 8
    const base = 500 - 16 - Math.max(...steps.map((_, i) => at(`name ${i}`).h))
    return { at, base, yOf: (value: number) => top + ((base - top) * (514 - value)) / 514 }
  }

  it("floats each bar from the running total before it to the one after it", () => {
    const { at, base, yOf } = drawn()
    steps.forEach(([, from, to], i) => {
      const bar = at(`bar ${i}`)
      near(bar, { x: 125 * i + 25, w: 75, y: yOf(Math.max(from, to)) })
      expect(bottom(bar)).toBeCloseTo(yOf(Math.min(from, to)))
      expect(bottom(at(`value ${i}`))).toBeCloseTo(bar.y - 8)
    })
    expect(at("zero").y).toBeCloseTo(base)
  })

  it("runs a step line between the bars' facing edges when it is placed between the marks", () => {
    const at = solved(
      chart(plot(band(8, 0.6, 120), linear(0, 514)), [
        ...steps
          .slice(1)
          .map((_, i) => block(`step ${i + 1}`, 1, 2, { plot: { x: [i, i + 1], y: steps[i]![2], between: "marks" } })),
        ...steps.map(([, from, to], i) => mark(`bar ${i}`, { x: i, y: [from, to] })),
      ]),
    )
    for (let i = 1; i < steps.length; i += 1) {
      expect(at(`step ${i}`).x).toBeCloseTo(right(at(`bar ${i - 1}`)))
      expect(right(at(`step ${i}`))).toBeCloseTo(at(`bar ${i}`).x)
    }
    near(at("bar 0"), { x: 25, w: 75 })
  })

  it("joins each bar to the next with a step line at the running total, reaching both bars", () => {
    const { at, yOf } = drawn()
    for (let i = 1; i < steps.length; i += 1) {
      const step = at(`step ${i}`)
      expect(middle(step)).toBeCloseTo(yOf(steps[i - 1]![2]))
      expect(step.x).toBeLessThanOrEqual(right(at(`bar ${i - 1}`)))
      expect(right(step)).toBeGreaterThanOrEqual(at(`bar ${i}`).x)
    }
  })
})

describe("a plot's places", () => {
  it("fills the room before the area with a child that fills along that axis", () => {
    const at = solved(
      chart(plot(linear(0, 10), band(2, 1)), [
        hugText("short", "ab", { x: "start", y: 0, offset: { x: -10 } }),
        label("filled", "a", { plot: { x: "start", y: 1, offset: { x: -10 } }, sizing: { w: "fill", h: "hug" } }),
        hugText("long", "abcdefgh", { x: "start", y: 1, offset: { x: -10 } }),
      ]),
    )
    near(at("filled"), { x: 0, w: at("long").w })
  })

  it("keeps its stored size when it hugs, since a plot has no size of its own", () => {
    const at = solved({
      type: "frame",
      name: "chart",
      props: { box: spot(0, 0, 640, 360), layout: plot(linear(0, 1), linear(0, 1)), sizing: { w: "hug", h: "hug" } },
      children: [block("area", 1, 1, { plot: {} })],
    })
    near(at("chart"), { w: 640, h: 360 })
    near(at("area"), { x: 0, y: 0, w: 640, h: 360 })
  })

  it("refuses a linear scale that does not grow and a place that is not one", () => {
    const refused = (raw: unknown) => "refused" in (props.layout.read(raw) as object)
    expect(refused({ mode: "plot", x: linear(5, 5), y: band(3, 0.5), padding: padding(0) })).toBe(true)
    expect(refused({ mode: "plot", x: band(0, 0.5), y: band(3, 0.5), padding: padding(0) })).toBe(true)
    expect(refused({ mode: "plot", x: linear(-3, 9), y: band(3, 0.5, 40), padding: padding(0) })).toBe(false)
    expect(props.plot.read({ x: "middle" })).toEqual({ refused: "shape" })
    expect(props.plot.read({ x: [0, 4], y: "end", align: "top-left", offset: { y: -4 }, between: "marks" })).toEqual({
      x: [0, 4],
      y: "end",
      align: "top-left",
      offset: { y: -4 },
      between: "marks",
    })
    expect(props.plot.read({ x: [0, 4], between: "edges" })).toEqual({ refused: "shape" })
  })

  it("refuses a linear scale so narrow that a datum's share of it overflows, never boxes that are not numbers", () => {
    const refused = (raw: unknown) => "refused" in (props.layout.read(raw) as object)
    expect(refused({ mode: "plot", x: linear(0, 1e-300), y: band(1, 0.5), padding: padding(0) })).toBe(true)
    expect(refused({ mode: "plot", x: linear(0, 1e-280), y: band(1, 0.5), padding: padding(0) })).toBe(false)
    const tiny = chart(plot(linear(0, 1e-300), band(1, 0.5)), [
      mark("near", { x: [0, 1e-300], y: 0 }),
      mark("far", { x: [0, 1e15], y: 0 }),
    ])
    expect(() => solved(tiny)).toThrow(TreeRefused)
  })

  it("keeps every box a number at the narrowest range it accepts and the farthest data", () => {
    const at = solved(
      chart(plot(linear(0, 1e-280), band(1, 0.5)), [
        mark("low", { x: [-1e15, 0], y: 0 }),
        mark("high", { x: [0, 1e15], y: 0 }),
      ]),
    )
    for (const name of ["low", "high"]) {
      const { x, y, w, h } = at(name)
      expect([x, y, w, h].every(Number.isFinite), name).toBe(true)
    }
  })
})
