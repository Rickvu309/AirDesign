import { describe, expect, it } from "vitest"
import { type Layout, type Theme, bakeLayout, layoutProblems, propOf, resolveSlide, solveLayout } from "../index.js"
import { land } from "../testing/sample-deck.js"
import type { Doom } from "../model/doom.js"
import { type TreeNode, doomFromTree } from "../history/doom-tree.js"
import type { Geometry } from "../model/geometry.js"
import type { NodeId } from "../model/ids.js"
import type { Resolved } from "../model/resolved.js"
import { laneRoom } from "../layout/graph-routes.js"
import {
  column,
  label,
  measure,
  padding,
  plainTheme,
  row,
  spot,
  words as textWords,
} from "../testing/doom-fixtures-art.js"
import { rules } from "../testing/problem-rules.js"

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Point = { readonly x: number; readonly y: number }
type Site = "t" | "r" | "b" | "l"
type Graph = Extract<Layout, { mode: "graph" }>

const graph = (layout: Partial<Graph> & Pick<Graph, "direction" | "arrange">): Graph => ({
  mode: "graph",
  rankGap: 48,
  gap: 8,
  padding: padding(0),
  ...layout,
})
const frame = (layout: Graph, children: readonly TreeNode[], box = spot(0, 0, 1680, 680)): TreeNode => ({
  type: "frame",
  name: "graph",
  props: { box, layout },
  children,
})
const words = (name: string, chars: string, props: object = {}) =>
  label(
    name,
    chars,
    { sizing: { w: "fill", h: "fixed" }, ...props },
    { padding: padding(16), paras: [{ wrap: "pretty" }] },
  )
const edge = (
  from: string,
  to: string,
  sites: readonly [Site, Site],
  own: { readonly along?: number; readonly lane?: number; readonly text?: string } = {},
): TreeNode => ({
  type: "shape",
  name: `${from} to ${to}`,
  props: (ids) => ({
    box: spot(0, 0, 1, 1),
    strokes: [{ kind: "solid", color: { var: "text2" } }],
    stroke: { weight: 3, align: "center", dash: "solid" },
    ...(own.text === undefined ? {} : { text: textWords(own.text, { resize: "widthAndHeight" }) }),
    geometry: {
      kind: "line",
      start: { node: ids[from]!, site: sites[0], ...(own.along === undefined ? {} : { along: own.along }) },
      end: { node: ids[to]!, site: sites[1] },
      route: "elbow",
      arrows: ["none", "triangle"],
      ...(own.lane === undefined ? {} : { channels: [{ axis: "y", at: own.lane }] }),
    } satisfies Geometry,
  }),
})

function solved(tree: TreeNode, theme: Theme = plainTheme) {
  const grown = doomFromTree({ theme, slides: [{ children: [tree] }] })
  return laidOut(grown.doom, grown.slides[0]!, grown.ids)
}

function laidOut(doom: Doom, slide: NodeId, ids: Readonly<Record<string, NodeId>>) {
  const boxes = solveLayout(doom, slide, measure)
  const at = (name: string): Box => {
    const id = ids[name]!
    const own = boxes.get(id)
    if (own === undefined) throw new Error(`no box for ${name}`)
    const up = propOf(doom.nodes.get(id), "parent")
    if (up == null || up.id === slide) return own
    const holder = Object.entries(ids).find(([, value]) => value === up.id)![0]
    const outer = at(holder)
    return { x: outer.x + own.x, y: outer.y + own.y, w: own.w, h: own.h }
  }
  const lines = new Map<string, readonly Point[]>()
  const walk = (list: readonly Resolved[], x: number, y: number) => {
    for (const each of list) {
      if (each.geometry?.kind === "line") {
        const name = Object.entries(ids).find(([, value]) => value === each.id)![0]
        lines.set(
          name,
          each.geometry.points.map((point) => ({ x: x + each.box.x + point.x, y: y + each.box.y + point.y })),
        )
      }
      walk(each.children, x + each.box.x, y + each.box.y)
    }
  }
  walk(resolveSlide(doom, slide, measure), 0, 0)
  const problems = layoutProblems(doom, [slide], measure, rules)
  return { doom, slide, ids, at, route: (name: string) => lines.get(name)!, problems }
}

const middle = (box: Box) => box.y + box.h / 2
const centre = (box: Box) => box.x + box.w / 2
const right = (box: Box) => box.x + box.w
const bottom = (box: Box) => box.y + box.h

