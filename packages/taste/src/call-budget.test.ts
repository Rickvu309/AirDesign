import * as doom from "@airdesign/doom"
import { afterEach, expect, it } from "vitest"

import {
  block,
  callBudgetsFrom,
  CallBudgetError,
  fitAt,
  formats,
  placementRules,
  refitBlocks,
  restyleSteps,
  startRules,
  styles,
} from "./index.js"
import { staleNumbers } from "./stale-numbers.js"

const [theme, size] = [styles.find(({ id }) => id === "house")!.theme, formats[0]!.size]
let minted = 0
const mint = () => doom.nodeId(`c:${String((minted += 1))}`)

function onSlide(...names: readonly string[]) {
  const empty = doom.doomFromTree({ theme, size, slides: [{ children: [] }] }).doom
  const slide = doom.slidesOf(empty)[0]!.id
  const made = doom.intentWrites(
    empty,
    names.map((name, at) => ({
      op: "paste" as const,
      parent: slide,
      piece: block(name, {}, { theme, size, room: {} }),
      box: { x: 120 + at * 40, y: 160 + at * 40 },
    })),
    { mint, placement: placementRules, starts: startRules },
  )
  if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
  return { fold: made.after, slide, roots: doom.childrenOf(made.after, slide).map(({ id }) => id) }
}

function allowing(builds: number) {
  const seen = { started: 0, refused: 0 }
  callBudgetsFrom(() => ({
    building: () => {
      if (seen.started >= builds) {
        seen.refused += 1
        throw new CallBudgetError("This call draws more blocks than one call may.")
      }
      seen.started += 1
    },
    built: () => undefined,
  }))
  return seen
}

afterEach(() => {
  callBudgetsFrom(() => undefined)
})

it("stops a fit search at the call's budget and answers with a size it has seen fit", () => {
  const { fold, roots } = onSlide("waterfall")
  const was = doom.propOf(fold.nodes.get(roots[0]!), "box")!
  const asked = { ...was, w: 300, h: 200 }
  const seen = allowing(2)
  const found = fitAt(fold, roots[0]!, asked)
  expect(seen.started).toBe(2)
  expect(found === undefined || (found.w >= asked.w && found.h >= asked.h)).toBe(true)
})

it("refuses a resize it cannot check, never reading a spent budget as a box that fits or does not", () => {
  const { fold, roots } = onSlide("waterfall")
  const was = doom.propOf(fold.nodes.get(roots[0]!), "box")!
  allowing(0)
  expect(() => fitAt(fold, roots[0]!, { ...was, w: was.w - 40 })).toThrow(CallBudgetError)
  allowing(1)
  expect(() => fitAt({ ...fold }, roots[0]!, { ...was, w: 300, h: 200 })).toThrow(CallBudgetError)
})

it("refuses a restyle whole when the call's budget runs out, never leaving the rest of the deck's blocks behind", () => {
  const { fold } = onSlide("column", "bar")
  const look = { ...doom.deckOf(fold), theme: { ...theme, colors: { ...theme.colors, accent1: theme.colors.accent2 } } }
  allowing(1)
  expect(() => [...restyleSteps(fold, look)]).toThrow(CallBudgetError)
})

it("names the slide unchecked when the call's budget stops a stale-number drawing", () => {
  const { fold, slide, roots } = onSlide("column")
  const label = doom.descendantsOf(fold, roots[0]!).find((node) => /\d/u.test(doom.propOf(node, "text")?.chars ?? ""))!
  const typed = doom.land(fold, [{ node: label.id, prop: "text", value: doom.textFromMarkdown("999", "body") }], {
    author: { kind: "person", id: "quan" },
    once: "typed",
    measure: doom.measureWith({}),
    starts: startRules,
    variables: placementRules.variables,
  })
  if (doom.isRefusal(typed)) throw new Error(JSON.stringify(typed))
  allowing(0)
  expect(staleNumbers(typed.after, [slide])).toEqual({ found: [], unchecked: [slide], undrawn: [] })
})

it("refits a resize the fit search already checked by drawing only the size the block had", () => {
  const { fold, roots } = onSlide("waterfall")
  const id = roots[0]!
  const was = doom.propOf(fold.nodes.get(id), "box")!
  const asked = { ...was, w: was.w + 120 }
  const seen = allowing(Number.POSITIVE_INFINITY)
  expect(fitAt(fold, id, asked)).toBe(asked)
  const searched = seen.started
  const after = doom.land(fold, [{ node: id, prop: "box", value: asked }], {
    author: { kind: "person", id: "fit" },
    once: "fit-refit",
    measure: doom.measureWith({}),
    starts: startRules,
    variables: placementRules.variables,
  })
  if (doom.isRefusal(after)) throw new Error(JSON.stringify(after))
  refitBlocks(fold, [{ node: id, prop: "box", value: asked }], after.after)
  expect(seen.started - searched).toBe(1)
})
