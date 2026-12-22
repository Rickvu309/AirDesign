import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, style, formats } from "../../../index.js"
import { drawnNotes } from "../../../testing/drawn-notes.js"

const estimate = doom.measureWith({})

function drawn(props: object) {
  const { theme } = style("consulting")!
  const tree = block("product-list", props, { theme, size: formats[0]!.size })
  const grown = doom.doomFromTree({ theme, size: formats[0]!.size, slides: [{ children: [tree] }] })
  const [root] = doom.resolveSlide(grown.doom, grown.slides[0]!, estimate)
  const stored = (node: doom.Resolved) => grown.doom.nodes.get(node.id as doom.NodeId)!
  const nameOf = (node: doom.Resolved) => doom.propOf(stored(node), "name")
  const textOf = (node: doom.Resolved) => doom.propOf(stored(node), "text")?.chars
  const all = (node: doom.Resolved): doom.Resolved[] => [node, ...node.children.flatMap(all)]
  const texts = (node: doom.Resolved) =>
    all(node).flatMap((each) => (textOf(each) === undefined ? [] : [textOf(each)!.replaceAll("\u00a0", " ")]))
  const pictures = all(root!)
    .filter((node) => doom.propOf(stored(node), "role") === "picture")
    .map((node) => ({ w: node.box.w, h: node.box.h, fill: doom.propOf(stored(node), "fills")?.[0]?.kind }))
  return {
    box: root!.box,
    rows: root!.children.map((child) => ({ name: nameOf(child), texts: texts(child) })),
    pictures,
  }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`product-list drew ${JSON.stringify(props)}`)
}

const sofa = { room: "Living room", name: "Linen sofa", size: "280 x 95 cm", code: "FB-01", quantity: 1, price: 62 }
const rug = { room: "Living room", name: "Wool rug", size: "320 x 220 cm", code: "", quantity: 1, price: 18.5 }
const stool = { room: "Kitchen", name: "Oak stool", size: "45 cm seat", code: "WD-01", quantity: 3, price: 4.2 }

