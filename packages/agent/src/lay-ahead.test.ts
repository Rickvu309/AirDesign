import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { placementRules, startRules } from "@airdesign/taste"
import { expect, it } from "vitest"

import { laidAhead } from "./lay-ahead.js"

const lines = 2_000
const texts = Array.from({ length: 60 }, (_, at): doom.TreeNode => {
  const chars = Array.from({ length: lines }, () => "a").join("\n")
  return {
    type: "shape",
    name: `t${String(at)}`,
    props: {
      box: { x: at, y: 10, w: 400, h: 60, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "hug" },
      text: {
        chars,
        spans: [],
        paras: chars.split("\n").map(() => ({})),
        style: "body",
        resize: "height",
        alignV: "top",
      },
    },
  }
})
const grown = doom.doomFromTree({ theme: testTheme, slides: [{ children: texts }] })
const moved = Array.from({ length: 40 }, (_, at) => grown.ids[`t${String(at)}`]!)

const author: doom.Author = { kind: "person", id: "person" }
const compiled = (intent: doom.Intent, measure?: doom.Measure) => {
  let made = 0
  const session = doom.intentSession(grown.doom, {
    author,
    once: "once",
    mint: () => doom.nodeId(`m:${String((made += 1))}`),
    placement: placementRules,
    starts: startRules,
  })
  const step = session.step(intent, false, measure).next()
  if (!step.done) throw new Error("unexpected bake")
  if ("refused" in step.value) throw new Error(`refused ${JSON.stringify(step.value)}`)
  return step.value.changedWrites
}

it(
  "lays out the texts a move reaches a few at a time, handing the thread back between them, to the same writes",
  { timeout: 60_000 },
  async () => {
    for (const intent of [
      { op: "move", targets: moved, box: { x: 20, y: 20 } },
      { op: "group", targets: moved.slice(0, 20) },
    ] as doom.Intent[]) {
      let turns = 0
      let laying = true
      const count = () => {
        turns += 1
        if (laying) setImmediate(count)
      }
      setImmediate(count)
      let measured = 0
      const estimate = doom.measureWith({})
      const counted: doom.Measure = (...args) => {
        measured += 1
        return estimate(...args)
      }
      const ahead = await laidAhead(grown.doom, intent, counted)
      laying = false
      const reached = "box" in intent ? moved.length : 20
      expect(turns).toBeGreaterThanOrEqual(reached - 1)
      const before = measured
      expect(compiled(intent, ahead)).toEqual(compiled(intent))
      expect(measured).toBe(before)
    }
  },
)
