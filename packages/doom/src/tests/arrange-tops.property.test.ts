import fc from "fast-check"
import { expect, it } from "vitest"

import { doomFromTree, type TreeNode } from "../history/index.js"
import { compileIntent, type Intent, joinedTops } from "../intents/index.js"
import { measureWith, solveLayout, type Measure } from "../layout/index.js"
import {
  type Box,
  type Doom,
  type NodeId,
  descendantsOf,
  propOf,
  slideOf,
  slidesOf,
  textFromMarkdown,
  upFrom,
} from "../model/index.js"
import { minter } from "../testing/agent-fixtures.js"
import { plainTheme } from "../testing/doom-fixtures-art.js"
import { placement } from "../testing/placement-rules.js"
import { richDeck } from "../testing/rich-deck.js"
import { starts } from "../testing/start-rules.js"

const words = ["Revenue", "grew", "in", "every", "region", "Q3", "12%", "a", "\n", "costs"]
const opaque = [{ kind: "solid" as const, color: { var: "text" as const } }]

type Draft = {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly turn: number
  readonly flow: "none" | "row" | "column"
  readonly hug: boolean
  readonly hidden: boolean
  readonly text: readonly number[] | null
  readonly kids: readonly Draft[]
  readonly link: readonly [number, number, "straight" | "elbow"] | null
}

const draft = (depth: number): fc.Arbitrary<Draft> =>
  fc.record({
    x: fc.integer({ min: -40, max: 900 }),
    y: fc.integer({ min: -40, max: 600 }),
    w: fc.integer({ min: 1, max: 400 }),
    h: fc.integer({ min: 1, max: 240 }),
    turn: fc.constantFrom(0, 0, 0, 15, 90, 180),
    flow: fc.constantFrom("none", "none", "row", "column"),
    hug: fc.boolean(),
    hidden: fc.constantFrom(false, false, false, true),
    text: fc.option(fc.array(fc.integer({ min: 0, max: words.length - 1 }), { minLength: 1, maxLength: 30 })),
    kids: depth > 0 ? fc.array(draft(depth - 1), { maxLength: 4 }) : fc.constant([]),
    link: fc.option(
      fc.tuple(fc.integer({ min: 0, max: 40 }), fc.integer({ min: 0, max: 40 }), fc.constantFrom("straight", "elbow")),
      { freq: 2 },
    ),
  }) as fc.Arbitrary<Draft>

function treeOf(drafts: readonly Draft[]): TreeNode[] {
  let named = 0
  const lines: TreeNode[] = []
  const line = (link: NonNullable<Draft["link"]>, at: Draft): TreeNode => ({
    type: "shape",
    props: (ids: Readonly<Record<string, NodeId>>) => {
      const [from, to, route] = link
      const start = ids[`s${String((from % named) + 1)}`]
      const end = ids[`s${String((to % named) + 1)}`]
      return {
        geometry: {
          kind: "line" as const,
          start: start === undefined ? { x: at.x, y: at.y } : { node: start, site: "r" as const },
          end: end === undefined || end === start ? { x: at.w, y: at.h } : { node: end, site: "l" as const },
          route,
          arrows: ["none", "arrow"] as const,
        },
        strokes: opaque,
      }
    },
  })
  const shape = (each: Draft, inside: boolean): TreeNode => {
    const name = `s${String((named += 1))}`
    const box = { x: each.x, y: each.y, w: each.w, h: each.h, rotation: each.turn, flipH: false, flipV: false }
    const sizing = each.hug ? { sizing: { w: "fixed" as const, h: "hug" as const } } : {}
    const hidden = each.hidden ? { hidden: true } : {}
    if (each.link !== null && inside) lines.push(line(each.link, each))
    if (each.kids.length > 0) {
      const layout =
        each.flow === "none"
          ? {}
          : { layout: { mode: each.flow, gap: 8, padding: { t: 4, r: 4, b: 4, l: 4 }, align: "top-left" as const } }
      return {
        type: "frame",
        name,
        props: { box, ...hidden, ...layout, ...(each.flow === "none" ? {} : sizing) },
        children: each.kids.map((kid) => shape(kid, true)),
      }
    }
    const text =
      each.text === null ? {} : { text: textFromMarkdown(each.text.map((at) => words[at]).join(" "), "body") }
    return {
      type: "shape",
      name,
      props: { box, fills: opaque, ...hidden, ...(each.text === null ? {} : sizing), ...text },
    }
  }
  const shapes = drafts.map((each) => shape(each, false))
  const top = drafts.flatMap((each) => (each.link === null ? [] : [line(each.link, each)]))
  return [...shapes, ...top, ...lines]
}

