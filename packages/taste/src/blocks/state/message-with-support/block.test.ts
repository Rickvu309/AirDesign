import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { problemsWithoutIcons } from "../../../testing/icons.js"
import { drawnNotes, noted, saysOf } from "../../../testing/drawn-notes.js"

const estimate = doom.measureWith({})
const { size } = formats[0]!
const themeOf = (id: string) => styles.find((style) => style.id === id)!.theme

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object, look = "neutral", room?: { readonly w: number }) {
  const theme = themeOf(look)
  const placed = block("message-with-support", props, { theme, size, ...(room === undefined ? {} : { room }) })
  const roomed =
    room === undefined
      ? placed
      : { ...placed, props: { ...(placed.props as doom.Props), box: { ...(placed.props as doom.Props).box, ...room } } }
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [roomed] }] })
  const boxes = new Map<string, Box>()
  const sizes = new Map<string, number>()
  const lines = new Map<string, number>()
  const walk = (resolved: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }, path: string) => {
    for (const node of resolved) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const name = `${path}${doom.propOf(grown.doom.nodes.get(node.id as doom.NodeId), "name") ?? ""}`
      boxes.set(name, box)
      const run = node.text?.lines.flatMap((line) => line.runs).find((each) => each.text.trim() !== "")
      if (run !== undefined) sizes.set(name, run.size)
      if (node.text !== null) lines.set(name, node.text.lines.length)
      walk(node.children, box, `${name}/`)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 }, "")
  const named = (pattern: RegExp) => [...boxes].filter(([name]) => pattern.test(name)).map(([, box]) => box)
  return {
    supports: named(/^Message with support\/Supports\/Support: [^/]+$/),
    headings: named(/^Message with support\/Supports\/Support: [^/]+\/(Header\/)?Heading$/),
    bodies: named(/^Message with support\/Supports\/Support: [^/]+\/Body$/),
    icons: named(/\/Icon$/),
    lines: (pattern: RegExp) => [...lines].filter(([name]) => pattern.test(name)).map(([, count]) => count),
    size: (name: string) => sizes.get(name),
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const supports = [
  { heading: "Strong demand", body: "Shoppers in our Antwerp pilot spend 18% more per visit", icon: "" },
  { heading: "Costs we already know well", body: "Rents and wages come within 5% of our Nordic stores", icon: "" },
  { heading: "Ready supply", body: "Our Hamburg depot can reach every store within one day", icon: "" },
]
const withIcons = (...names: readonly string[]) =>
  supports.map((support, at) => ({ ...support, icon: names[at] ?? "" }))

const headingLines = /\/Support: [^/]+\/Heading$/

describe("message with support", () => {
  it.each([
    ["one line, as the sample's headings take", {}, undefined, [1, 1, 1]],
    ["two lines, where one heading wraps", { supports }, 1200, [1, 2, 1]],
    [
      "three lines, where a heading of three words wraps to three",
      { supports: [...supports, { heading: "Loyal staff", body: "Nine in ten managers move with us", icon: "" }] },
      1200,
      [1, 3, 1, 1],
    ],
  ] as const)(
    "holds each support's heading and body in one card, every heading band %s, so the bodies start level",
    (_, props, width, wrapped) => {
      const drawing = drawn(props, "neutral", width === undefined ? undefined : { w: width })
      expect(drawing.lines(headingLines)).toEqual(wrapped)
      expect(new Set(drawing.supports.map(({ w, h }) => `${String(w)}x${String(h)}`)).size).toBe(1)
      expect(new Set(drawing.headings.map(({ h }) => h)).size).toBe(1)
      expect(new Set(drawing.bodies.map(({ y }) => y)).size).toBe(1)
      drawing.supports.forEach((card, at) => {
        const [heading, body] = [drawing.headings[at]!, drawing.bodies[at]!]
        expect(heading.y).toBeGreaterThan(card.y)
        expect(body.y).toBeGreaterThan(heading.y + heading.h)
        expect(body.y + body.h).toBeLessThan(card.y + card.h)
      })
      expect(drawing.problems()).toEqual([])
    },
  )

  it.each([2, 3, 4])("draws %i supports in equal columns", (count) => {
    const drawing = drawn({
      supports: [...supports, { heading: "Loyal staff", body: "Nine in ten managers move with us", icon: "" }].slice(
        0,
        count,
      ),
    })
    expect(drawing.supports).toHaveLength(count)
    expect(new Set(drawing.supports.map(({ w }) => w)).size).toBe(1)
    expect(drawing.problems()).toEqual([])
  })

  it("sets the message larger than every support heading, and each body at its heading's size", () => {
    for (const { id } of styles) {
      const drawing = drawn({}, id)
      const heading = drawing.size("Message with support/Supports/Support: Strong demand/Heading")!
      expect(drawing.size("Message with support/Message")!, id).toBeGreaterThan(heading)
      expect(drawing.size("Message with support/Supports/Support: Strong demand/Body")!, id).toBe(heading)
    }
  })

  it("drops the bodies of every support when every body is empty", () => {
    const drawing = drawn({ supports: supports.map((support) => ({ ...support, body: "" })) })
    expect(drawing.supports).toHaveLength(3)
    expect(drawing.bodies).toEqual([])
    expect(drawing.problems()).toEqual([])
  })

  it("draws one icon per support from one set, and draws well without them", () => {
    const iconed = { supports: withIcons("trending-up", "wallet", "truck") }
    const drawing = drawn(iconed)
    expect(drawing.icons).toHaveLength(3)
    expect(new Set(drawing.icons.map(({ y }) => y)).size).toBe(1)
    expect(drawing.problems()).toEqual([])
    expect(problemsWithoutIcons("message-with-support", iconed)).toEqual([])
    expect(drawn({}).icons).toEqual([])
  })

  const refused = (props: object) => () => block("message-with-support", props, { theme: themeOf("neutral"), size })

  it.each([
    ["no supports", { supports: [] }, /supports must be a list of 1 to 8/],
    [
      "a support with no heading",
      { supports: [supports[0], { ...supports[1], heading: " " }, supports[2]] },
      /support 2 a heading/,
    ],
    ["a name that is no icon", { supports: withIcons("wallet", "truck", "Big Truck") }, /no icon name/],
    ["an empty message", { message: "" }, /write the message/],
  ])("refuses %s, naming the property and what to do", (_, props, message) => {
    expect(refused(props)).toThrow(message)
  })

  it("adds no note to its own sample", () => {
    expect(drawnNotes("message-with-support", {}).notes).toEqual([])
  })

  it.each([
    ["one support", { supports: supports.slice(0, 1) }, [noted("supports", "block-count", "one support")]],
    [
      "eight supports",
      { supports: Array.from({ length: 8 }, (_, at) => ({ ...supports[at % 3]!, heading: `Reason ${String(at)}` })) },
      [noted("supports", "block-count", "8 supports")],
    ],
    [
      "a body for some supports only",
      { supports: [supports[0], { ...supports[1], body: "" }, supports[2]] },
      [noted("supports", "block-form", "have a body and some do not")],
    ],
    [
      "icons for some supports only",
      { supports: withIcons("wallet", "", "truck") },
      [noted("supports", "block-form", "have an icon and some do not")],
    ],
    [
      "icons from two sets",
      { supports: withIcons("wallet", "truck", "tabler/home") },
      [noted("supports", "block-form", "more than one icon set")],
    ],
  ])("notes %s and draws it", (_, props, expected) => {
    const { notes, problems } = drawnNotes("message-with-support", props)
    expect(saysOf(notes, expected)).toEqual(expected)
    expect(problems).toEqual([])
  })

  it("sets five supports in two rows of up to three, and keeps an icon on the support that has one", () => {
    const five = Array.from({ length: 5 }, (_, at) => ({ ...supports[0]!, heading: `Reason ${String(at)}` }))
    const cards = drawn({ supports: five }).supports
    expect(new Set(cards.map(({ y }) => y)).size).toBe(2)
    expect(cards.map(({ x }) => cards.filter((card) => card.x === x).length)).toEqual([2, 2, 1, 2, 2])
    const mixed = drawn({ supports: withIcons("", "truck") })
    expect(mixed.icons).toHaveLength(1)
    expect(mixed.icons[0]!.x).toBeGreaterThan(mixed.supports[1]!.x)
    expect(mixed.icons[0]!.x).toBeLessThan(mixed.supports[2]!.x)
  })
})