type Item = { readonly text: string; readonly children?: readonly Item[] }
const question: Item = {
  text: "Why do so few managers open the sales dashboard?",
  children: [
    {
      text: "They do not know it exists",
      children: [
        { text: "It is missing from manager onboarding" },
        { text: "The launch email reached team leads only" },
      ],
    },
    {
      text: "They know it but do not use it",
      children: [
        {
          text: "They do not trust the numbers",
          children: [
            { text: "Bookings count at signature, finance at payment: 12 of 12 accounts" },
            { text: "Refunds arrive a week late" },
          ],
        },
        { text: "It is slow to load" },
        { text: "It answers questions they do not ask" },
      ],
    },
  ],
}

function issueTree(box = spot(0, 0, 1680, 680)): TreeNode {
  const nodes: TreeNode[] = []
  const lines: TreeNode[] = []
  const walk = (item: Item, depth: number, parent: string | null) => {
    const kids = item.children ?? []
    if (kids.length === 0)
      nodes.push({
        type: "frame",
        name: `${item.text} row`,
        props: {
          box: spot(0, 0, 10, 10),
          sizing: { w: "fill", h: "hug" },
          layout: row({}, 24),
          graph: { rank: depth, span: 4 - depth },
        },
        children: [
          words(item.text, item.text),
          label(`${item.text} status`, "Open", { box: spot(0, 0, 170, 10), sizing: { w: "fixed", h: "fill" } }),
        ],
      })
    else nodes.push(words(item.text, item.text, { graph: { rank: depth } }))
    if (parent !== null) lines.push(edge(parent, item.text, ["r", "l"]))
    for (const kid of kids) walk(kid, depth + 1, item.text)
  }
  walk(question, 0, null)
  return frame(
    graph({ direction: "right", arrange: "tree", ranks: [{ px: 240 }, { px: 240 }, { px: 240 }, { fr: 1 }] }),
    [...nodes, ...lines],
    box,
  )
}

const leaves = (item: Item): readonly string[] =>
  (item.children ?? []).length === 0 ? [item.text] : (item.children ?? []).flatMap(leaves)
const parents = (item: Item): readonly Item[] =>
  (item.children ?? []).length === 0 ? [] : [item, ...(item.children ?? []).flatMap(parents)]

describe("a graph laid out as a tree", () => {
  it("centres each parent on its first and last children and puts deeper branches further apart", () => {
    const tree = solved(issueTree())
    for (const parent of parents(question)) {
      const kids = parent.children!.map((kid) => tree.at(kid.text))
      expect(middle(tree.at(parent.text))).toBeCloseTo((middle(kids[0]!) + middle(kids[kids.length - 1]!)) / 2)
    }
    const block = (item: Item) => ((item.children ?? []).length === 0 ? `${item.text} row` : item.text)
    const apart = (one: Item, two: Item) => tree.at(block(two)).y - bottom(tree.at(block(one)))
    const [known, unused] = question.children!
    expect(apart(known!.children![0]!, known!.children![1]!)).toBeCloseTo(8)
    expect(tree.at(block(unused!.children![2]!)).y - bottom(tree.at(block(unused!.children![1]!)))).toBeCloseTo(16)
    expect(tree.problems).toEqual([])
  })

  it("gives each depth its own column and runs every leaf to the right edge, so the statuses line up", () => {
    const tree = solved(issueTree())
    expect(tree.at(question.text)).toMatchObject({ x: 0, w: 240 })
    expect(tree.at("They do not know it exists")).toMatchObject({ x: 288, w: 240 })
    expect(tree.at("They do not trust the numbers")).toMatchObject({ x: 576, w: 240 })
    expect(tree.at("It is slow to load row")).toMatchObject({ x: 576, w: 1104 })
    expect(tree.at("Refunds arrive a week late row")).toMatchObject({ x: 864, w: 816 })
    for (const leaf of leaves(question)) expect(right(tree.at(`${leaf} status`))).toBeCloseTo(1680)
  })

  it("joins a parent to its children through one lane in the middle of the gap", () => {
    const tree = solved(issueTree())
    const route = tree.route("They know it but do not use it to It answers questions they do not ask")
    expect(route.map((point) => point.x)).toEqual([528, 552, 552, 576])
    expect(route[0]!.y).toBeCloseTo(middle(tree.at("They know it but do not use it")))
    expect(route[3]!.y).toBeCloseTo(middle(tree.at("It answers questions they do not ask")))
  })

  it("lays the tree out again when its frame narrows, with no problems", () => {
    const wide = solved(issueTree())
    const narrow = solved(issueTree(spot(0, 0, 1248, 680)))
    expect(narrow.at("Refunds arrive a week late row").w).toBeCloseTo(816 - 432)
    expect(narrow.at("Bookings count at signature, finance at payment: 12 of 12 accounts").h).toBeGreaterThan(
      wide.at("Bookings count at signature, finance at payment: 12 of 12 accounts").h,
    )
    expect(narrow.problems).toEqual([])
  })
})