const estimate: Measure = measureWith({})

type Ask = { readonly verb: string; readonly picks: readonly number[]; readonly x: number; readonly y: number }

const asked: fc.Arbitrary<Ask> = fc.record({
  verb: fc.constantFrom("move", "moves", "group", "ungroup", "into", "out"),
  picks: fc.array(fc.nat(200), { minLength: 1, maxLength: 4 }),
  x: fc.integer({ min: 0, max: 900 }),
  y: fc.integer({ min: 0, max: 600 }),
})

function intentOf(doom: Doom, slide: NodeId, ask: Ask): Intent | undefined {
  const layers = [...doom.nodes.values()].filter((node) => slideOf(doom, node.id) === slide && node.id !== slide)
  if (layers.length === 0) return undefined
  const pick = (at: number) => layers[at % layers.length]!.id
  const frames = layers.filter((node) => node.type === "frame")
  const targets = [...new Set(ask.picks.map(pick))]
  const box = { x: ask.x, y: ask.y }
  if (ask.verb === "move") return { op: "move", targets: [targets[0]!], box } as Intent
  if (ask.verb === "moves") return { op: "move", targets, box } as Intent
  if (ask.verb === "group") return { op: "group", targets } as Intent
  if (ask.verb === "ungroup")
    return frames.length === 0
      ? undefined
      : ({ op: "ungroup", target: frames[ask.picks[0]! % frames.length]!.id } as Intent)
  if (ask.verb === "into")
    return frames.length === 0
      ? undefined
      : ({ op: "move", targets: [targets[0]!], parent: frames[ask.picks[0]! % frames.length]!.id } as Intent)
  return { op: "move", targets: [targets[0]!], parent: slide } as Intent
}

function wholeBoxes(doom: Doom, ids: readonly NodeId[]) {
  const boxes = new Map<NodeId, Box>()
  for (const slide of new Set(ids.flatMap((id) => slideOf(doom, id) ?? [])))
    for (const [id, box] of solveLayout(doom, slide, estimate)) boxes.set(id, box)
  return boxes
}

function compiledBoth(doom: Doom, intent: Intent) {
  const laid = compileIntent(doom, intent, minter(), placement, starts, { read: doom })
  const boxes = wholeBoxes(doom, [
    ...idsOf(intent),
    ...[...doom.nodes.keys()].filter((id) => slideOf(doom, id) === slideOf(doom, idsOf(intent)[0]!)),
  ])
  expect(laid).toEqual(compileIntent(doom, intent, minter(), placement, starts, { read: doom, boxes }))
}

function shownBoth(doom: Doom, ids: readonly NodeId[]) {
  for (const slide of new Set(ids.flatMap((id) => slideOf(doom, id) ?? []))) {
    const tops = joinedTops(doom, slide, ids)
    const whole = solveLayout(doom, slide, estimate)
    const some = solveLayout(doom, slide, estimate, undefined, tops)
    for (const [id, box] of some) expect(box).toEqual(whole.get(id))
    const moved = ids.flatMap((id) => {
      const node = doom.nodes.get(id)
      if (node === undefined || node.type === "slide" || slideOf(doom, id) !== slide) return []
      return [id, ...descendantsOf(doom, id).map((each) => each.id)]
    })
    const read = [...moved, ...moved.flatMap((id) => [...upFrom(doom.nodes, id)].map((each) => each.id))]
    const joined = [...doom.nodes.values()].flatMap((node) => {
      const line = propOf(node, "geometry")
      if (line?.kind !== "line" || slideOf(doom, node.id) !== slide) return []
      const ends = [line.start, line.end].flatMap((end) => ("node" in end ? [end.node] : []))
      return ends.some((end) => moved.includes(end)) ? [node.id, ...ends] : []
    })
    for (const id of [...read, ...joined])
      if (whole.has(id) && doom.nodes.get(id)?.type !== "slide") expect(some.get(id)).toEqual(whole.get(id))
  }
}

