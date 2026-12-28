import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import type { SplitPart } from "./index.js"
import { layeredFilm } from "./testing/open-film.js"
import { splitDeck } from "./testing/split-deck.js"
import { splitScreen } from "./testing/split-screen.js"

const [page, card, button, title, label] = splitScreen as readonly [
  SplitPart,
  SplitPart,
  SplitPart,
  SplitPart,
  SplitPart,
]
type Words = Extract<SplitPart, { readonly kind: "words" }>
type Change = Partial<Omit<Words, "kind">>

const line = (id: number, text: string, y: number, more: Change = {}): Words => ({
  ...(title as Words),
  id,
  parent: 0,
  name: text,
  text,
  box: { x: 760, y, w: 200, h: 20 },
  baseline: y + 20,
  ...more,
})
const customers = [line(10, "Halden Bikes", 100), line(11, "Ofra Ceramics", 200), line(12, "Lune Bakery", 300)]
const before = [page, card, button, title, label, ...customers]
const shown = (layers: readonly SplitPart[], width = 1200, height = 600) =>
  ({ ok: true, width, height, clear: false, layers }) as const
const said = (layers: readonly SplitPart[], from: string, text: string, more: Change = {}) =>
  layers.map((part) => (part.kind === "words" && part.text === from ? { ...part, name: text, text, ...more } : part))
const pushedDown = (layers: readonly SplitPart[], by: number) =>
  layers.map((part): SplitPart => {
    if (part.parent !== 0 || part.box.y < 200) return part
    const box = { ...part.box, y: part.box.y + by }
    return part.kind === "words" ? { ...part, box, baseline: part.baseline + by } : { ...part, box }
  })

const image = "brand:spotify.com"

async function filmed(now: readonly SplitPart[], width?: number, height?: number) {
  const deck = await splitDeck(layeredFilm)
  const { run, later, fold, named } = deck
  const box = "{ x: 300, y: 100, w: 1200, h: 600 }"
  later.push(shown(before))
  const made = await run(
    `split({ target: insert({ parent: slide, kind: "picture", name: "Invoices", fill: { image: "brand:acme.example" }, box: ${box} }) })`,
  )
  const id = made.result.id as string
  const swap = async (target = id, words = "") => {
    later.push(shown(before), shown(now, width, height))
    return run(`split({ target: "${target}", image: "${image}"${words} })`)
  }
  const all = () => doom.descendantsOf(fold(), id as doom.NodeId)
  const texts = () => all().flatMap((node) => doom.propOf(node, "text")?.chars ?? [])
  const idOf = (name: string) => named(name).id
  const boxOf = (node: string) => doom.propOf(fold().nodes.get(node as doom.NodeId), "box")
  return { ...deck, id, swap, all, texts, idOf, boxOf }
}

