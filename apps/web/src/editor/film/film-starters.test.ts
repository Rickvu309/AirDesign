import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"
import { filmSuggestions, sameSuggestions } from "./film-starters"

const box = (y: number) => ({ x: 100, y, w: 900, h: 120, rotation: 0, flipH: false, flipV: false })
type Moves = readonly { readonly id: number; readonly [field: string]: unknown }[]
const text = (chars: string, size: number, moves: Moves = []) => ({
  type: "shape" as const,
  props: {
    box: box(size),
    text: {
      chars,
      spans: [{ end: chars.length, size }],
      paras: chars.split("\n").map(() => ({})),
      style: "body" as const,
      resize: "fixed" as const,
      alignV: "top" as const,
    },
    motion: { moves },
  },
})
const arrives = [{ id: 1, at: 5, from: { opacity: 0 } }]

const invoice = (beats: number) => ({
  props: { timing: { beats } },
  children: [
    text("Latebird", 300, arrives),
    text("21 days late", 160),
    text("1,904", 200),
    { type: "frame" as const, name: "Send", props: { box: box(500) }, children: [text("Send a nudge", 40)] },
    { type: "shape" as const, name: "Pointer", props: { box: box(700) } },
  ],
})

function filmOfShots(...shots: readonly object[]): doom.Doom {
  const { doom: view } = doom.doomFromTree({
    theme: testTheme,
    size: { w: 1920, h: 1080, product: "motion" },
    slides: shots as never,
  })
  const [shot] = doom.slidesOf(view)
  const layers = shot === undefined ? [] : doom.childrenOf(view, shot.id)
  const [button, pointer] = ["Send", "Pointer"].map((name) => layers.find((node) => doom.propOf(node, "name") === name))
  if (button === undefined || pointer === undefined) return view
  const moves = [
    { id: 1, at: 2, to: { on: button.id } },
    { id: 2, at: 3, press: true, to: { scale: 0.9 } },
    { id: 3, at: 5, to: { on: layers[1]!.id } },
  ]
  const pressing = { ...pointer, motion: { moves } } as doom.Node
  return { ...view, nodes: new Map(view.nodes).set(pointer.id, pressing) }
}

it("suggests what fits the open film: its first words, the button it presses and its own length", () => {
  const view = filmOfShots(invoice(20), { props: { timing: { beats: 8 } }, children: [text("Paid today", 200)] })
  const [first, second] = doom.slidesOf(view).map(({ id }) => id)
  expect(filmSuggestions(view, [first!])).toEqual({
    deck: ["Make “21 days late” hit harder", "Go closer when “Send a nudge” is pressed", "Cut it to 11 seconds"],
    selection: ["Make “21 days late” larger", "Go closer on “Send a nudge”", "Cut this part to 8 seconds"],
  })
  expect(filmSuggestions(view, [second!]).selection).toEqual([
    "Make “Paid today” larger",
    "Move the camera closer",
    "Cut this part to 3 seconds",
  ])
})

it.each([
  ["hidden", { hidden: true }],
  ["gone from the first beat", { motion: { moves: [{ id: 1, at: 0, for: 0, to: { opacity: 0 } }] } }],
  ["typed later", { motion: { moves: [{ id: 1, at: 3, from: { typed: 0 } }] } }],
  ["uncovered later", { motion: { moves: [{ id: 1, at: 3, from: { reveal: 0 } }] } }],
])("never names words that are %s", (_, props) => {
  const { props: was, ...rest } = text("Jane Doe 555", 400)
  const secret = { ...rest, props: { ...was, ...props } }
  const view = filmOfShots({ props: { timing: { beats: 8 } }, children: [secret, text("Paid today", 90)] })
  expect(filmSuggestions(view, []).deck[0]).toBe("Make “Paid today” hit harder")
})

it("falls back to words for any film where a film has no words, no press and little time", () => {
  const view = filmOfShots({ props: { timing: { beats: 4 } }, children: [text("Latebird", 300, arrives)] })
  expect(filmSuggestions(view, []).deck).toEqual([
    "Make the opening bolder",
    "Give it one great moment",
    "Let the ending stand longer",
  ])
  expect(filmSuggestions(filmOfShots(), []).deck).toEqual([])
})

it("cuts a long line between two words, and stays the same while nothing it says changes", () => {
  const line = (size: number) =>
    filmOfShots({ props: { timing: { beats: 4 } }, children: [text("Every meeting\nanswers one question", size)] })
  const [was, now] = [line(90), line(80)].map((view) => filmSuggestions(view, []))
  expect(was!.deck[0]).toBe("Make “Every meeting answers one…” hit harder")
  expect(sameSuggestions(was!, now!)).toBe(true)
  expect(sameSuggestions(was!, { ...now!, selection: ["Make this part bolder"] })).toBe(false)
})
