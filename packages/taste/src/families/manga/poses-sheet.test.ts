import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { CharacterSpec } from "./character.js"
import { handShapes } from "./hands.js"
import { outfitNames } from "./outfits.js"
import { poseNames } from "./poses.js"
import { actCells, actRows, bodyCells, fightCells, handCells, heldCells, poseCells } from "./testing/poses.js"
import { type Cell, sheetBase, sheetSvg } from "./testing/sheet.js"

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

  for (const outfit of outfitNames)
    it(`dresses the ${outfit} outfit in six poses at five turns, lit and flat`, { timeout: 60_000 }, async () => {
      for (const light of [45, undefined]) {
        const cells = bodyCells(outfit, light)
        expect(cells.every((cell) => cell.strokes.length > 30)).toBe(true)
        await save(`body-${outfit}-${light === undefined ? "flat" : "lit"}`, cells)
      }
    })

  for (let page = 0; page * 9 < poseNames.length; page++)
    it(
      `draws poses ${String(page * 9 + 1)} to ${String(Math.min(poseNames.length, page * 9 + 9))} at five turns`,
      { timeout: 60_000 },
      async () => {
        const cells = poseCells(poseNames.slice(page * 9, page * 9 + 9))
        expect(cells.every((cell) => cell.strokes.length > 40)).toBe(true)
        await save(`poses-${String(page + 1)}`, cells)
      },
    )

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

  it("wears a helmet and the dress, flight suit, kimono and ao dai at four turns", { timeout: 60_000 }, async () => {
    const looks: readonly (Partial<CharacterSpec["look"]> & { readonly shot?: CharacterSpec["shot"] })[] = [
      { outfit: "flightSuit", headwear: "helmet" },
      { outfit: "flightSuit", headwear: "helmet", shot: "bust" },
      { outfit: "dress", hair: "long" },
      { outfit: "kimono", hair: "bun" },
      { outfit: "aoDai", hair: "long" },
    ]
    const cells = actCells(
      looks.map(({ shot, ...look }) => ({
        look: { ...sheetBase.look, ...look },
        ...(shot === undefined ? {} : { shot }),
      })),
    )
    expect(cells.every((cell) => cell.strokes.length > 30)).toBe(true)
    await save("wardrobe", cells)
  })

  for (let page = 0; page * 5 < actRows.length; page++)
    it(
      `draws acting rows ${String(page * 5 + 1)} to ${String(Math.min(actRows.length, page * 5 + 5))} at four turns`,
      { timeout: 60_000 },
      async () => {
        const cells = actCells(actRows.slice(page * 5, page * 5 + 5))
        expect(cells.every((cell) => cell.strokes.length > 40)).toBe(true)
        await save(`acts-${String(page + 1)}`, cells)
      },
    )

  for (const outfit of ["casual", "coat"] as const)
    it(`draws the adult fight poses in the ${outfit} outfit at three turns`, { timeout: 60_000 }, async () => {
      const cells = fightCells(outfit)
      expect(cells.every((cell) => cell.strokes.length > 40)).toBe(true)
      await save(`fights-${outfit}`, cells)
    })
})
