import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import type { SplitPart } from "./index.js"
import { splitDeck } from "./testing/split-deck.js"
import { splitScreen } from "./testing/split-screen.js"

type Words = Extract<SplitPart, { readonly kind: "words" }>
type Row = readonly [name: string, status: string, amount: string]

const page = splitScreen[0]!
const plain = splitScreen.find((part) => part.kind === "words") as Words
const columns = [300, 620, 900]
const menu = ["Overview", "Customers", "Reports", "Settings"]

const words = (id: number, text: string, x: number, y: number, size = plain.size): Words => ({
  ...plain,
  id,
  parent: 0,
  name: text,
  text,
  size,
  box: { x, y, w: text.length * 9, h: 14 },
  baseline: y + 14,
})
const screen = (rows: readonly Row[], title = "Invoices", more: readonly SplitPart[] = []) =>
  ({
    ok: true,
    width: 1200,
    height: 800,
    clear: false,
    layers: [
      { ...page, box: { x: 0, y: 0, w: 1200, h: 800 } },
      words(90, title, 300, 40, 30),
      ...menu.map((text, at) => words(91 + at, text, 30, 120 + at * 36)),
      ...rows.flatMap((row, at) =>
        row.map((text, column) => words(at * 3 + column + 1, text, columns[column]!, 120 + at * 48)),
      ),
      ...more,
    ],
  }) as const
type Screen = ReturnType<typeof screen>

const invoices: readonly Row[] = [
  ["Halden Bikes", "Paid", "€400"],
  ["Oak Works", "Open", "€200"],
  ["Tom Reed", "Late", "€400"],
  ["Lune Bakery", "Paid", "€100"],
]
const newest: Row = ["Moss Tin", "Open", "€400"]
const image = "brand:spotify.com"

async function filmed(old: Screen) {
  const deck = await splitDeck()
  const { run, later, fold } = deck
  later.push(old)
  const box = "{ x: 300, y: 100, w: 1200, h: 800 }"
  const made = await run(
    `split({ target: insert({ parent: slide, kind: "picture", name: "Invoices", fill: { image: "brand:acme.example" }, box: ${box} }) })`,
  )
  const id = made.result.id as doom.NodeId
  const seen = (
    parent: doom.NodeId = id,
    from = { x: 0, y: 0 },
  ): { id: string; text?: string; x: number; y: number }[] =>
    doom.childrenOf(fold(), parent).flatMap((node) => {
      if (doom.propOf(node, "hidden") === true) return []
      const box = doom.propOf(node, "box")!
      const at = { x: from.x + box.x, y: from.y + box.y }
      const text = doom.propOf(node, "text")?.chars
      return [{ id: node.id, ...(text === undefined ? {} : { text }), ...at }, ...seen(node.id, at)]
    })
  const table = () => {
    const rows = new Map<number, string[]>()
    for (const { text, x, y } of seen().toSorted((a, b) => a.y - b.y || a.x - b.x))
      if (text !== undefined && text !== "Invoices" && x > 250)
        rows.set(Math.round(y), [...(rows.get(Math.round(y)) ?? []), text])
    return [...rows.values()].map((row) => row.join(" "))
  }
  const cell = (name: string, column: number) => {
    const row = seen().find(({ text }) => text === name)!
    return seen().find(({ x, y }) => Math.abs(x - columns[column]!) < 1 && Math.abs(y - row.y) < 1)!.id
  }
  const edit = async (script: string) => expect((await run(script)).ok).toBe(true)
  const swap = (now: Screen, was = old) => {
    later.push(was, now)
    return run(`split({ target: "${id}", image: "${image}" })`)
  }
  return { ...deck, id, seen, table, cell, edit, swap }
}

