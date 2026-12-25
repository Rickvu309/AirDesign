import { describe, expect, it } from "vitest"

import { canvas } from "./testing/draw-canvas.js"

type Told = { readonly code: string; readonly note: string }

async function told(text: string, look: object = {}, fonts: object = { body: "Be Vietnam Pro" }) {
  const { run } = await canvas()
  const answer = await run(
    `variables({ fonts: ${JSON.stringify(fonts)} })
insert({ kind: "text", parent, name: "Line", ...${JSON.stringify({ text, size: 60, font: "Cormorant Garamond", box: { x: 100, y: 100, w: 1600, h: 90 }, ...look })} })`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  return (answer.fields.problems as readonly Told[]).filter(({ code }) => code === "letter-one")
}

describe("a number set in a font whose 1 is drawn like a capital I", () => {
  it.each([
    "0900 000 118",
    "Từ 180.000đ cho 100g",
    "15%  2.150",
    "+84 (0) 912 118 118",
    "Tickets $110 at the door",
    "Hotline 1900 1009",
    "VND110,000 a box",
    "180.000/100g",
    "118",
  ])("is named with a font of the file that reads: %s", async (text) => {
    const [found, ...more] = await told(text)
    expect(more).toEqual([])
    expect(found?.note).toMatch(
      /"Cormorant Garamond" draws 1 like a small capital I, so ".*1.*" reads as letters; set the number in "Be Vietnam Pro"/,
    )
  })

  it.each([
    "The 1911 expedition to the south",
    "1911",
    "1914-1918",
    "1900-1950",
    "November 11, 2026",
    "Khai trương 15/11/2026",
    "14.11.2026",
    "08.00-17.00",
    "2026-11-12",
    "Open 08:00-17:00 or 10:30-11:45",
    "In 2011, 300 people came",
    "Chapters 1, 2, 3, 4, 5, 6 and 7",
    "3 ngày 1 đêm",
    "Q1 25",
    "420.000",
    "Room 12",
  ])("is left alone when no one acts on it, or it holds no 1: %s", async (text) => expect(await told(text)).toEqual([]))

  it("is fine once the number itself takes another font", async () => {
    const ranges = [{ find: "180.000", font: "Inter" }]
    expect(await told("From 180.000 a box", { ranges })).toEqual([])
    expect(await told("From 180.000 a box", { ranges: [{ find: "From", font: "Inter" }] })).toHaveLength(1)
  })

  it("is left alone in italics, whose 1 is drawn as a figure, and inside a block, which sets its own type", async () => {
    expect(await told("0900 000 118", { italic: true })).toEqual([])
    const { run } = await canvas()
    const block = `insert({ kind: "block", block: "headline-number", parent, box: { x: 100, y: 100, w: 800, h: 500 }, value: "$118", words: "a box" })`
    const answer = await run(`variables({ fonts: { heading: "Cormorant Garamond", body: "Vollkorn" } })\n${block}`)
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    expect((answer.fields.problems as readonly Told[]).map(({ code }) => code)).not.toContain("letter-one")
  })

  it("never offers a font with the same fault", async () => {
    const [found] = await told("0900 000 118", {}, { heading: "Italiana", body: "Vollkorn" })
    expect(found?.note).toContain('set the number in "Inter"')
  })
})
