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
  least: 18,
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
    "keeps every %s outline inside its box and fills it",
    (kind) => {
      const { strokes } = lettered({ style: kind })
      const { x, y, w, h } = strokes[0]!.bounds
      expect(x).toBeGreaterThanOrEqual(-1)
      expect(y).toBeGreaterThanOrEqual(-1)
      expect(x + w).toBeLessThanOrEqual(room.w + 1)
      expect(y + h).toBeLessThanOrEqual(room.h + 1)
      expect(Math.max(w / room.w, h / room.h)).toBeGreaterThan(0.94)
      expect(Math.min(w / room.w, h / room.h)).toBeGreaterThan(0.6)
    },
  )

  it("sets the words as large as the box allows, down to the smallest lettering", () => {
    expect(lettered({ text: "Hả?" }).letters[0]!.size).toBe(26)
    const small = lettered({}, { w: 250, h: 170 }).letters[0]!
    expect(small.size).toBeLessThan(26)
    expect(small.size).toBeGreaterThanOrEqual(18)
  })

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
  it("names the box the words need at the smallest lettering", () => {
    const got = letterBalloon(ask({ text: `${words} ${words}` }), { w: 160, h: 100 }, look)
    expect(got).toMatchObject({ refused: "box" })
    const { need } = got as { need: { w: number; h: number } }
    expect("refused" in letterBalloon(ask({ text: `${words} ${words}` }), need, look)).toBe(false)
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

  it.each(directions)("runs the tail to a mouth at %i, %i inside the box and ends just short of it", (dx, dy) => {
    const box = { w: 520, h: 440 }
    for (const style of ["speech", "shout", "whisper", "radio"]) {
      const mouth = [box.w / 2 + dx * (box.w / 2 - 12), box.h / 2 + dy * (box.h / 2 - 12)] as const
      const { strokes } = lettered({ text: "Anh đến muộn rồi.", tail: mouth, style }, box)
      const tip = strokes[0]!.tip!
      expect(Math.hypot(mouth[0] - tip[0], mouth[1] - tip[1])).toBeLessThanOrEqual(26)
    }
  })

  it.each(["speech", "thought", "shout", "whisper", "radio"])(
    "gives up room in the box for a %s tail toward a mouth past it",
    (kind) => {
      const box = { w: 300, h: 180 }
      const middle = (more: object) => {
        const { rect } = lettered({ text: "Speech", style: kind, ...more }, box).letters[0]!
        return rect.y + rect.h / 2
      }
      expect(middle({ tail: [150, 260] })).toBeLessThan(middle({}) - 20)
      const { strokes } = lettered({ text: "Speech", style: kind, tail: [150, 260] }, box)
      expect(Math.max(...strokes.map(({ bounds }) => bounds.y + bounds.h))).toBeGreaterThan(box.h - 8)
    },
  )

  it.each([
    [{ w: 400, h: 120 }, "SHOUT!", "shout"],
    [{ w: 300, h: 110 }, "Thought", "thought"],
    [{ w: 260, h: 150 }, "You're too slow!", "shout"],
  ] as const)("sets smaller words in a shallow %o box to keep room for the tail", (box, text, kind) => {
    const { strokes, letters } = lettered(
      { text, style: kind, size: kind === "shout" ? 36 : 28, tail: [box.w / 2, box.h + 80] },
      box,
    )
    const bottom = ({ bounds }: { bounds: { y: number; h: number } }) => bounds.y + bounds.h
    if (kind === "thought") {
      expect(strokes).toHaveLength(4)
      expect(bottom(strokes[3]!) - bottom(strokes[0]!)).toBeGreaterThan(10)
    } else expect(strokes[0]!.tip![1] - bottom({ bounds: letters[0]!.rect })).toBeGreaterThan(30)
  })

  it.each(directions)("runs the tail to the box edge toward a mouth at %i, %i outside it", (dx, dy) => {
    const box = { w: 520, h: 440 }
    const mouth = [box.w / 2 + dx * 600, box.h / 2 + dy * 500] as const
    const { strokes, letters } = lettered({ text: "Anh đến muộn rồi.", tail: mouth }, box)
    const tip = strokes[0]!.tip!
    const { rect } = letters[0]!
    const centre = [rect.x + rect.w / 2, rect.y + rect.h / 2] as const
    const toward = Math.atan2(mouth[1] - centre[1], mouth[0] - centre[0])
    const along = Math.atan2(tip[1] - centre[1], tip[0] - centre[0])
    expect(Math.abs(Math.atan2(Math.sin(toward - along), Math.cos(toward - along)))).toBeLessThan(0.45)
    const fromEdge = Math.min(tip[0], box.w - tip[0], tip[1], box.h - tip[1])
    expect(fromEdge).toBeGreaterThanOrEqual(0)
    expect(fromEdge).toBeLessThanOrEqual(6)
  })

  it("keeps room inside the box for a tail to a mouth inside it", () => {
    const box = { w: 400, h: 300 }
    const mouth = [200, 300] as const
    const { strokes } = lettered({ text: "Speech", tail: mouth }, box)
    const tip = strokes[0]!.tip!
    const bottom = strokes[0]!.bounds.y + strokes[0]!.bounds.h
    expect(Math.hypot(mouth[0] - tip[0], mouth[1] - tip[1])).toBeLessThanOrEqual(26)
    expect(bottom).toBeLessThanOrEqual(box.h + 1)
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
    expect(lettered().strokes[0]!.tip).toBeUndefined()
    const caption = lettered({ style: "narration", tail: [400, 360] }).strokes
    expect(caption).toHaveLength(1)
    expect(caption[0]!.tip).toBeUndefined()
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
    const short = drawn({ text: "Hả?" }, {})[0]!
    const long = drawn({ text: words }, {})[0]!
    expect(long.plot.x[1]! - long.plot.x[0]!).toBeGreaterThan(short.plot.x[1]! - short.plot.x[0]!)
    expect(long.text!.chars).not.toBe(short.text!.chars)
  })

  it("refuses a box too small at the smallest lettering, naming its width and offering a shorter line", () => {
    const error = refusal({ text: words }, { w: 120, h: 80 })
    expect(error.message).toMatch(/^balloon: give a box at least \d{1,7} px wide\. Or shorten the line\.$/)
  })

  it.each([
    [{ w: 300, h: 180 }, "Speech", "speech", [150, 260]],
    [{ w: 300, h: 180 }, "Thought", "thought", [100, 260]],
    [{ w: 260, h: 200 }, "SHOUT!", "shout", [50, 280]],
    [{ w: 300, h: 180 }, "whisper...", "whisper", [200, 260]],
    [{ w: 360, h: 140 }, "That night, it rained.", "narration", []],
    [{ w: 300, h: 180 }, "Radio check.", "radio", [300, 260]],
    [{ w: 400, h: 120 }, "SHOUT!", "shout", [50, 280]],
    [{ w: 300, h: 110 }, "Thought", "thought", [100, 260]],
    [{ w: 250, h: 150 }, "You're too slow!", "shout", [300, 200]],
    [{ w: 733, h: 60 }, "Tết năm ấy, bánh chưng méo nhất lại ngon nhất.", "narration", []],
    [{ w: 138, h: 119 }, "Let's go home.", "speech", [-15, 126]],
    [{ w: 359, h: 141 }, "Không sao, năm sau con sẽ gói đẹp hơn.", "speech", [530, 68]],
  ] as const)("lands in %o and fills it", (box, text, kind, tail) => {
    const { theme } = style("neutral")!
    const tree = block("balloon", { text, style: kind, tail }, { theme, size: formats[0]!.size, room: box })
    const sizing = (tree.props as { sizing: { minW: number; minH: number } }).sizing
    expect(sizing.minW).toBeLessThanOrEqual(box.w)
    expect(sizing.minH).toBeLessThanOrEqual(box.h)
    const [outline] = drawn({ text, style: kind, tail }, box)
    const [w, h] = [outline!.plot.x[1]! - outline!.plot.x[0]!, outline!.plot.y[1]! - outline!.plot.y[0]!]
    expect(Math.max(w / box.w, h / box.h)).toBeGreaterThan(0.6)
  })

  it.each(["speech", "thought", "shout", "whisper", "radio", "narration"])(
    "draws a %s balloon in its own smallest box, at readable lettering",
    (kind) => {
      const { theme } = style("neutral")!
      const props = { text: words, style: kind, tail: [40, 400] }
      const sizingAt = (box: { w: number; h?: number }) =>
        (
          block("balloon", props, { theme, size: formats[0]!.size, room: box }).props as {
            sizing: { minW: number; minH: number }
          }
        ).sizing
      const narrowest = sizingAt(room).minW
      const least = drawn(props, { w: narrowest, h: sizingAt({ w: narrowest }).minH })
      expect(least[0]!.text!.spans[0]!.size).toBeGreaterThanOrEqual(24)
    },
  )

  it("asks a flat box for the least height one line of its words needs", () => {
    const { theme } = style("neutral")!
    const props = { text: "Finally, lunch!", style: "speech", tail: [-156, 44] }
    const tree = block("balloon", props, { theme, size: formats[0]!.size, room: { w: 351, h: 89 } })
    const { minH } = (tree.props as { sizing: { minW: number; minH: number } }).sizing
    expect(minH).toBeLessThan(55)
    expect(refusal(props, { w: 351, h: 30 })).toMatchObject({
      field: "box.h",
      message: `balloon is at least ${String(minH)} px tall at this width. Give box.h of ${String(minH)} or more. Or shorten the line.`,
    })
  })

  it("lowers the smallest box to what the words need at the smallest lettering", () => {
    const { theme } = style("neutral")!
    const tree = block(
      "balloon",
      { text: "Thought", style: "thought", tail: [100, 260] },
      {
        theme,
        size: formats[0]!.size,
        room: { w: 300, h: 180 },
      },
    )
    const sizing = (tree.props as { sizing: { minW: number; minH: number } }).sizing
    expect(sizing.minH).toBeLessThan(90)
    expect(sizing.minW).toBeLessThan(150)
  })

  it("refuses a beat longer than a balloon holds", () => {
    const error = refusal({ text: "Khoan đã.", then: Array.from({ length: 5 }, () => words).join(" ") })
    expect(error.field).toBe("then")
    expect(error.message).toBe(
      "balloon: a balloon holds up to 240 characters and this has 269. Split the words into two balloons.",
    )
  })

  it.each(["", "   "])("names empty words %j as the fault rather than a box of 0 x 0 px", (text) => {
    expect(refusal({ text, style: "narration" }, { w: 200, h: 90 })).toMatchObject({
      field: "text",
      message: "balloon: the text is empty. Give the words the balloon says.",
    })
  })
})

