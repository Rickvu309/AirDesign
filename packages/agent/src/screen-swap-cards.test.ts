import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import type { SplitPart } from "./index.js"
import { splitScreen } from "./testing/split-screen.js"
import { swappedFilm } from "./testing/swapped-film.js"

type Words = Extract<SplitPart, { readonly kind: "words" }>
type Card = readonly [name: string, note: string, amount: string, status: string]

const page = splitScreen[0]!
const plain = splitScreen.find((part) => part.kind === "words") as Words
const blurred = splitScreen.find((part) => part.kind === "picture" && part.unsure === true)!
const menu = ["Overview", "Customers", "Reports", "Settings"]
const newest: Card = ["Moss Tin", "Draft", "€760", "Open"]
const cards: readonly Card[] = [
  ["Tom Reed", "Due in 4 days", "€8,102", "Late"],
  ["Lune Bakery", "Draft", "€2,264", "Paid"],
  ["Halden Bikes", "Sent on Monday", "€4,319", "Paid"],
  ["Oak Works", "Draft", "€6,951", "Open"],
]

const words = (id: number, text: string, x: number, y: number, unsure = false): SplitPart => {
  const own = { id, parent: 0, name: text, text, box: { x, y, w: text.length * 8, h: 12 } }
  return unsure ? { ...blurred, ...own } : { ...plain, ...own, size: 16, baseline: y + 12 }
}
const screen = (layers: readonly SplitPart[]) => {
  const whole = { ...page, box: { x: 0, y: 0, w: 1200, h: 800 } }
  return { ok: true, width: 1200, height: 800, clear: false, layers: [whole, ...layers] } as const
}
const grid = (all: readonly Card[], unsure?: string) =>
  screen([
    words(90, "Invoices", 260, 30),
    ...menu.map((text, at) => words(91 + at, text, 30, 100 + at * 36)),
    ...all.flatMap(([name, note, amount, status], at) => {
      const [x, y] = [276 + (at % 3) * 310, 116 + Math.floor(at / 3) * 150]
      const id = at * 4 + 1
      return [
        words(id, name, x, y),
        words(id + 1, note, x, y + 24),
        words(id + 2, amount, x + 258 - amount.length * 8, y + 64, amount === unsure),
        words(id + 3, status, x, y + 92),
      ]
    }),
  ])

describe("cards in a grid", () => {
  it("keeps an amount that was taken out away, when a new card pushes its card on and the amount changed", async () => {
    const { seen, edit, swap } = await swappedFilm(grid(cards))
    await edit(`remove({ targets: ["${seen().find(({ text }) => text === "€8,102")!.id}"] })`)
    const [[name, note, , status], ...others] = cards as [Card, ...Card[]]
    const { result } = await swap(grid([newest, [name, note, "€5,198", status], ...others]))
    const texts = seen().map(({ text }) => text)
    expect(texts).toEqual(expect.arrayContaining(["€760", "€2,264", "€4,319", "€6,951"]))
    expect(texts).not.toContain("€5,198")
    expect(result.kept).toBeUndefined()
  })

  it("moves an amount the film wrote itself along with its card", async () => {
    const { seen, edit, swap } = await swappedFilm(grid(cards))
    await edit(`update({ target: "${seen().find(({ text }) => text === "€2,264")!.id}", text: "€9" })`)
    await swap(grid([newest, ...cards]))
    const [name, own] = ["Lune Bakery", "€9"].map((text) => seen().find((each) => each.text === text)!)
    expect(name!.x).toBeCloseTo(276 + 620, 0)
    expect(own!.x).toBeGreaterThan(name!.x)
    expect(own!.y - name!.y).toBeCloseTo(64, 0)
    expect(seen().map(({ text }) => text)).not.toContain("€2,264")
  })

  it("keeps an amount away that was read for sure and comes back as an unsure picture", async () => {
    const { seen, edit, swap, fold, id } = await swappedFilm(grid(cards))
    await edit(`remove({ targets: ["${seen().find(({ text }) => text === "€8,102")!.id}"] })`)
    const { ok } = await swap(grid([newest, ...cards], "€8,102"))
    expect(ok).toBe(true)
    const shown = new Set(seen().map((each) => each.id as string))
    const pictures = doom
      .descendantsOf(fold(), id)
      .filter((node) => shown.has(node.id) && doom.propOf(node, "fills")?.some(({ kind }) => kind === "image"))
    expect(pictures).toEqual([])
  })
})
