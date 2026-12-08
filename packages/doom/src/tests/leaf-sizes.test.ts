import { describe, expect, it } from "vitest"
import { applyEdit, isRefusal, rev, solveLayout } from "../index.js"
import { label, measure, plainTheme, spot, words } from "../testing/doom-fixtures-art.js"
import { doomFromTree } from "../history/doom-tree.js"

describe("solveLayout from one solve to the next", () => {
  it("measures an untouched layer once, and again when its text changes", () => {
    const grown = doomFromTree({
      theme: plainTheme,
      slides: [{ children: [label("t", "aaaa bbbb cccc", { box: spot(0, 0, 100, 5) }, { resize: "height" })] }],
    })
    const slide = grown.slides[0]!
    let calls = 0
    const counted: typeof measure = (...args) => {
      calls += 1
      return measure(...args)
    }
    const first = solveLayout(grown.doom, slide, counted)
    const measured = calls
    expect(measured).toBeGreaterThan(0)
    expect(solveLayout(grown.doom, slide, counted)).toEqual(first)
    expect(calls).toBe(measured)
    const id = grown.ids.t!
    const typed = applyEdit(grown.doom, {
      once: "typed",
      author: { kind: "person", id: "typist" },
      writes: [
        {
          node: id,
          prop: "text",
          value: words("aaaa bbbb cccc dddd eeee", { resize: "height" }),
          base: grown.doom.revs.get(id)!.get("text")!,
        },
      ],
      rev: rev(grown.doom.rev + 1),
    })
    if (isRefusal(typed)) throw new Error(JSON.stringify(typed))
    const longer = solveLayout(typed, slide, counted)
    expect(calls).toBeGreaterThan(measured)
    expect(longer.get(id)!.h).toBeGreaterThan(first.get(id)!.h)
  })
})
