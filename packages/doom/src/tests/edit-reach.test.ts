import { describe, expect, it } from "vitest"

import { doomFromTree, type TreeNode } from "../history/index.js"
import { compileIntent, type Intent } from "../intents/index.js"
import { measureWith, type Measure, solveLayout } from "../layout/index.js"
import { type NodeId, isRefusal, textFromMarkdown } from "../model/index.js"
import { minter } from "../testing/agent-fixtures.js"
import { plainTheme } from "../testing/doom-fixtures-art.js"
import { placement } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"

const texts = 400
const opaque = [{ kind: "solid" as const, color: { var: "text" as const } }]
const box = (at: number) => ({ x: 10 + at, y: 10, w: 300, h: 40, rotation: 0, flipH: false, flipV: false })

const textAt = (at: number): TreeNode => ({
  type: "shape",
  name: `t${String(at)}`,
  props: { box: box(at), sizing: { w: "fixed", h: "hug" }, text: textFromMarkdown("Revenue grew", "body") },
})

const lineTo = (at: number): TreeNode => ({
  type: "shape",
  props: (ids: Readonly<Record<string, NodeId>>) => ({
    geometry: {
      kind: "line" as const,
      start: { node: ids.hub!, site: "r" as const },
      end: { node: ids[`t${String(at)}`]!, site: "l" as const },
      route: "elbow" as const,
      arrows: ["none", "arrow"] as const,
    },
    strokes: opaque,
  }),
})

const hub: TreeNode = { type: "shape", name: "hub", props: { box: box(900), fills: opaque } }
const many = <T>(make: (at: number) => T) => Array.from({ length: texts }, (_, at) => make(at))

const joined = doomFromTree({ theme: plainTheme, slides: [{ children: [...many(textAt), hub, ...many(lineTo)] }] })
const framed = doomFromTree({
  theme: plainTheme,
  slides: [
    {
      children: [{ type: "frame", name: "f", props: { box: { ...box(0), w: 1800, h: 1000 } }, children: many(textAt) }],
    },
  ],
})

function measured(grown: typeof joined, intent: Intent): number {
  const base = measureWith({})
  let calls = 0
  const measure: Measure = (...args) => {
    calls += 1
    return base(...args)
  }
  const writes = compileIntent(grown.doom, intent, minter(), placement, starts, { read: grown.doom, measure })
  expect(isRefusal(writes)).toBe(false)
  return calls
}

describe(`an edit among ${String(texts)} texts lays out only what it can change`, () => {
  it("frees the ends of lines joined to a removed layer by laying out those lines and their ends", () => {
    expect(measured(joined, { op: "remove", targets: [joined.ids.t3!] } as Intent)).toBeLessThanOrEqual(2)
  })

  it("frees the ends of lines joined to a replaced layer the same way", () => {
    const intent = { op: "replace", target: joined.ids.t3!, kind: "text", text: "Q3" } as Intent
    expect(measured(joined, intent)).toBeLessThanOrEqual(2)
  })

  it("moves a layer that a line joins to a shared shape by laying out that layer, its line and the shape", () => {
    const intent = { op: "move", targets: [joined.ids.t3!], box: { x: 5, y: 5 } } as Intent
    expect(measured(joined, intent)).toBeLessThanOrEqual(2)
  })

  it("moves a layer inside a fixed frame without auto layout by laying out that layer alone", () => {
    const intent = { op: "move", targets: [framed.ids.t3!], box: { x: 5, y: 5 } } as Intent
    expect(measured(framed, intent)).toBeLessThanOrEqual(2)
  })
})

it("moves a line and the layer inside a frame it joins on a slide with auto layout as laying out the whole slide would", () => {
  const grown = doomFromTree({
    theme: plainTheme,
    slides: [
      {
        props: { layout: { mode: "row", gap: 21, padding: { t: 8, r: 10, b: 20, l: 11 }, align: "center-left" } },
        children: [
          { type: "frame", name: "f", props: { box: box(0), hidden: true }, children: [textAt(1), textAt(2)] },
          {
            type: "shape",
            name: "line",
            props: (ids: Readonly<Record<string, NodeId>>) => ({
              geometry: {
                kind: "line" as const,
                start: { x: 900, y: 600 },
                end: { node: ids.t2!, site: "l" as const },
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
  const intent = { op: "move", targets: [grown.ids.t1!, grown.ids.line!], box: { x: 40, y: 60 } } as Intent
  const whole = solveLayout(grown.doom, grown.slides[0]!, measureWith({}))
  const read = { read: grown.doom }
  expect(compileIntent(grown.doom, intent, minter(), placement, starts, read)).toEqual(
    compileIntent(grown.doom, intent, minter(), placement, starts, { ...read, boxes: whole }),
  )
})
