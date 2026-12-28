import { describe, expect, it } from "vitest"

import type { SplitPart } from "./index.js"
import { splitScreen } from "./testing/split-screen.js"
import { swappedFilm } from "./testing/swapped-film.js"

type Words = Extract<SplitPart, { readonly kind: "words" }>
type Shape = Extract<SplitPart, { readonly kind: "shape" }>

const page = splitScreen[0] as Shape
const plain = splitScreen.find((part) => part.kind === "words") as Words
const card = splitScreen.find((part) => part.kind === "shape" && part.id !== page.id) as Shape
const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const menu = ["Overview", "Customers", "Reports", "Settings"]
const plans = ["Archive files", "Plan offsite", "Write notes", "Update pricing", "", "Pay suppliers", "Move servers"]
const later = ["Prepare demo", "", "Ship it", "", "Check backups", "", "Meet investors"]

const words = (id: number, text: string, x: number, y: number, parent = 0): SplitPart => ({
  ...plain,
  id,
  parent,
  name: text,
  text,
  size: 16,
  baseline: y + 12,
  box: { x, y, w: text.length * 8, h: 12 },
})

function month(events: readonly string[], banner: boolean) {
  const top = banner ? 162 : 100
  const cells = events.flatMap((event, at): SplitPart[] => {
    const [x, y, id] = [260 + (at % 7) * 130, top + 30 + Math.floor(at / 7) * 150, 100 + at * 3]
    return [
      {
        ...card,
        id,
        parent: 0,
        name: "Day",
        box: { x, y, w: 124, h: 144 },
        fill: { kind: "flat", rgb: [255, 255, 255] },
      },
      words(id + 1, String(at + 6), x + 8, y + 8, id),
      ...(event === "" ? [] : [words(id + 2, event, x + 8, y + 40, id)]),
    ]
  })
  const notice = banner ? [words(30, "Your trial ends in three days", 276, 116)] : []
  const whole = { ...page, box: { x: 0, y: 0, w: 1200, h: 1200 } }
  const heads = days.map((day, at) => words(20 + at, day, 268 + at * 130, top))
  const side = menu.map((text, at) => words(10 + at, text, 30, 100 + at * 36))
  const layers = [whole, words(1, "October", 260, 30), ...side, ...notice, ...heads, ...cells]
  return { ok: true, width: 1200, height: 1200, clear: false, layers } as const
}

const steps: readonly (readonly [events: readonly string[], banner: boolean])[] = [
  [[...plans, ...later], false],
  [[...plans.slice(0, 6), ...later, "Move servers"], false],
  [[...plans.slice(1), ...later, "Archive files"], true],
  [["Book flights", ...plans.slice(1), ...later.slice(1), "Prepare demo"], false],
  [["Book flights", ...later, ...plans.slice(1)], false],
  [[...later, ...plans], true],
  [[...plans, ...later], false],
]

describe("one new screenshot after another", () => {
  it("shows every word where the newest screenshot has it, and no card lies over a word", async () => {
    const { seen, swap } = await swappedFilm(month(...steps[0]!))
    for (const [at, step] of steps.slice(1).entries()) {
      const now = month(...step)
      const { ok } = await swap(now, month(...steps[at]!))
      expect(ok).toBe(true)
      const drawn = now.layers.filter((part): part is Words => part.kind === "words")
      const film = seen()
      const shown = film.filter(({ text }) => text !== undefined && text !== "")
      expect(shown.map(({ text }) => text).toSorted()).toEqual(drawn.map(({ text }) => text).toSorted())
      const [title, head] = [film.find(({ text }) => text === "October")!, drawn[0]!]
      for (const { text, box } of drawn) {
        const own = film.findIndex((each) => each.text === text)
        const { x, y, w, h } = film[own]!
        expect(Math.abs(x - box.x)).toBeLessThan(2)
        expect(Math.abs(y - title.y - (box.y - head.box.y))).toBeLessThan(2)
        const [across, down] = [x + w / 2, y + h / 2]
        const over = film.slice(own + 1).filter((each) => {
          const [right, foot] = [each.x + each.w, each.y + each.h]
          return (
            each.text === undefined &&
            each.h === 144 &&
            each.x < across &&
            right > across &&
            each.y < down &&
            foot > down
          )
        })
        expect(over).toEqual([])
      }
    }
  })

  it("keeps every layer when the same page is read a pixel off", async () => {
    const was = month(...steps[0]!)
    const { seen, swap } = await swappedFilm(was)
    const before = seen().map(({ id }) => id)
    const layers = was.layers.map((part, at): SplitPart => {
      const { x, y, w, h } = part.box
      const box = { x: x + (at % 3) - 1, y: y + ((at + 1) % 3) - 1, w, h }
      return at === 0 ? part : part.kind === "words" ? { ...part, box, baseline: box.y + 12 } : { ...part, box }
    })
    const { result } = await swap({ ...was, layers })
    expect(seen().map(({ id }) => id)).toEqual(before)
    expect([result.added, result.gone, result.changed]).toEqual([[], [], []])
  })
})
