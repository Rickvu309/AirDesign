import { expect, it } from "vitest"
import { deckOf } from "../model/deck-of.js"
import type { Doom } from "../model/doom.js"
import { doomFromTree } from "../history/doom-tree.js"
import { propOf, zeroBox } from "../model/doom-walk.js"
import { compileIntents } from "../intents/intent-edit.js"
import { measureWith } from "../layout/measure.js"
import { isRefusal } from "../model/refusal.js"
import { person, theme } from "../testing/sample-deck.js"
import { minter } from "../testing/agent-fixtures.js"
import { placement, variables } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"
import { undo } from "../history/undo.js"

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
  expect(deckOf(undone.after).size).toEqual(wide)
  const roundTrip = switchSize(after, wide).after
  for (const name of ["shape", "text", "detached", "part", "bound width"]) {
    expect(box(undone.after, name), name).toEqual(box(doom, name))
    expect(box(roundTrip, name), name).toEqual(box(doom, name))
  }
  expect(box(after, "shape")?.w).toBe(150)
})
