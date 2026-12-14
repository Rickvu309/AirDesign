import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { handShapes } from "./hands.js"
import { outfitNames } from "./outfits.js"
import { poseNames } from "./poses.js"
import { bodyCells, handCells, heldCells, poseCells } from "./testing/poses.js"
import { type Cell, sheetSvg } from "./testing/sheet.js"

const out = process.env.MANGA_SHEET

async function save(name: string, cells: readonly Cell[]) {
  if (out === undefined) return
  mkdirSync(out, { recursive: true })
  const svg = sheetSvg(cells)
  writeFileSync(join(out, `${name}.svg`), svg)
  const { createCanvas, loadImage } = await import("@napi-rs/canvas")
  const image = await loadImage(Buffer.from(svg))
  const canvas = createCanvas(image.width, image.height)
  canvas.getContext("2d").drawImage(image, 0, 0)
  writeFileSync(join(out, `${name}.png`), canvas.toBuffer("image/png"))
}

describe("the pose and hand sheets", () => {
  it("draws every hand shape at every view for both sides", async () => {
    const cells = handCells()
    expect(cells).toHaveLength(handShapes.length * 8)
    expect(cells.every((cell) => cell.strokes.length >= 6)).toBe(true)
    await save("hands", cells)
  })

  it("dresses every outfit in six poses at five turns, lit and flat", { timeout: 90_000 }, async () => {
    for (const outfit of outfitNames)
      for (const light of [45, undefined]) {
        const cells = bodyCells(outfit, light)
        expect(cells.every((cell) => cell.strokes.length > 30)).toBe(true)
        await save(`body-${outfit}-${light === undefined ? "flat" : "lit"}`, cells)
      }
  })

  it("draws every pose at five turns", { timeout: 60_000 }, async () => {
    for (let page = 0; page * 9 < poseNames.length; page++) {
      const cells = poseCells(poseNames.slice(page * 9, page * 9 + 9))
      expect(cells.every((cell) => cell.strokes.length > 40)).toBe(true)
      await save(`poses-${String(page + 1)}`, cells)
    }
  })

  it("puts props in the hands in six poses at five turns", { timeout: 120_000 }, async () => {
    for (const holding of [
      { right: "katana" },
      { right: "umbrella-open" },
      { right: "phone" },
      { left: "school-bag" },
      { right: "cup" },
      { right: "katana", left: "katana-sheath" },
    ] as const) {
      const cells = heldCells(holding)
      expect(cells.every((cell) => cell.strokes.length > 40)).toBe(true)
      await save(`held-${Object.values(holding).join("-")}`, cells)
    }
  })
})