const steps = [
  ["Take the order", "Stores, web and app feed one queue"],
  ["Pick and pack", "Warehouse team, within two hours"],
  ["Hand to carrier", "Two carriers, one pickup a day, collected at noon from the back dock"],
  ["Deliver", "Next day for 94% of parcels"],
  ["Ask for a review", "One email, two days after delivery"],
] as const

const flow = (box = spot(0, 0, 1680, 680)) =>
  frame(
    graph({ direction: "right", arrange: "tree", ranks: steps.map(() => ({ fr: 1 })), rankGap: 72, gap: 0 }),
    [
      ...steps.map(([name, how], rank): TreeNode => ({
        type: "frame",
        name: `${name} step`,
        props: {
          box: spot(0, 0, 10, 10),
          sizing: { w: "fill", h: "hug" },
          layout: column({}, 24),
          graph: { rank },
        },
        children: [words(name, `**${name}**`), words(`${name} how`, how)],
      })),
      ...steps.slice(1).map(([name], at) => edge(steps[at]![0], name, ["r", "l"])),
    ],
    box,
  )

describe("a graph of steps in a row", () => {
  it("shares the width in equal steps and keeps every arrow straight", () => {
    const steps5 = solved(flow())
    const width = (1680 - 4 * 72) / 5
    steps.forEach(([name], at) => {
      expect(steps5.at(name)).toMatchObject({ x: at * (width + 72), w: width })
      expect(middle(steps5.at(name))).toBeCloseTo(middle(steps5.at(steps[0][0])))
    })
    steps.slice(1).forEach(([name], at) => expect(steps5.route(`${steps[at]![0]} to ${name}`)).toHaveLength(2))
    expect(steps5.at("Hand to carrier how").h).toBeGreaterThan(steps5.at("Deliver how").h)
    expect(steps5.problems).toEqual([])
  })
})

const layers = [
  ["Clients", ["Web app", "Mobile app"]],
  ["Edge", ["API gateway"]],
  ["Services", ["Orders", "Payments", "Accounts"]],
  ["Data", ["Orders DB", "Ledger", "Users DB"]],
] as const
const links = [
  ["Web app", "API gateway"],
  ["Mobile app", "API gateway"],
  ["API gateway", "Orders"],
  ["API gateway", "Payments"],
  ["API gateway", "Accounts"],
  ["Orders", "Orders DB"],
  ["Payments", "Ledger"],
  ["Accounts", "Users DB"],
] as const

const system = (
  sizing?: { readonly w: "fixed"; readonly h: "hug" },
  says?: (from: string, to: string) => string,
): TreeNode => {
  const drawn = frame(
    graph({ direction: "down", arrange: "ranks", gap: 64, padding: padding(0, 0, 0, 160) }),
    [
      ...layers.flatMap(([layer, boxes], rank): TreeNode[] => [
        label(layer, layer, {
          box: spot(0, 0, 136, 10),
          sizing: { w: "fixed", h: "fill" },
          graph: { rank, heading: true },
        }),
        ...boxes.map((name) => words(name, name, { sizing: { w: "fill", h: "fill" }, graph: { rank } })),
      ]),
      ...links.map(([from, to]) => edge(from, to, ["b", "t"], says === undefined ? {} : { text: says(from, to) })),
    ],
    spot(0, 0, 1176, 680),
  )
  return sizing === undefined ? drawn : { ...drawn, props: { ...drawn.props, sizing } }
}