const idsOf = (intent: Intent): readonly NodeId[] => {
  const raw = intent as { targets?: readonly NodeId[]; target?: NodeId; parent?: NodeId }
  return [
    ...(raw.targets ?? []),
    ...(raw.target === undefined ? [] : [raw.target]),
    ...(raw.parent === undefined ? [] : [raw.parent]),
  ]
}

it(
  "lays out the layers a move, group or ungroup reads exactly as laying out the whole slide would",
  { timeout: 120_000 },
  () => {
    fc.assert(
      fc.property(
        fc.array(draft(2), { minLength: 1, maxLength: 12 }),
        fc.array(asked, { minLength: 1, maxLength: 6 }),
        (drafts, asks) => {
          const grown = doomFromTree({
            theme: plainTheme,
            slides: [{ children: treeOf(drafts) }, { children: treeOf(drafts.slice(0, 2)) }],
          })
          for (const ask of asks) {
            const intent = intentOf(grown.doom, grown.slides[0]!, ask)
            if (intent !== undefined) {
              shownBoth(grown.doom, idsOf(intent))
              compiledBoth(grown.doom, intent)
            }
          }
        },
      ),
      { numRuns: 150, seed: 3280 },
    )
    const doom = richDeck()
    for (const slide of slidesOf(doom))
      for (let at = 0; at < 60; at += 1)
        for (const verb of ["move", "moves", "group", "ungroup", "into", "out"]) {
          const intent = intentOf(doom, slide.id, { verb, picks: [at, at + 3, at + 7], x: 40 + at, y: 30 })
          if (intent !== undefined) {
            shownBoth(doom, idsOf(intent))
            compiledBoth(doom, intent)
          }
        }
  },
)

it("lays out only the layers a move joins, not every text on the slide", () => {
  const texts = Array.from({ length: 600 }, (_, at): TreeNode => ({
    type: "shape",
    name: `t${String(at)}`,
    props: {
      box: { x: at, y: 10, w: 400, h: 60, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "hug" },
      text: textFromMarkdown(Array(40).fill("a").join("\n\n"), "body"),
    },
  }))
  const grown = doomFromTree({ theme: plainTheme, slides: [{ children: texts }] })
  let measured = 0
  const counted: Measure = (...args) => {
    measured += 1
    return estimate(...args)
  }
  const { ids } = grown
  const first = ids.t0!
  for (const intent of [
    { op: "move", targets: [first], box: { x: 300, y: 300 } },
    { op: "group", targets: [first, ids.t1!] },
  ] as Intent[]) {
    measured = 0
    const compiled = compileIntent(grown.doom, intent, minter(), placement, starts, {
      read: grown.doom,
      measure: counted,
    })
    expect(Array.isArray(compiled)).toBe(true)
    expect(measured).toBeLessThanOrEqual(8)
  }
})

it("moves a line joined to layers on another slide as laying out the whole slide would", () => {
  const box = (x: number, y: number) => ({ x, y, w: 120, h: 80, rotation: 0, flipH: false, flipV: false })
  const grown = doomFromTree({
    theme: plainTheme,
    slides: [
      { children: [{ type: "frame", name: "held", props: { box: box(400, 200) } }] },
      {
        children: [
          { type: "shape", name: "near", props: { box: box(40, 40), fills: opaque } },
          {
            type: "shape",
            name: "line",
            props: (ids: Readonly<Record<string, NodeId>>) => ({
              box: box(900, 600),
              geometry: {
                kind: "line" as const,
                start: { node: ids.held!, site: "r" as const },
                end: { node: ids.held!, site: "t" as const },
                route: "elbow" as const,
                arrows: ["none", "arrow"] as const,
              },
              strokes: opaque,
            }),
          },
        ],
      },
    ],
  })
  const intent = { op: "move", targets: [grown.ids.held!, grown.ids.near!] } as Intent
  const boxes = new Map<NodeId, Box>()
  for (const slide of grown.slides)
    for (const [id, each] of solveLayout(grown.doom, slide, estimate)) boxes.set(id, each)
  expect(compileIntent(grown.doom, intent, minter(), placement, starts, { read: grown.doom })).toEqual(
    compileIntent(grown.doom, intent, minter(), placement, starts, { read: grown.doom, boxes }),
  )
})
