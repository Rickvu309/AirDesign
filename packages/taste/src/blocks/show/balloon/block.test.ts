import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, style } from "../../../index.js"
import { type Look, letterBalloon, lookNames } from "../../../families/lettering/index.js"
import variables from "../../../../files/variables/by-need/show.json" with { type: "json" }

const look = Object.fromEntries(
  lookNames.map((name) => [name, (variables.base as Record<string, unknown>)[`sizing.balloon.${name}`] as number]),
) as Look

type Shape = {
  readonly name: string
  readonly d: string
  readonly plot: { x: number[]; y: number[] }
  readonly text?: doom.Text
}

const room = { w: 440, h: 300 }
const words = "Mỗi năm vào đêm này, biển lại đưa mẹ về với chúng ta."
const ask = (more: object = {}) => ({
  text: words,
  then: "",
  style: "speech" as const,
  tail: undefined,
  size: 26,
  ...more,
})

function lettered(more: object = {}, box = room) {
  const got = letterBalloon(ask(more), box, look)
  if ("refused" in got) throw new Error(`refused ${JSON.stringify(got)}`)
  return got
}

function drawn(props: object, box: { w?: number; h?: number } = room) {
  const { theme } = style("neutral")!
  const tree = block("balloon", props, { theme, size: formats[0]!.size, room: box })
  const shapes: Shape[] = []
  const walk = (node: doom.TreeNode) => {
    const props = node.props as Record<string, unknown>
    if (node.type === "shape")
      shapes.push({
        name: node.name ?? "",
        d: (props.geometry as { d: string }).d,
        plot: props.plot as Shape["plot"],
        ...(props.text === undefined ? {} : { text: props.text as doom.Text }),
      })
    for (const child of node.children ?? []) walk(child)
  }
  walk(tree)
  return shapes
}

const refusal = (props: object, box = room) => {
  try {
    drawn(props, box)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error("the balloon drew")
}

describe("a balloon fits its words", () => {
  it.each(["speech", "thought", "shout", "whisper", "radio", "narration"])(
    "keeps every %s outline inside its box",
    (kind) => {
      const { strokes } = lettered({ style: kind, tail: [400, 360] })
      for (const { bounds } of strokes) {
        expect(bounds.x).toBeGreaterThanOrEqual(-1)
        expect(bounds.y).toBeGreaterThanOrEqual(-1)
        expect(bounds.x + bounds.w).toBeLessThanOrEqual(room.w + 1)
        expect(bounds.y + bounds.h).toBeLessThanOrEqual(room.h + 1)
      }
    },
  )

  it("centres the words and keeps every line corner inside the oval with room to spare", () => {
    const { letters, strokes } = lettered()
    const [{ rect, lines, leading, size, widths, rx, ry }] = letters as [(typeof letters)[number]]
    const bounds = strokes[0]!.bounds
    expect(rect.x + rect.w / 2).toBeCloseTo(bounds.x + bounds.w / 2, 0)
    const [cx, cy] = [rect.x + rect.w / 2, rect.y + rect.h / 2]
    lines.forEach((_, at) => {
      const half = widths[at]! / 2 + size * 0.3
      const top = cy - (lines.length * leading) / 2
      for (const y of [top + at * leading, top + (at + 1) * leading])
        expect(((half / rx) ** 2 + ((y - cy) / ry) ** 2) ** 0.5).toBeLessThan(1)
      expect(cx - half).toBeGreaterThan(cx - rx)
    })
  })

  it("balances lines and leaves no single word alone on the last line", () => {
    const { letters } = lettered()
    const { lines, widths } = letters[0]!
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.at(-1)!.includes(" ")).toBe(true)
    expect(Math.max(...widths) / Math.min(...widths)).toBeLessThan(1.6)
    expect(lines.join(" ")).toBe(words)
  })

  it.each(["Anh đến muộn rồi. Em đợi lâu chưa?", "Ừ, anh xin lỗi. Tàu đến trễ cả tiếng!"])(
    "breaks %s between sentences rather than carrying a word of the next one",
    (text) => {
      const { lines } = lettered({ text }).letters[0]!
      expect(lines.filter((line) => /[.?!] \S/u.test(line))).toEqual([])
    },
  )

  it("writes shout in capitals and leaves speech as written", () => {
    expect(lettered({ style: "shout" }).letters[0]!.upper).toBe(true)
    expect(lettered().letters[0]!.upper).toBe(false)
  })
})

describe("a balloon too small for its words", () => {
  it("says how many characters fit", () => {
    expect(letterBalloon(ask({ text: `${words} ${words}` }), { w: 240, h: 200 }, look)).toEqual({
      refused: "text",
      fits: 53,
      of: 107,
    })
  })
})