describe("a graph laid out in ranks", () => {
  it("shares the width by the fullest rank, centres each rank and spreads the ranks down the frame", () => {
    const drawn = solved(system())
    const width = (1016 - 2 * 64) / 3
    for (const name of ["Orders", "Payments", "Accounts", "Web app", "API gateway"])
      expect(drawn.at(name).w).toBeCloseTo(width)
    expect(drawn.at("Orders").x).toBeCloseTo(160)
    expect(centre(drawn.at("API gateway"))).toBeCloseTo(160 + 1016 / 2)
    expect(drawn.at("Mobile app").x - right(drawn.at("Web app"))).toBeCloseTo(64)
    expect(centre(drawn.at("Web app")) + centre(drawn.at("Mobile app"))).toBeCloseTo(2 * (160 + 1016 / 2))
    expect(drawn.at("Orders DB").y + drawn.at("Orders DB").h).toBeCloseTo(680)
    const gaps = [
      drawn.at("API gateway").y - bottom(drawn.at("Web app")),
      drawn.at("Orders").y - bottom(drawn.at("API gateway")),
    ]
    expect(gaps[0]).toBeCloseTo(gaps[1]!)
    expect(drawn.at("Edge")).toMatchObject({ x: 0, y: drawn.at("API gateway").y, h: drawn.at("API gateway").h })
    expect(drawn.problems).toEqual([])
  })

  it("spreads the ends on a shared side and gives each bending line its own lane", () => {
    const drawn = solved(system())
    const gateway = drawn.at("API gateway")
    const into = ["Web app", "Mobile app"].map((name) => drawn.route(`${name} to API gateway`))
    expect(into.map((route) => route[route.length - 1]!.x - gateway.x)).toEqual(
      [gateway.w / 3, (2 * gateway.w) / 3].map((x) => expect.closeTo(x)),
    )
    const out = ["Orders", "Payments", "Accounts"].map((name) => drawn.route(`API gateway to ${name}`))
    expect(out.map((route) => route[0]!.x - gateway.x)).toEqual(
      [0.25, 0.5, 0.75].map((share) => expect.closeTo(share * gateway.w)),
    )
    expect(out[1]).toHaveLength(2)
    const top = bottom(drawn.at("Web app"))
    const room = gateway.y - top - 48
    expect(into.map((route) => route[1]!.y)).toEqual(
      [top + 24 + room / 3, top + 24 + (2 * room) / 3].map((y) => expect.closeTo(y)),
    )
    expect(drawn.route("Payments to Ledger")).toHaveLength(2)
  })

  it("keeps room between ranks for the lanes their lines need", () => {
    const hugging = solved(system({ w: "fixed", h: "hug" }))
    const gapAfter = (above: string, below: string) => hugging.at(below).y - bottom(hugging.at(above))
    expect(gapAfter("Web app", "API gateway")).toBeCloseTo(laneRoom(graph({ direction: "down", arrange: "ranks" }), 2))
    expect(gapAfter("Orders", "Orders DB")).toBeCloseTo(48)
    expect(hugging.problems).toEqual([])
  })

  it("keeps a line's own lane and its own ends", () => {
    const own = solved(
      frame(graph({ direction: "down", arrange: "ranks", gap: 64 }), [
        words("A", "A", { graph: { rank: 0 } }),
        words("B", "B", { graph: { rank: 0 } }),
        words("C", "C", { graph: { rank: 1 } }),
        words("D", "D", { graph: { rank: 1 } }),
        edge("A", "C", ["b", "t"], { along: 0.2, lane: 120 }),
        edge("B", "D", ["b", "t"]),
      ]),
    )
    const route = own.route("A to C")
    expect(route[0]!.x).toBeCloseTo(own.at("A").x + 0.2 * own.at("A").w)
    expect(route[1]!.y).toBe(120)
  })
})

type Plate = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function plates(tree: ReturnType<typeof solved>): ReadonlyMap<string, Plate> {
  const found = new Map<string, Plate>()
  const walk = (list: readonly Resolved[], x: number, y: number) => {
    for (const each of list) {
      if (each.geometry?.kind === "line" && each.geometry.label !== undefined) {
        const name = Object.entries(tree.ids).find(([, value]) => value === each.id)![0]
        const { label: plate } = each.geometry
        found.set(name, { ...plate, x: x + each.box.x + plate.x, y: y + each.box.y + plate.y })
      }
      walk(each.children, x + each.box.x, y + each.box.y)
    }
  }
  walk(resolveSlide(tree.doom, tree.slide, measure), 0, 0)
  return found
}

const rankOf = (name: string) => layers.findIndex(([, boxes]) => (boxes as readonly string[]).includes(name))
const says = (from: string, to: string) => `${from.split(" ")[0]!} calls ${to.split(" ")[0]!}`

