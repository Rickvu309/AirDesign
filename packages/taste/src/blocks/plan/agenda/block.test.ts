import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { drawnNotes } from "../../../testing/drawn-notes.js"

const estimate = doom.measureWith({})
const { theme } = styles.find(({ id }) => id === "consulting")!
const { size } = formats[0]!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Drawn = { readonly name: string; readonly box: Box; readonly node: doom.Node }

function drawn(props: object, room?: { readonly w: number }) {
  const placed = block("agenda", props, { theme, size, ...(room === undefined ? {} : { room }) })
  const roomed =
    room === undefined
      ? placed
      : { ...placed, props: { ...(placed.props as doom.Props), box: { ...(placed.props as doom.Props).box, ...room } } }
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [roomed] }] })
  const layers: Drawn[] = []
  const walk = (nodes: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of nodes) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      layers.push({ name: doom.propOf(stored, "name") ?? "", box, node: stored })
      walk(node.children, box)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  const all = (name: string) => layers.filter((layer) => layer.name === name).toSorted((a, b) => a.box.y - b.box.y)
  const one = (name: string) => {
    const found = all(name)
    expect(found, name).toHaveLength(1)
    return found[0]!
  }
  const words = (node: doom.Node) => doom.propOf(node, "text")!
  return {
    at: (name: string) => one(name).box,
    boxes: (name: string) => all(name).map(({ box }) => box),
    has: (name: string) => layers.some((layer) => layer.name === name),
    text: (name: string) => words(one(name).node).chars,
    texts: (name: string) => all(name).map(({ node }) => words(node).chars),
    aligns: (name: string) => all(name).flatMap(({ node }) => words(node).paras.map((para) => para.align ?? "left")),
    inks: (name: string) => all(name).map(({ node }) => words(node).spans[0]?.color),
    fills: (name: string) =>
      all(name).map(({ node }) => {
        const paint = doom.propOf(node, "fills")?.[0]
        return paint?.kind === "solid" ? paint.color : undefined
      }),
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const board = {
  items: [
    { topic: "Nordic pilot results", time: "20 min", lead: "Ana", purpose: "Information" },
    { topic: "Benelux launch and store plan", time: "25 min", lead: "Jonas", purpose: "Information" },
    { topic: "Germany entry decision", time: "30 min", lead: "Lea", purpose: "Decision" },
    { topic: "Germany hiring plan", time: "15 min", lead: "Jonas", purpose: "Discussion" },
  ],
  focus: "",
}

const contents = {
  items: ["Where we stand", "The Benelux launch", "Germany entry decision"].map((topic) => ({ topic })),
  focus: "",
}

const right = (box: Box) => box.x + box.w

describe("the agenda block", () => {
  it("numbers the items in the order given and names each topic beside its number", () => {
    const map = drawn(board)
    expect(map.texts("Number")).toEqual(["1", "2", "3", "4"])
    expect(map.texts("Topic")).toEqual(board.items.map(({ topic }) => topic))
    expect(map.at("Item: Nordic pilot results").y).toBeLessThan(map.at("Item: Germany hiring plan").y)
    expect(map.boxes("Topic")[0]!.x).toBeGreaterThan(right(map.boxes("Number")[0]!))
    expect(map.problems()).toEqual([])
  })

  it("sets every item's time, lead and purpose under its own topic, nearer that topic than the next one", () => {
    const map = drawn(board)
    expect(map.texts("Detail")).toEqual([
      "20\u00a0min, Ana, Information",
      "25\u00a0min, Jonas, Information",
      "30\u00a0min, Lea, Decision",
      "15\u00a0min, Jonas, Discussion",
    ])
    const topics = map.boxes("Topic")
    const asides = map.boxes("Detail")
    expect(new Set(asides.map(({ x }) => Math.round(x)))).toHaveLength(1)
    expect(asides[0]!.x).toBeCloseTo(topics[0]!.x)
    const own = asides.map(({ y }, at) => y - topics[at]!.y)
    const next = topics.slice(1).map(({ y }, at) => y - topics[at]!.y)
    expect(Math.max(...own)).toBeLessThan(Math.min(...next))
  })

  it("holds the same pitch between items when one topic wraps to a second line", () => {
    const map = drawn(
      {
        ...board,
        items: [
          board.items[0]!,
          { ...board.items[1]!, topic: "Benelux launch, forty stores by the end of the third quarter" },
          board.items[2]!,
          board.items[3]!,
        ],
      },
      { w: 624 },
    )
    const topics = map.boxes("Topic")
    const tops = topics.map(({ y }) => y)
    const extra = topics[1]!.h - topics[0]!.h
    expect(extra).toBeGreaterThan(0)
    expect(tops[3]! - tops[2]!).toBeCloseTo(tops[1]! - tops[0]!)
    expect(tops[2]! - tops[1]!).toBeCloseTo(tops[1]! - tops[0]! + extra)
    expect(map.problems()).toEqual([])
  })

  it("drops the detail line when no item carries a time, a lead or a purpose", () => {
    const map = drawn(contents)
    expect(map.has("Detail")).toBe(false)
    expect(map.texts("Topic")).toEqual(contents.items.map(({ topic }) => topic))
    expect(map.problems()).toEqual([])
  })

  it("prints only the slots an item gives when it is missing a time, a lead or a purpose", () => {
    const map = drawn({
      ...board,
      items: [board.items[0]!, { topic: "Germany entry decision", time: "", lead: "Lea", purpose: "" }],
    })
    expect(map.texts("Detail")[1]).toBe("Lea")
  })

  it("lights the item in focus, mutes the rest, and leaves every item plain with no focus", () => {
    const lit = drawn({ ...board, focus: "Germany entry decision" })
    expect(lit.inks("Topic")).toEqual([{ var: "text2" }, { var: "text2" }, { var: "accent1" }, { var: "text2" }])
    expect(lit.fills("Number")[2]).toEqual({ var: "accent1" })
    expect(lit.fills("Number")[0]).not.toEqual(lit.fills("Number")[2])
    const plain = drawn(board)
    expect(new Set(plain.inks("Topic").map((ink) => JSON.stringify(ink)))).toHaveLength(1)
    expect(new Set(plain.fills("Number").map((fill) => JSON.stringify(fill)))).toHaveLength(1)
  })

  it("draws every item in the same place on each repeat, changing only which one is marked", () => {
    const places = (focus: string) => [
      ...drawn({ ...board, focus }).boxes("Topic"),
      ...drawn({ ...board, focus }).boxes("Detail"),
      ...drawn({ ...board, focus }).boxes("Number"),
    ]
    for (const focus of board.items.map(({ topic }) => topic))
      expect(places(focus), focus).toEqual(places("Germany entry decision"))
  })

  it("draws its default agenda and the narrowest agenda it allows with no problems", () => {
    expect(drawn({}).problems()).toEqual([])
    expect(drawn({}, { w: 624 }).problems()).toEqual([])
    expect(drawn(contents, { w: 624 }).problems()).toEqual([])
  })

  it.each([
    [{ items: [] }, "items", "1 to 12"],
    [{ focus: "Germany" }, "focus", "Germany entry decision"],
  ])("refuses %j, naming %s", (change, field, said) => {
    expect(() => block("agenda", { ...board, ...change }, { theme, size })).toThrow(
      expect.objectContaining({ field, message: expect.stringContaining(said) }),
    )
  })

  it("notes one item and more than seven, draws them, and refuses more than a slide's body holds", () => {
    const items = (count: number) => ({
      items: Array.from({ length: count }, (_, at) => ({ topic: `Market ${String(at + 1)}` })),
      focus: "",
    })
    expect(drawnNotes("agenda", items(7))).toMatchObject({ notes: [], problems: [] })
    for (const [count, said] of [
      [1, "not an agenda"],
      [8, "8 items"],
      [9, "Group the topics"],
    ] as const)
      expect(drawnNotes("agenda", items(count)), said).toMatchObject({
        notes: [{ field: "items", code: "block-count", note: expect.stringContaining(said) }],
        problems: [],
      })
    expect(() => drawn(items(12))).toThrow(expect.objectContaining({ field: "box" }))
  })
})