describe("a box flatter than an oval", () => {
  const flat = { w: 351, h: 72 }
  const line = "Finally, lunch!"
  const outlineOf = (kind: string, box: { w: number; h: number }, tail: readonly number[] = []) => {
    const shapes = drawn({ text: line, style: kind, tail }, box)
    return { outline: shapes[0]!, shapes }
  }
  const spanOf = ({ plot }: Shape) => ({ w: plot.x[1]! - plot.x[0]!, h: plot.y[1]! - plot.y[0]! })

  it.each(["speech", "thought", "shout", "whisper", "radio"])(
    "letters a %s balloon as one wide flat line at readable size",
    (kind) => {
      const { outline } = outlineOf(kind, flat)
      const { w, h } = spanOf(outline)
      expect(outline.plot.x[0]).toBeGreaterThanOrEqual(-1)
      expect(outline.plot.x[1]).toBeLessThanOrEqual(flat.w + 1)
      expect(outline.plot.y[0]).toBeGreaterThanOrEqual(-1)
      expect(outline.plot.y[1]).toBeLessThanOrEqual(flat.h + 1)
      expect(w / h).toBeGreaterThan(1 / 0.55)
      expect(w / flat.w).toBeGreaterThan(0.6)
      expect(outline.text!.chars).toBe(line)
      expect(outline.text!.spans[0]!.size).toBeGreaterThanOrEqual(24)
    },
  )

  it.each([["speech"], ["whisper"]])(
    "rounds both ends of a flat %s balloon with arcs joined by straight sides",
    (kind) => {
      const { outline } = outlineOf(kind, flat)
      expect(outline.d.match(/A/g)!.length).toBeGreaterThanOrEqual(2)
      expect(outline.d).toMatch(/L/)
    },
  )

  it.each([
    [60, 120],
    [300, 120],
    [-40, 30],
  ])("aims a flat speech tail at a mouth at %i, %i", (mx, my) => {
    const box = { w: 351, h: 90 }
    const tail = [mx, my]
    const shapes = drawn({ text: line, style: "speech", tail }, box)
    const { d, plot } = shapes[0]!
    const points = [...d.matchAll(/(-?[\d.]{1,12}) (-?[\d.]{1,12})/g)].map(([, x, y]) => [
      plot.x[0]! + Number(x) * (plot.x[1]! - plot.x[0]!),
      box.h - (plot.y[1]! - Number(y) * (plot.y[1]! - plot.y[0]!)),
    ])
    const centre = [box.w / 2, box.h / 2]
    const far = points.reduce((best, p) =>
      Math.hypot(p[0]! - mx, p[1]! - my) < Math.hypot(best[0]! - mx, best[1]! - my) ? p : best,
    )
    const toward = Math.atan2(my - centre[1]!, mx - centre[0]!)
    const tip = Math.atan2(far[1]! - centre[1]!, far[0]! - centre[0]!)
    expect(Math.abs(Math.atan2(Math.sin(tip - toward), Math.cos(tip - toward)))).toBeLessThan(0.9)
  })

  it.each(["speech", "thought", "shout", "whisper", "radio"])(
    "lands a flat %s balloon in its least height at three widths, still pointing at the speaker",
    (kind) => {
      const { theme } = style("neutral")!
      for (const w of [280, 420, 640]) {
        const props = { text: "Is he coming back?", style: kind, tail: [w * 0.3, 400] }
        const tree = block("balloon", props, { theme, size: formats[0]!.size, room: { w, h: 400 } })
        const h = (tree.props as { sizing: { minH: number } }).sizing.minH
        expect(h / w).toBeLessThan(0.55)
        const [outline] = drawn(props, { w, h })
        expect(outline!.text!.spans[0]!.size).toBeGreaterThanOrEqual(24)
        if (kind !== "thought") expect(outline!.plot.y[0]).toBeLessThan(4)
        else expect(drawn(props, { w, h: h + 30 }).length).toBeGreaterThan(1)
      }
    },
  )

  it("keeps a round oval where an oval fits", () => {
    const { outline } = outlineOf("speech", { w: 300, h: 180 })
    expect(outline.d).not.toMatch(/L/)
  })
})