describe("a graph whose lines carry labels", () => {
  it("puts every label in the gap between its two ranks, on its own line, with no problems", () => {
    for (const sizing of [undefined, { w: "fixed", h: "hug" } as const]) {
      const drawn = solved(system(sizing, says))
      const found = plates(drawn)
      expect(found.size).toBe(links.length)
      for (const [from, to] of links) {
        const plate = found.get(`${from} to ${to}`)!
        const above = bottom(drawn.at(from))
        const below = drawn.at(to).y
        expect(rankOf(to) - rankOf(from)).toBe(1)
        expect(plate.y).toBeGreaterThan(above)
        expect(plate.y + plate.h).toBeLessThan(below)
        const route = drawn.route(`${from} to ${to}`)
        const middle = { x: plate.x + plate.w / 2, y: plate.y + plate.h / 2 }
        expect(
          route.slice(1).some((point, at) => {
            const start = route[at]!
            return (
              start.x === point.x &&
              Math.abs(start.x - middle.x) < 0.5 &&
              middle.y > Math.min(start.y, point.y) &&
              middle.y < Math.max(start.y, point.y)
            )
          }),
        ).toBe(true)
      }
      expect(drawn.problems).toEqual([])
    }
  })

  it("keeps the labels of lines that share a side apart by putting them at the other end", () => {
    const drawn = solved(system(undefined, says))
    const found = plates(drawn)
    const into = ["Web app", "Mobile app"].map((name) => found.get(`${name} to API gateway`)!)
    expect(into.every((plate) => plate.y < drawn.at("API gateway").y - plate.h)).toBe(true)
    expect(into[0]!.x + into[0]!.w).toBeLessThan(into[1]!.x)
    const out = ["Orders", "Payments", "Accounts"].map((name) => found.get(`API gateway to ${name}`)!)
    for (const [at, plate] of out.entries())
      expect(plate.x + plate.w / 2).toBeCloseTo(centre(drawn.at(["Orders", "Payments", "Accounts"][at]!)))
  })

  it("keeps room between ranks for the labels as well as the lanes", () => {
    const plain = solved(system({ w: "fixed", h: "hug" }))
    const labelled = solved(system({ w: "fixed", h: "hug" }, says))
    const gapAfter = (tree: typeof plain, above: string, below: string) => tree.at(below).y - bottom(tree.at(above))
    const tallest = Math.max(...[...plates(labelled).values()].map((plate) => plate.h))
    for (const [above, below] of [
      ["Web app", "API gateway"],
      ["API gateway", "Orders"],
      ["Orders", "Orders DB"],
    ] as const)
      expect(gapAfter(labelled, above, below)).toBeGreaterThanOrEqual(
        Math.max(gapAfter(plain, above, below), tallest + 24),
      )
  })
})

describe("baking a graph", () => {
  it("keeps every box and every line where the graph drew them", () => {
    const grown = doomFromTree({ theme: plainTheme, slides: [{ children: [system()] }] })
    const before = laidOut(grown.doom, grown.slides[0]!, grown.ids)
    const baked = land(grown.doom, bakeLayout(grown.doom, grown.ids.graph!, measure))
    const after = laidOut(baked, grown.slides[0]!, grown.ids)
    expect(propOf(baked.nodes.get(grown.ids["API gateway"]!), "graph")).toBeUndefined()
    for (const name of ["Web app", "API gateway", "Orders", "Users DB"]) expect(after.at(name)).toEqual(before.at(name))
    for (const [from, to] of links) expect(after.route(`${from} to ${to}`)).toEqual(before.route(`${from} to ${to}`))
  })

  it("keeps every label where the graph put it", () => {
    const grown = doomFromTree({ theme: plainTheme, slides: [{ children: [system(undefined, says)] }] })
    const before = plates(laidOut(grown.doom, grown.slides[0]!, grown.ids))
    const baked = land(grown.doom, bakeLayout(grown.doom, grown.ids.graph!, measure))
    const after = plates(laidOut(baked, grown.slides[0]!, grown.ids))
    for (const [from, to] of links) {
      const was = before.get(`${from} to ${to}`)!
      const now = after.get(`${from} to ${to}`)!
      expect(now.x).toBeCloseTo(was.x)
      expect(now.y).toBeCloseTo(was.y)
    }
  })
})