describe("a list whose rows moved", () => {
  it("keeps an amount the film wrote itself on its own row, though another row holds the same one", async () => {
    const { table, cell, edit, swap } = await filmed(screen(invoices))
    await edit(`update({ target: "${cell("Tom Reed", 2)}", text: "€999" })`)
    await swap(screen([newest, ...invoices]))
    expect(table()).toEqual([
      "Moss Tin Open €400",
      "Halden Bikes Paid €400",
      "Oak Works Open €200",
      "Tom Reed Late €999",
      "Lune Bakery Paid €100",
    ])
  })

  it("doesn't bring back an amount that was taken out, when a row above it goes away", async () => {
    const { table, cell, edit, swap } = await filmed(screen(invoices))
    await edit(`remove({ targets: ["${cell("Tom Reed", 2)}"] })`)
    await swap(screen(invoices.slice(1)))
    expect(table()).toEqual(["Oak Works Open €200", "Tom Reed Late", "Lune Bakery Paid €100"])
  })

  it("keeps each cell's layer with its row when the last row goes to the top", async () => {
    const { table, cell, swap } = await filmed(screen(invoices))
    const [name, status] = [cell("Lune Bakery", 0), cell("Lune Bakery", 1)]
    const { result } = await swap(screen([invoices[3]!, ...invoices.slice(0, 3)]))
    expect(result).toMatchObject({ changed: [], added: [], gone: [] })
    expect([cell("Lune Bakery", 0), cell("Lune Bakery", 1)]).toEqual([name, status])
    expect(table()[0]).toBe("Lune Bakery Paid €100")
  })

  it("leaves out every amount it could be, when the row it was hidden on can't be told", async () => {
    const { table, cell, edit, swap } = await filmed(screen(invoices))
    await edit(`remove({ targets: ["${cell("Tom Reed", 2)}"] })`)
    const renamed: Row = ["Thomas Read", "Paid today", "€400"]
    const { result } = await swap(screen([newest, renamed, invoices[1]!, invoices[3]!]))
    expect(table().join(" ").match(/€400/g)?.length ?? 0).toBeLessThanOrEqual(1)
    expect(table().find((row) => row.startsWith("Thomas Read"))).not.toContain("€400")
    expect(result.out).toContain('"€400"')
    expect(result.note).toContain("taken out or written over")
  })

  it("puts no amount on a new row, when the film took them all out", async () => {
    const { table, cell, edit, swap } = await filmed(screen(invoices))
    const all = invoices.map(([name]) => `"${cell(name, 2)}"`).join(", ")
    await edit(`remove({ targets: [${all}] })`)
    const { result } = await swap(screen([["Moss Tin", "Open", "€760"], ...invoices]))
    expect(table()).toEqual([
      "Moss Tin Open",
      "Halden Bikes Paid",
      "Oak Works Open",
      "Tom Reed Late",
      "Lune Bakery Paid",
    ])
    expect(result.out).toEqual(['"€760"'])
  })

  it("moves a cover along with the amount it covers", async () => {
    const { seen, cell, edit, swap, id, named } = await filmed(screen(invoices))
    const place = () => {
      const [amount, cover] = [cell("Oak Works", 2), named("Cover").id]
      const at = (own: string) => seen().find((each) => each.id === own)!
      return [at(cover).x - at(amount).x, at(cover).y - at(amount).y]
    }
    const { x, y } = seen().find((each) => each.id === cell("Oak Works", 2))!
    const box = `{ x: ${String(x - 4)}, y: ${String(y - 4)}, w: 60, h: 30 }`
    await edit(`insert({ parent: "${id}", kind: "shape", name: "Cover", fill: "#111111", box: ${box} })`)
    const was = place()
    await swap(screen([newest, ...invoices]))
    expect(seen().find((each) => each.id === named("Cover").id)!.y).toBeCloseTo(y - 4 + 48, 0)
    expect(place()).toEqual(was.map((each) => expect.closeTo(each, 1)))
  })

  it("hides an amount that would come out from under a cover that lies on the slide", async () => {
    const { seen, table, cell, edit, swap } = await filmed(screen(invoices))
    const { x, y } = seen().find((each) => each.id === cell("Oak Works", 2))!
    const box = `{ x: ${String(300 + x - 4)}, y: ${String(100 + y - 4)}, w: 60, h: 30 }`
    await edit(`insert({ parent: slide, kind: "shape", name: "Cover", fill: "#111111", box: ${box} })`)
    const { result } = await swap(screen([newest, ...invoices]))
    expect(table()).toContain("Oak Works Open")
    expect(result.out).toEqual(['"€200"'])
  })
})

describe("a new screenshot nobody is sure about", () => {
  const note = (text: string, y = 500) => words(80, text, 300, y)
  const unsure = (text: string): SplitPart => {
    const { id: _id, ...picture } = splitScreen.at(-1)!
    return { ...picture, id: 80, text, box: note(text).box } as SplitPart
  }

  it("leaves words as they were when the new ones read the same but not for sure, and lists them", async () => {
    const { seen, swap } = await filmed(screen(invoices, "Invoices", [note("Total 1,204 euros")]))
    const { result } = await swap(screen(invoices, "Invoices", [unsure("Total 1,204 euros")]))
    const own = seen().find(({ text }) => text === "Total 1,204 euros")!
    expect(result.left).toEqual([{ id: own.id, reads: "Total 1,204 euros" }])
    expect(result.changed).toEqual([])
  })

  it("doesn't take a lost space for new words", async () => {
    const { seen, swap } = await filmed(screen(invoices, "Invoices", [note("Pay now")]))
    const { result } = await swap(screen(invoices, "Invoices", [note("Paynow")]))
    expect(result).toMatchObject({ changed: [], moved: [], added: [], gone: [] })
    expect(seen().some(({ text }) => text === "Pay now")).toBe(true)
  })

  it("keeps the colour the film gave to one word of a line that changed", async () => {
    const { seen, edit, swap, fold } = await filmed(screen(invoices, "Invoices", [note("Paid by Ana")]))
    const { id } = seen().find(({ text }) => text === "Paid by Ana")!
    await edit(`update({ target: "${id}", ranges: [{ find: "Paid", color: "#ff0000" }] })`)
    await swap(screen(invoices, "Invoices", [note("Paid by Bob")]))
    const text = doom.propOf(fold().nodes.get(id as doom.NodeId), "text")!
    expect(text.chars).toBe("Paid by Bob")
    expect(text.spans.map(({ end, color }) => [end, color === "#ff0000"])).toEqual([
      [4, true],
      [11, false],
    ])
  })

  it("says that a part taken out of the screenshot still shows the old words", async () => {
    const { seen, edit, swap } = await filmed(screen(invoices, "Invoices", [note("Send a nudge")]))
    const { id } = seen().find(({ text }) => text === "Send a nudge")!
    await edit(`move({ targets: ["${id}"], parent: slide })`)
    const { result } = await swap(screen(invoices, "Invoices", [note("Ask nicely")]))
    expect(result.outside).toEqual([{ id, reads: "Ask nicely" }])
  })

  it("refuses another page of the same app, though the whole menu is on both", async () => {
    const { swap, table } = await filmed(screen(invoices))
    const people: readonly Row[] = [
      ["Rosa Lindt", "Can edit", "Remove her"],
      ["Teo Alvarez", "Can look", "Remove them"],
    ]
    expect(await swap(screen(people, "Your team"))).toMatchObject({ ok: false, refusal: "other" })
    expect(table()).toHaveLength(4)
  })
})
