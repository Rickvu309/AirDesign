import { expect, it } from "vitest"

import type { SplitPart } from "./index.js"
import { splitScreen } from "./testing/split-screen.js"
import { swappedFilm } from "./testing/swapped-film.js"

const page = splitScreen[0]!
const plain = splitScreen.find((part) => part.kind === "words")!
const photo = splitScreen.find((part) => part.kind === "picture")!
type Box = readonly [x: number, y: number, w: number, h: number]

const boxOf = ([x, y, w, h]: Box) => ({ x, y, w, h })
const says = (id: number, parent: number, text: string, x: number, y: number) =>
  ({
    ...plain,
    id,
    parent,
    name: text,
    text,
    box: boxOf([x, y, text.length * 9, 16]),
    size: 16,
    baseline: y + 14,
  }) as SplitPart
const shape = (id: number, parent: number, name: string, box: Box) =>
  ({ ...page, id, parent, name, role: "card", box: boxOf(box) }) as SplitPart
const screen = (...layers: readonly SplitPart[]) =>
  ({
    ok: true,
    width: 1200,
    height: 800,
    clear: false,
    layers: [{ ...page, box: boxOf([0, 0, 1200, 800]) }, ...layers],
  }) as const
const onCanvas = (parent: number) => [
  says(10, 0, "Home", 30, 60),
  says(11, 0, "Files", 30, 100),
  says(12, parent, "Quarterly plan", 400, 200),
  says(13, parent, "Notes for the talk", 400, 600),
]
const canvas = shape(20, 0, "Card 2", [240, 0, 960, 800])

it("shows what is new on a canvas that the film was made without", async () => {
  const { seen, swap } = await swappedFilm(screen(...onCanvas(0)))
  const next = [canvas, ...onCanvas(20)]
  const { ok } = await swap(screen(...next, says(14, 20, "Send the page", 700, 400)), screen(...next))
  expect(ok).toBe(true)
  expect(seen().map(({ text }) => text)).toContain("Send the page")
})

it("puts what is new on a card in its own place, though the card now stands on a canvas", async () => {
  const slide = (parent: number) => shape(21, parent, "Card", [370, 100, 700, 600])
  const { seen, swap } = await swappedFilm(screen(slide(0), ...onCanvas(21)))
  const next = [canvas, slide(20), ...onCanvas(21)]
  await swap(screen(...next, says(14, 21, "Send the page", 700, 400)), screen(...next))
  const [added, known] = ["Send the page", "Quarterly plan"].map((text) => seen().find((each) => each.text === text)!)
  expect(added!.x - known!.x).toBeCloseTo(300, 0)
  expect(added!.y - known!.y).toBeCloseTo(200, 0)
})

it("swaps a row that now lies on the panel it used to hold", async () => {
  const words = (row: number, panel: number) => [
    says(30, row, "Three open tasks", 320, 420),
    says(31, panel, "Send invoice", 360, 160),
  ]
  const was = [shape(20, 0, "Row", [300, 120, 600, 340]), shape(21, 20, "Panel", [340, 140, 300, 240])]
  const now = [shape(21, 0, "Panel", [300, 120, 600, 340]), shape(20, 21, "Row", [310, 400, 560, 50])]
  const { seen, swap } = await swappedFilm(screen(...was, ...words(20, 21), ...onCanvas(0)))
  const { ok } = await swap(screen(...now, ...words(20, 21), ...onCanvas(0)))
  expect(ok).toBe(true)
  expect(seen().map(({ text }) => text)).toEqual(expect.arrayContaining(["Three open tasks", "Send invoice"]))
})

it("takes one whole picture for another, and never for a screen with words", async () => {
  const whole = screen({ ...photo, id: 1, parent: 0, name: "Photo", box: boxOf([0, 0, 1200, 800]) } as SplitPart)
  const { swap } = await swappedFilm(screen(...onCanvas(0)))
  expect(await swap(whole)).toMatchObject({ ok: false, refusal: "blurry" })
  expect(await swap(whole, whole)).not.toMatchObject({ refusal: "blurry" })
})
