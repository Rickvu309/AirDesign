import { expect, it } from "vitest"
import { deckOf } from "../model/index.js"
import type { Doom } from "../model/index.js"
import { doomFromTree, type TreeNode } from "../history/index.js"
import { limits, propOf, zeroBox } from "../model/index.js"
import { compileIntents } from "../intents/index.js"
import { measureWith } from "../layout/index.js"
import { isRefusal } from "../model/index.js"
import { person, theme } from "../testing/sample-deck.js"
import { minter } from "../testing/agent-fixtures.js"
import { placement, variables } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"
import { undo } from "../history/index.js"

const wide = { w: 1920, h: 1080 }
const standard = { w: 1440, h: 1080 }
const measure = measureWith({})

function switchSize(before: Doom, size: typeof wide) {
  const result = compileIntents(before, [{ op: "variables", size }], {
    author: person,
    once: `format-${size.w}`,
    mint: minter(),
    measure,
    placement,
    starts,
  })
  if (isRefusal(result)) throw new Error(JSON.stringify(result))
  return result
}

function slideLayers() {
  const { doom, ids } = doomFromTree({
    theme: theme(),
    size: wide,
    slides: [
      {
        children: [
          { type: "shape", name: "shape", props: { box: { ...zeroBox, x: 1600, y: 160, w: 200, h: 160 } } },
          {
            type: "shape",
            name: "text",
            props: {
              box: { ...zeroBox, x: 1240, y: 520, w: 560, h: 100 },
              text: {
                chars: "Quarterly revenue",
                spans: [],
                paras: [{}],
                style: "body",
                resize: "fixed",
                alignV: "top",
              },
            },
          },
          {
            type: "frame",
            name: "detached",
            props: { box: { ...zeroBox, x: 1360, y: 720, w: 440, h: 180 } },
            children: [{ type: "shape", name: "part", props: { box: { ...zeroBox, x: 16, y: 24, w: 80, h: 60 } } }],
          },
        ],
      },
      {
        children: [
          {
            type: "frame",
            name: "bound width",
            props: {
              box: { ...zeroBox, x: 216, y: 280, w: 1680, h: 180 },
              bound: { "box.w": "layout.region.body.w" },
            },
          },
        ],
      },
    ],
  })
  const box = (fold: Doom, name: string) => propOf(fold.nodes.get(ids[name]!), "box")
  return { doom, ids, box }
}

it("fits the plain layers and detached block on every slide around their bound box sides", () => {
  const { doom, ids, box } = slideLayers()
  const { after } = switchSize(doom, standard)
  expect(box(after, "shape")).toEqual({ ...box(doom, "shape"), x: 1200, w: 150 })
  expect(box(after, "text")).toEqual({ ...box(doom, "text"), x: 930, w: 420 })
  expect(box(after, "detached")).toEqual({ ...box(doom, "detached"), x: 1020, w: 330 })
  expect(box(after, "part")).toEqual(box(doom, "part"))
  expect(box(after, "bound width")).toEqual({ ...box(doom, "bound width"), x: 162, w: 1248 })
  expect(propOf(after.nodes.get(ids["bound width"]!), "bound")).toEqual({ "box.w": "layout.region.body.w" })
})

it("restores exact boxes on undo and keeps their size on a round trip", () => {
  const { doom, box } = slideLayers()
  const { after, edit } = switchSize(doom, standard)
  const undone = undo(
    after,
    { step: { ...edit, rev: after.rev }, before: doom },
    {
      author: person,
      once: "undo-format",
      owned: new Set([after.rev]),
      measure,
      variables,
    },
  )
  if (isRefusal(undone)) throw new Error(JSON.stringify(undone))
  expect(deckOf(undone.after).size).toEqual({ ...wide, product: "deck" })
  const roundTrip = switchSize(after, wide).after
  for (const name of ["shape", "text", "detached", "part", "bound width"]) {
    expect(box(undone.after, name), name).toEqual(box(doom, name))
    expect(box(roundTrip, name), name).toEqual(box(doom, name))
  }
  expect(box(after, "shape")?.w).toBe(150)
})

function restyledInto(next: (base: TreeNode) => TreeNode) {
  const block: TreeNode = {
    type: "frame",
    name: "chart",
    props: { box: { ...zeroBox, x: 120, y: 280, w: 1680, h: 600 }, origin: { block: "column", props: {} } },
    children: [{ type: "shape", name: "Bar: a", props: { box: { ...zeroBox, w: 40, h: 80 } } }],
  }
  const { doom, ids } = doomFromTree({ theme: theme(), size: wide, slides: [{ children: [block] }] })
  return compileIntents(doom, [{ op: "variables", size: standard }], {
    author: person,
    once: "restyle-past-limit",
    mint: minter(),
    measure,
    placement: {
      ...placement,
      restyle: () => [{ op: "rebuild", target: ids.chart!, base: block, next: next(block) }],
    },
    starts,
  })
}

const bars = (count: number, named: (at: number) => string): TreeNode[] =>
  Array.from({ length: count }, (_, at) => ({
    type: "shape",
    name: named(at),
    props: { box: { ...zeroBox, w: 4, h: 8 } },
  }))

it("refuses a restyle whose rebuilt blocks would hold more layers than a deck may before growing any of them", () => {
  const past = restyledInto((base) => ({ ...base, children: bars(limits.elements, () => "Bar: same") }))
  expect(past).toMatchObject({ refused: "limit" })
  const within = restyledInto((base) => ({ ...base, children: bars(limits.elements - 10, () => "Bar: same") }))
  expect(within).toMatchObject({ refused: "shape", fault: "form", expect: { code: "unique-names" } })
})