describe("a new screenshot in the place of an old one", () => {
  it("changes the words that changed and keeps every layer and its moves", async () => {
    const { run, swap, all, idOf, fold } = await filmed(said(before, "New order", "Add order"))
    const words = idOf("New order")
    expect((await run(`animate({ target: "${words}", at: 1, to: { scale: 0.9 }, back: true })`)).ok).toBe(true)
    const motion = doom.propOf(fold().nodes.get(words), "motion")
    const ids = all().map((node) => node.id)
    const { ok, result } = await swap()
    expect(ok).toBe(true)
    expect(result).toEqual({
      id: expect.any(String),
      changed: [`${words} "New order" now says "Add order"`],
      moved: [],
      added: [],
      gone: [],
    })
    expect(all().map((node) => node.id)).toEqual(ids)
    expect(doom.propOf(fold().nodes.get(words), "text")?.chars).toBe("Add order")
    expect(doom.propOf(fold().nodes.get(words), "motion")).toEqual(motion)
    expect(motion?.moves).toHaveLength(1)
  })

  it("takes any part of the old screenshot as the target, and is one step to undo", async () => {
    const { call, deck, swap, idOf, id, texts } = await filmed(said(before, "Orders today", "Orders this week"))
    const was = texts()
    const { result, runId } = await swap(idOf("New order"))
    expect(result.id).toBe(id)
    expect(texts()).toContain("Orders this week")
    expect((await call("undo_run", { deck, runId })).ok).toBe(true)
    expect(texts()).toEqual(was)
  })

  it("keeps what the film changed itself, and does not bring back what it removed", async () => {
    const now = said(said(before, "New order", "Add order"), "Lune Bakery", "Lune Bakery Ltd")
    const { run, swap, texts, idOf } = await filmed(now)
    const [hidden, away] = [idOf("Lune Bakery"), idOf("Ofra Ceramics")]
    const edits = `update({ target: "${hidden}", text: "Customer C" }); remove({ targets: ["${away}"] })`
    expect((await run(edits)).ok).toBe(true)
    const { result } = await swap()
    expect(texts()).toContain("Customer C")
    expect(texts()).toContain("Add order")
    expect(texts()).not.toContain("Ofra Ceramics")
    expect(result.kept).toEqual([`${hidden} "Lune Bakery"`])
    expect(result.note).toContain("listed in kept")
  })

  it("moves what moved, adds what is new and takes away what is gone", async () => {
    const lower = pushedDown(before, 60).filter((part) => part.id !== 12)
    const { swap, idOf, boxOf, texts, named } = await filmed([...lower, line(20, "Moss & Tin", 180)])
    const stays = idOf("Ofra Ceramics")
    const was = boxOf(stays)!
    const { result } = await swap()
    expect(boxOf(stays)).toEqual({ ...was, y: was.y + 60 })
    expect(result.moved).toEqual([`${stays} "Ofra Ceramics"`])
    expect(result.added).toEqual(['"Moss & Tin"'])
    expect(result.gone).toEqual(['"Lune Bakery"'])
    expect(texts()).not.toContain("Lune Bakery")
    expect(doom.propOf(named("Moss & Tin"), "box")!.x).toBe(760)
    expect(result.note).toContain("private details")
  })

  it("says which moves point at something that is gone", async () => {
    const { run, swap, idOf } = await filmed(before.filter((part) => part.id !== 12))
    expect((await run(`animate({ target: "${idOf("Lune Bakery")}", at: 1, to: { scale: 0.9 } })`)).ok).toBe(true)
    const { result } = await swap()
    expect(result.note).toContain('no longer on the screenshot: "Lune Bakery"')
  })

  it("fits a screenshot taken at double sharpness, and one after the other", async () => {
    const twice = (parts: readonly SplitPart[]) =>
      parts.map((part): SplitPart => {
        const { x, y, w, h } = part.box
        const box = { x: x * 2, y: y * 2, w: w * 2, h: h * 2 }
        if (part.kind === "words") {
          const { size, pitch, baseline } = part
          return { ...part, box, size: size * 2, pitch: pitch * 2, baseline: baseline * 2 }
        }
        if (part.kind !== "shape") return { ...part, box }
        const [a, b, c, d] = part.radius
        return { ...part, box, radius: [a * 2, b * 2, c * 2, d * 2] }
      })
    const plain = before.map((part) => (part.kind === "shape" ? { ...part, edge: null, shade: null } : part))
    const next = said(plain, "New order", "Add order")
    const { swap, idOf, boxOf, later, run, id, texts } = await filmed(twice(next), 2400, 1200)
    const [words, size] = [idOf("New order"), boxOf(idOf("Halden Bikes"))]
    expect((await swap()).result.changed).toContain(`${words} "New order" now says "Add order"`)
    expect(boxOf(idOf("Halden Bikes"))).toEqual(size)
    later.push(shown(twice(next), 2400, 1200), shown(said(plain, "New order", "Send order")))
    const again = await run(`split({ target: "${id}", image: "${image}" })`)
    expect(again.result.changed).toContain(`${words} "New order" now says "Send order"`)
    expect(texts()).toContain("Send order")
  })

  it("keeps words nobody is sure of as a sharp picture, and lists them", async () => {
    const { id: _id, ...unsure } = splitScreen.at(-1)!
    const now = before.map((part) =>
      part === customers[0] ? ({ ...unsure, id: 10, text: "Hlden", box: part.box } as SplitPart) : part,
    )
    const fresh = { ...unsure, id: 30, name: "Words", text: "Pel Studio", box: { x: 760, y: 420, w: 90, h: 20 } }
    const { swap, idOf, fold, named } = await filmed([...now, fresh as SplitPart])
    const name = idOf("Halden Bikes")
    const { result } = await swap()
    expect(result.unsure).toEqual([
      { id: name, reads: "Hlden" },
      { id: named("Words").id, reads: "Pel Studio" },
    ])
    expect(doom.propOf(fold().nodes.get(name), "text")).toBeUndefined()
    expect(doom.propOf(fold().nodes.get(name), "fills")).toMatchObject([{ kind: "image", fit: "crop" }])
  })

  it("refuses another page of the app, and a frame that holds no screenshot", async () => {
    const other = before.map((part, at) => (part.kind === "words" ? { ...part, text: `Setting ${String(at)}` } : part))
    const { swap, texts, run, fold } = await filmed(other)
    const was = texts()
    expect(await swap()).toMatchObject({ ok: false, refusal: "other", field: "image" })
    expect(texts()).toEqual(was)
    const slide = doom.slidesOf(fold())[0]!.id
    const frame = `insert({ parent: "${slide}", kind: "frame", name: "Empty", box: { x: 0, y: 0, w: 90, h: 90 } })`
    expect(await run(`split({ target: ${frame}, image: "${image}" })`)).toMatchObject({ ok: false, refusal: "unsplit" })
  })

  it("puts a new picture into a screenshot that is still whole, in the same window", async () => {
    const { run, fold } = await splitDeck()
    const box = "{ x: 300, y: 100, w: 1200, h: 600 }"
    const { result: id } = await run(
      `insert({ parent: slide, kind: "picture", name: "Invoices", fill: { image: "brand:acme.example" }, box: ${box} })`,
    )
    const { result } = await run(`split({ target: "${id}", image: "${image}" })`)
    expect(result.id).toBe(id)
    const node = fold().nodes.get(id as doom.NodeId)
    expect(doom.propOf(node, "box")).toMatchObject({ w: 1200, h: 600 })
    expect(doom.propOf(node, "fills")).toMatchObject([
      { kind: "image", fit: "crop", crop: { x: 0, y: 0, w: 1, h: 0.5 } },
    ])
  })

  it.each([
    ["taller", "spotify.com", 600, { fit: "crop", crop: { x: 0, y: 0, w: 1, h: 0.5 } }],
    ["shorter", "stripe.com", 499.2, { fit: "fill" }],
  ] as const)("keeps the size of a picture with room beside it when the new one is %s", async (_, brand, h, fill) => {
    const { run, fold } = await splitDeck()
    const box = "{ x: 300, y: 100, w: 1600, h: 600 }"
    const { result: id } = await run(
      `insert({ parent: slide, kind: "picture", name: "Invoices", fill: { image: "brand:acme.example" }, box: ${box} })`,
    )
    expect((await run(`split({ target: "${id}", image: "brand:${brand}" })`)).ok).toBe(true)
    const node = fold().nodes.get(id as doom.NodeId)
    expect(doom.propOf(node, "box")).toMatchObject({ x: 500, y: 100, w: 1200, h: expect.closeTo(h, 0) })
    expect(doom.propOf(node, "fills")).toMatchObject([{ kind: "image", ...fill }])
  })
  it("keeps the shape and the top edge of a turned picture when the new one is shorter", async () => {
    const { run, fold } = await splitDeck()
    const box = "{ x: 300, y: 100, w: 1600, h: 600, rotation: 90 }"
    const { result: id } = await run(
      `insert({ parent: slide, kind: "picture", name: "Invoices", fill: { image: "brand:acme.example" }, box: ${box} })`,
    )
    await run(`split({ target: "${id}", image: "brand:stripe.com" })`)
    const { x, y, w, h, rotation } = doom.propOf(fold().nodes.get(id as doom.NodeId), "box")!
    expect([w, h, rotation]).toEqual([1200, expect.closeTo(499.2, 0), 90])
    expect([x + w / 2 + h / 2, y + h / 2]).toEqual([expect.closeTo(1100 + 300, 0), expect.closeTo(400, 0)])
  })
})
