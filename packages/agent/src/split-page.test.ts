import { describe, expect, it } from "vitest"

import type { SplitPart } from "./deck-host.js"
import { isSamePage } from "./split-page.js"
import { splitScreen } from "./testing/split-screen.js"

type Line = readonly [text: string, x: number, y: number, size?: number]

const plain = splitScreen.find((part) => part.kind === "words")!
const screen = (lines: readonly Line[]) => {
  const page = { ...splitScreen[0]!, box: { x: 0, y: 0, w: 1200, h: 800 } }
  const words = lines.map(([text, x, y, size = 16], at): SplitPart => {
    const box = { x, y, w: text.length * size * 0.5, h: size * 0.75 }
    return { ...plain, id: at + 1, parent: 0, name: text, text, size, box }
  })
  return { ok: true, width: 1200, height: 800, clear: false, layers: [page, ...words] } as const
}
const down = (texts: readonly string[], x: number, step = 36): Line[] =>
  texts.map((text, at) => [text, x, 120 + at * step])
const menu = ["Overview", "Customers", "Reports", "Settings", "Help"]
const [some, others] = [
  ["Halden Bikes", "Oak Works", "Tom Reed", "Lune Bakery"],
  ["Rosa Lindt", "Teo Alvarez", "Birch Cafe", "Sato Prints"],
]
const fields = ["First name", "Last name", "Email address", "Phone number", "Time zone"]

describe("whether a new screenshot shows the same page", () => {
  it.each([
    ["a list with all new customers", 30, 30],
    ["a list with all new customers and a wide menu", 130, 80],
  ])("takes %s under the same title", (_, x, y) => {
    const page = (names: readonly string[]) =>
      screen([...down(menu, x), ["Invoices", 420, y, 28], ...down(names, 420, 48)])
    expect(isSamePage(page(some), page(others))).toBe(true)
  })

  it.each([
    ["a wide menu on the left", 130, 420],
    ["a menu on the right", 1050, 60],
  ])("refuses another page with %s", (_, x, left) => {
    const page = (title: string, texts: readonly string[]) =>
      screen([...down(menu, x), [title, left, 80, 28], ...down(texts, left, 50)])
    expect(isSamePage(page("Invoices", some), page("Your profile", fields))).toBe(false)
  })
})
