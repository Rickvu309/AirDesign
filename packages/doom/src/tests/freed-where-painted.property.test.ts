import fc from "fast-check"
import { expect, it } from "vitest"
import { doomFromTree } from "../history/doom-tree.js"
import { compileIntents } from "../intents/intent-edit.js"
import { isRefusal, type Measure } from "../index.js"
import { land } from "../history/land.js"
import { agent, once } from "../testing/sample-deck.js"
import { minter, runName, started } from "../testing/agent-fixtures.js"
import { block, label, measure, padding, plainTheme, row, spot } from "../testing/doom-fixtures-art.js"
import { freePoint, lineOf, person, startOf, step } from "../testing/line-end-fixtures.js"
import { placement } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"

const painted =
  (share: number): Measure =>
  (text, theme, width) => {
    const measured = measure(text, theme, width)
    return { ...measured, w: measured.w * share }
  }

function beside(words: string) {
  return doomFromTree({
    theme: plainTheme,
    slides: [
      {
        children: [
          {
            type: "frame",
            name: "f",
            props: { box: spot(100, 50, 1, 1), layout: row({}, 10, padding(20)), sizing: { w: "hug", h: "hug" } },
            children: [
              label("words", words, { sizing: { w: "hug", h: "hug" } }, { resize: "widthAndHeight" }),
              block("t", 100, 50),
            ],
          },
          {
            type: "shape",
            name: "l",
            props: (ids) => ({
              box: spot(0, 0, 10, 10),
              geometry: {
                kind: "line" as const,
                start: { node: ids.t!, site: "l" as const },
                end: { x: 5, y: 5 },
                route: "straight" as const,
                arrows: ["none", "none"] as const,
              },
            }),
          },
        ],
      },
    ],
  })
}

it("frees a line end where the deck painted it, by whichever path takes its shape away", () => {
  fc.assert(
    fc.property(
      fc.constantFrom("Hi", "Hello world hello", "A longer label that wraps less"),
      fc.constantFrom(0.6, 1, 1.6, 2.2),
      fc.constantFrom("person", "agent"),
      fc.constantFrom("t", "f"),
      (words, share, by, gone) => {
        const grown = beside(words)
        const slide = grown.slides[0]!
        const line = grown.ids.l!
        const measured = painted(share)
        const seen = startOf(grown.doom, slide, line, measured)
        const target = grown.ids[gone]!
        let after
        if (by === "person") {
          const landing = land(grown.doom, [{ node: target, prop: "parent", value: null }], {
            author: person,
            once: "gone",
            measure: measured,
            starts,
          })
          if (isRefusal(landing)) throw new Error(JSON.stringify(landing))
          after = landing.after
        } else {
          const edited = compileIntents(started(grown.doom), [{ op: "remove", targets: [target] }], {
            placement,
            starts,
            author: agent(runName),
            once: once(),
            mint: minter(),
            measure: measured,
          })
          if ("refused" in edited) throw new Error(JSON.stringify(edited))
          after = step(grown.doom, "edit", edited.edit.writes).after
        }
        expect(freePoint(lineOf(after, line).start)).toEqual(seen)
      },
    ),
    { numRuns: 60 },
  )
})