describe("the product list", () => {
  it("groups the products by room, multiplies each line and closes with one total it computed", () => {
    const { rows } = drawn({ unit: "Million VND", items: [sofa, stool, rug] })
    expect(rows.map(({ texts }) => texts)).toEqual([
      ["Room", "Item", "Size", "Finish", "Qty", "Each", "Million VND"],
      [
        "Living room",
        "Subtotal 80.5",
        "Linen sofa",
        "280 x 95 cm",
        "FB-01",
        "1",
        "62.0",
        "62.0",
        "Wool rug",
        "320 x 220 cm",
        "",
        "1",
        "18.5",
        "18.5",
      ],
      ["Kitchen", "Subtotal 12.6", "Oak stool", "45 cm seat", "WD-01", "3", "4.2", "12.6"],
      ["Total", "93.1"],
    ])
  })

  it("leaves out the size and finish columns when no product on the slide fills them", () => {
    const bare = (item: typeof sofa) => ({
      room: item.room,
      name: item.name,
      quantity: item.quantity,
      price: item.price,
    })
    const { rows } = drawn({ unit: "Million VND", items: [bare(sofa), bare(stool)] })
    expect(rows.map(({ texts }) => texts)).toEqual([
      ["Room", "Item", "Qty", "Each", "Million VND"],
      ["Living room", "Subtotal 62.0", "Linen sofa", "1", "62.0", "62.0"],
      ["Kitchen", "Subtotal 12.6", "Oak stool", "3", "4.2", "12.6"],
      ["Total", "74.6"],
    ])
    expect(drawn({ unit: "Million VND", items: [{ ...bare(sofa), code: "FB-01" }] }).rows[0]!.texts).toEqual([
      "Room",
      "Item",
      "Finish",
      "Qty",
      "Each",
      "Million VND",
    ])
  })

  it("leaves the picture column out when no product has a picture", () => {
    expect(drawn({ unit: "Million VND", items: [sofa, stool] }).pictures).toEqual([])
  })

  it("prints full Vietnamese dong with plain thousands", () => {
    const { rows } = drawn({
      unit: "VND",
      items: [
        { ...sofa, price: 62_000_000 },
        { ...stool, price: 4_200_000 },
      ],
    })
    expect(rows.at(-1)!.texts).toEqual(["Total", "74,600,000"])
  })

  it("gives each product its picture and leaves plain space where one is missing", () => {
    const hash = "a".repeat(64)
    const { pictures } = drawn({ unit: "Million VND", items: [{ ...sofa, picture: hash }, stool] })
    expect(pictures).toEqual([{ w: 96, h: 72, fill: "image" }])
  })

  it("leaves an unpriced product out of every total and says so under the list", () => {
    const { rows } = drawn({ unit: "Million VND", items: [sofa, { ...rug, price: null }, stool] })
    expect(rows.at(1)!.texts.slice(0, 2)).toEqual(["Living room", "Subtotal 62.0"])
    expect(rows.at(-2)!.texts).toEqual(["Total", "74.6"])
    expect(rows.at(-1)!.texts).toEqual(["1 product is not priced yet and is left out of the totals."])
  })

  it("draws the budget by room from the same items", () => {
    const { rows } = drawn({ unit: "Million VND", view: "rooms", items: [sofa, stool, rug] })
    expect(rows.map(({ texts }) => texts)).toEqual([
      ["Room", "Million VND", "What it covers"],
      ["Living room", "80.5", "Linen sofa, wool rug"],
      ["Kitchen", "12.6", "Oak stool"],
      ["Total", "93.1", ""],
    ])
  })

  it("lists only the rooms asked for, with no total that repeats one room's, and names the whole list's total", () => {
    const { rows } = drawn({ unit: "Million VND", rooms: ["Kitchen"], items: [sofa, stool, rug] })
    expect(rows.map(({ texts }) => texts).slice(1)).toEqual([
      ["Kitchen", "Subtotal 12.6", "Oak stool", "45 cm seat", "WD-01", "3", "4.2", "12.6"],
      ["Showing 1 of 2 rooms. All rooms total 93.1."],
    ])
  })

  it("notes eleven products and nine rooms, draws them, and refuses more products than a slide's body holds", () => {
    const many = (count: number, room: (at: number) => string = () => "Hall") =>
      Array.from({ length: count }, (_, at) => ({ room: room(at), name: `Chair ${String(at + 1)}`, price: 4 }))
    const notes = (said: string) => ({
      notes: [{ field: "items", code: "block-count", note: expect.stringContaining(said) }],
      problems: [],
    })
    expect(drawnNotes("product-list", { items: many(10) })).toMatchObject({ notes: [], problems: [] })
    expect(drawnNotes("product-list", { items: many(11) })).toMatchObject(notes("11 products"))
    expect(drawnNotes("product-list", { items: many(14) })).toMatchObject(notes("14 products"))
    const rooms = many(9, (at) => `Room ${String(at + 1)}`)
    expect(drawnNotes("product-list", { view: "rooms", items: rooms })).toMatchObject(notes("9 rooms"))
    const tall = refusal({ items: many(20) })
    expect(tall.field).toBe("box")
    expect(tall.message).toContain("rooms")
  })

  it("refuses a price that is not a number and names the fix", () => {
    const error = refusal({ unit: "Million VND", items: [{ ...sofa, price: "62m" }] })
    expect(error.field).toBe("items")
    expect(error.message).toContain("Linen sofa")
    expect(error.message).toContain("such as 62")
  })

  it("refuses a price with too many decimals on a later row, naming that product", () => {
    const error = refusal({ unit: "Million VND", items: [sofa, { ...rug, price: 0.000001 }] })
    expect(error.field).toBe("items")
    expect(error.message).toContain("Wool rug")
  })

  it("refuses a room the items never name", () => {
    const error = refusal({ unit: "Million VND", rooms: ["Hall"], items: [sofa] })
    expect(error.field).toBe("rooms")
    expect(error.message).toContain("Living room")
  })
})
