import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { placementRules, refitBlocks, startRules, variablesOf } from "../../../index.js"
import { measure, placed, rootOf } from "../../../testing/hand-edits.js"
import { viseScene } from "./sample.js"

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const by = (once: string): doom.LandBy => ({
  author: { kind: "person", id: "quan" },
  once,
  measure,
  starts: startRules,
  variables: variablesOf,
  refit: refitBlocks,
})

function drawingOf(fold: doom.Doom) {
  const slide = doom.slidesOf(fold)[0]!.id
  const [root] = doom.resolveSlide(fold, slide, measure)
  const frame = root!.box
  const edges = doom
    .descendantsOf(fold, rootOf(fold).id)
    .filter((node) => doom.propOf(node, "name")?.endsWith(" edge") === true)
    .map(({ id }) => id)
  const boxes: Box[] = []
  const walk = (layer: doom.Resolved, x: number, y: number) => {
    const [left, top] = [x + layer.box.x, y + layer.box.y]
    if (edges.includes(doom.readNodeId(layer.id)!)) boxes.push({ ...layer.box, x: left, y: top })
    for (const child of layer.children ?? []) walk(child, left, top)
  }
  for (const child of root!.children ?? []) walk(child, frame.x, frame.y)
  const [x0, y0] = [Math.min(...boxes.map(({ x }) => x)), Math.min(...boxes.map(({ y }) => y))]
  const [x1, y1] = [Math.max(...boxes.map(({ x, w }) => x + w)), Math.max(...boxes.map(({ y, h }) => y + h))]
  return { frame, drawn: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } }
}

function resized(fold: doom.Doom, w: number, h: number) {
  const root = rootOf(fold)
  const box = { ...doom.propOf(root, "box")!, w, h }
  const landing = doom.land(
    fold,
    [
      { node: root.id, prop: "box", value: box },
      { node: root.id, prop: "sizing", value: { ...doom.propOf(root, "sizing")!, w: "fixed", h: "fixed" } },
    ],
    by(`resize-${String(w)}x${String(h)}`),
  )
  if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing
}

const sizes = {
  "shrunk to 1080 by 368": [1080, 368],
  "grown to 1800 by 900": [1800, 900],
  "tall and narrow, 520 by 900": [520, 900],
  "wide and short, 1800 by 300": [1800, 300],
} as const

describe("a figure fits the frame a person gives it", () => {
  const start = placed("figure", viseScene)
  const natural = drawingOf(start).drawn
  for (const [name, [w, h]] of Object.entries(sizes))
    it(`keeps the drawing inside the frame, centred and in proportion, when ${name}, and undo puts it back`, () => {
      const { after, edit } = resized(start, w, h)
      const { frame, drawn } = drawingOf(after)
      expect(frame.w).toBe(w)
      expect(frame.h).toBe(h)
      expect(drawn.x).toBeGreaterThanOrEqual(frame.x - 1)
      expect(drawn.y).toBeGreaterThanOrEqual(frame.y - 1)
      expect(drawn.x + drawn.w).toBeLessThanOrEqual(frame.x + frame.w + 1)
      expect(drawn.y + drawn.h).toBeLessThanOrEqual(frame.y + frame.h + 1)
      expect(Math.abs(drawn.x + drawn.w / 2 - (frame.x + frame.w / 2))).toBeLessThan(2)
      expect(drawn.w / drawn.h).toBeCloseTo(natural.w / natural.h, 1)
      const undone = doom.undo(
        after,
        { before: start, step: { ...edit, rev: after.rev } },
        { ...by("undo"), owned: new Set([after.rev]) },
      )
      if (doom.isRefusal(undone)) throw new Error(JSON.stringify(undone))
      expect(drawingOf(undone.after)).toEqual(drawingOf(start))
    })

  it("fits the drawing when an agent sets the frame's size through update", () => {
    const root = rootOf(start)
    const session = doom.intentSession(start, {
      author: { kind: "agent", id: "agent", run: "run" },
      once: "agent-resize",
      mint: () => doom.nodeId("agent:1"),
      placement: placementRules,
      starts: startRules,
      refit: refitBlocks,
      phase: "start",
    })
    const stepped = session.step({ op: "update", target: root.id, box: { w: 1080, h: 368 } }, false).next()
    if (!stepped.done || doom.isRefusal(stepped.value)) throw new Error(JSON.stringify(stepped))
    const finished = session.finish()
    if (doom.isRefusal(finished)) throw new Error(JSON.stringify(finished))
    const { frame, drawn } = drawingOf(finished.after)
    expect(frame.h).toBeLessThanOrEqual(368)
    expect(drawn.y + drawn.h).toBeLessThanOrEqual(frame.y + frame.h + 1)
    expect(drawn.w / drawn.h).toBeCloseTo(natural.w / natural.h, 1)
  })
})