describe("a tail points at the speaker", () => {
  const directions = [
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
  ] as const

  it.each(directions)("leaves the balloon toward a mouth at %i, %i and stops by halfway inside the box", (dx, dy) => {
    const box = { w: 520, h: 440 }
    const mouth = [box.w / 2 + dx * 360, box.h / 2 + dy * 320] as const
    const { strokes, letters } = lettered({ text: "Anh đến muộn rồi.", tail: mouth }, box)
    const { rect } = letters[0]!
    const centre = [rect.x + rect.w / 2, rect.y + rect.h / 2] as const
    const tip = strokes[0]!.tip!
    const toward = Math.atan2(mouth[1] - centre[1], mouth[0] - centre[0])
    const along = Math.atan2(tip[1] - centre[1], tip[0] - centre[0])
    expect(Math.abs(Math.atan2(Math.sin(toward - along), Math.cos(toward - along)))).toBeLessThan(0.45)
    expect(Math.hypot(mouth[0] - tip[0], mouth[1] - tip[1])).toBeGreaterThan(
      Math.hypot(mouth[0] - centre[0], mouth[1] - centre[1]) * 0.3,
    )
    expect(tip[0]).toBeGreaterThanOrEqual(0)
    expect(tip[0]).toBeLessThanOrEqual(box.w)
    expect(tip[1]).toBeGreaterThanOrEqual(0)
    expect(tip[1]).toBeLessThanOrEqual(box.h)
  })

  it("zigzags a radio tail in alternating bends that narrow to the tip", () => {
    const { strokes, letters } = lettered(
      { style: "radio", text: "Alo? Nghe rõ không?", tail: [500, 330] },
      { w: 520, h: 360 },
    )
    const [outline] = strokes
    const { x, y, w, h } = outline!.bounds
    const points = [...outline!.d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(
      ([, px, py]) => [x + Number(px) * w, y + Number(py) * h] as const,
    )
    const { rect, rx, ry } = letters[0]!
    const [cx, cy] = [rect.x + rect.w / 2, rect.y + rect.h / 2]
    const tip = outline!.tip!
    const [ux, uy] = [tip[0] - cx, tip[1] - cy].map((value) => value / Math.hypot(tip[0] - cx, tip[1] - cy)) as [
      number,
      number,
    ]
    const outside = points.filter(([px, py]) => ((px - cx) / (rx * 1.12)) ** 2 + ((py - cy) / (ry * 1.12)) ** 2 > 1)
    const sides = outside.map(([px, py]) => Math.sign((px - cx) * uy - (py - cy) * ux))
    expect(outside.length).toBeGreaterThanOrEqual(7)
    expect(sides.filter((side, at) => at > 0 && side !== sides[at - 1]).length).toBeGreaterThanOrEqual(3)
  })

  it("trails three shrinking bubbles from a thought", () => {
    const { strokes } = lettered({ style: "thought", tail: [400, 360] })
    expect(strokes.map(({ name }) => name)).toEqual([
      "Balloon",
      "Balloon bubble 1",
      "Balloon bubble 2",
      "Balloon bubble 3",
    ])
    const sizes = strokes.slice(1).map(({ bounds }) => bounds.w)
    expect(sizes[0]).toBeGreaterThan(sizes[1]!)
    expect(sizes[1]).toBeGreaterThan(sizes[2]!)
  })

  it("draws no tail without a mouth and none on narration", () => {
    const plain = lettered().strokes[0]!.bounds
    const caption = lettered({ style: "narration", tail: [400, 360] }).strokes
    expect(caption).toHaveLength(1)
    expect(lettered({ tail: [400, 360] }).strokes[0]!.bounds.w).toBeGreaterThan(plain.w)
  })

  it("joins a second beat with a neck", () => {
    const { strokes, letters } = lettered({ text: "Khoan đã.", then: "Em quên cái này.", tail: [-30, 20] })
    expect(strokes.map(({ name }) => name)).toEqual(["Balloon", "Balloon 2", "Neck", "Neck edge"])
    expect(letters.map(({ lines }) => lines.join(" "))).toEqual(["Khoan đã.", "Em quên cái này."])
    expect(letters[1]!.rect.y).toBeGreaterThan(letters[0]!.rect.y + letters[0]!.rect.h)
  })
})

describe("the balloon block", () => {
  it("keeps the words as one live text layer in the lettering face", () => {
    const [outline] = drawn({ text: "Anh đến muộn rồi.", tail: [300, 260] })
    expect(outline!.name).toBe("Balloon")
    expect(outline!.text!.chars.replaceAll("\n", " ")).toBe("Anh đến muộn rồi.")
    expect(outline!.text!.spans[0]).toMatchObject({ font: "Barlow Condensed", bold: true, size: 28 })
  })

  it("leaves room for the tail when it draws at its natural size", () => {
    const span = (shape: Shape) => Math.hypot(shape.plot.x[1]! - shape.plot.x[0]!, shape.plot.y[1]! - shape.plot.y[0]!)
    const plain = drawn({ text: "Anh đến muộn rồi." }, {})[0]!
    const tailed = drawn({ text: "Anh đến muộn rồi.", tail: [600, 400] }, {})[0]!
    expect(span(tailed) - span(plain)).toBeGreaterThan(28)
  })

  it("refits when the words change", () => {
    const short = drawn({ text: "Hả?" })[0]!
    const long = drawn({ text: words })[0]!
    expect(long.plot.x[1]! - long.plot.x[0]!).toBeGreaterThan(short.plot.x[1]! - short.plot.x[0]!)
    expect(long.text!.chars).not.toBe(short.text!.chars)
  })

  it("asks for the box its words need", () => {
    expect(refusal({ text: words }, { w: 120, h: 80 }).message).toMatch(/^balloon: give a box at least \d+ px wide/)
  })

  it("refuses a beat longer than a balloon holds", () => {
    const error = refusal({ text: "Khoan đã.", then: Array.from({ length: 5 }, () => words).join(" ") })
    expect(error.field).toBe("then")
    expect(error.message).toBe(
      "balloon: a balloon holds up to 240 characters and this has 269. Split the words into two balloons.",
    )
  })
})
