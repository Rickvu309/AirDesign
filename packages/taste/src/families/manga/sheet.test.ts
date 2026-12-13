import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { sheetCells, sheetColumns, sheetSvg, sheetViews } from "./testing/sheet.js"

const out = process.env.MANGA_SHEET

describe("contact sheet", () => {
  it("draws every view and column", async () => {
    const views = out === undefined ? sheetViews.slice(2, 3) : sheetViews
    const cells = sheetCells(views)
    expect(cells).toHaveLength(views.length * sheetColumns.length)
    expect(cells.every((cell) => cell.strokes.length > 20)).toBe(true)
    if (out === undefined) return
    mkdirSync(out, { recursive: true })
    const svg = sheetSvg(cells)
    writeFileSync(join(out, "sheet.svg"), svg)
    const { createCanvas, loadImage } = await import("@napi-rs/canvas")
    const image = await loadImage(Buffer.from(svg))
    const canvas = createCanvas(image.width, image.height)
    canvas.getContext("2d").drawImage(image, 0, 0)
    writeFileSync(join(out, "sheet.png"), canvas.toBuffer("image/png"))
  })
})
