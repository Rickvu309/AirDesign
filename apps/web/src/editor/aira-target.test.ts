import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"
import { resolveAiraTarget } from "./aira-target"

const deck = doom.doomFromTree({
  theme: testTheme,
  slides: [
    { name: "opening", children: [{ name: "title", type: "shape" }] },
    { name: "results", children: [{ type: "frame", children: [{ name: "number", type: "shape" }] }] },
  ],
})
const opening = deck.ids.opening!
const results = deck.ids.results!
const number = deck.ids.number!

it("uses the most recent slide order for the label and keeps stable IDs", () => {
  const target = (slides: readonly doom.NodeId[]) => resolveAiraTarget(deck.doom, slides, [results], [])
  expect(target(deck.slides)).toEqual({ label: "Slide 2", slides: [results], layers: [] })
  expect(target([results, opening])).toEqual({ label: "Slide 1", slides: [results], layers: [] })
})

it("attaches nested layers on their slide and never falls back to a slide for stale layer IDs", () => {
  expect(resolveAiraTarget(deck.doom, deck.slides, [results], [number])).toEqual({
    label: "1 layer on slide 2",
    slides: [results],
    layers: [number],
  })
  expect(resolveAiraTarget(deck.doom, deck.slides, [results], [deck.ids.title!])).toBeUndefined()
})

it("keeps a multi-slide selection and omits slides no longer in the deck", () => {
  expect(resolveAiraTarget(deck.doom, deck.slides, [results, opening], [])).toEqual({
    label: "2 slides",
    slides: [opening, results],
    layers: [],
  })
  expect(resolveAiraTarget(deck.doom, [opening], [results], [])).toBeUndefined()
})
