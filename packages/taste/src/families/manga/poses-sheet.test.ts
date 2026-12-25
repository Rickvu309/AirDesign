import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { type CharacterSpec, characterCap } from "./character.js"
import { handShapes } from "./hands.js"
import { characterLayers } from "./layers.js"
import { outfitNames } from "./outfits.js"
import { poseNames } from "./poses.js"
import {
  type Keep,
  actCells,
  actRows,
  bodyCells,
  bodyPoses,
  fightCells,
  handCells,
  heldCells,
  heldPoses,
  poseCells,
  poseSpec,
} from "./testing/poses.js"
import { type Cell, sheetBase, sheetSvg } from "./testing/sheet.js"

const out = process.env.MANGA_SHEET
const every: Keep = () => true
const unlessSaving = (some: Keep): Keep => (out === undefined ? some : every)
const oneTurn = (turns: number, from = 0) => unlessSaving((row, turn) => turn === (row + from) % turns)
const oneCell = (rows: number, turns: number, at: number) =>
  unlessSaving((row, turn) => row === at % rows && turn === at % turns)
const fullest: Partial<CharacterSpec> = {
  look: { ...sheetBase.look, outfit: "coat", hair: "bun" },
  marks: ["blush", "sweat", "anger"],
}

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

  for (const [at, outfit] of outfitNames.entries())
    it(`dresses the ${outfit} outfit, lit and flat`, { timeout: 60_000 }, async () => {
      for (const [other, light] of [45, undefined].entries()) {
        const cells = bodyCells(outfit, light, oneCell(bodyPoses.length, 5, at * 2 + other))
        expect(cells.length).toBeGreaterThan(0)
        expect(cells.every((cell) => cell.strokes.length > 30)).toBe(true)
        await save(`body-${outfit}-${light === undefined ? "flat" : "lit"}`, cells)
      }
    })

  for (let page = 0; page * 9 < poseNames.length; page++)
    it(
      `draws poses ${String(page * 9 + 1)} to ${String(Math.min(poseNames.length, page * 9 + 9))} under the layer cap`,
      { timeout: 60_000 },
      async () => {
        const names = poseNames.slice(page * 9, page * 9 + 9)
        const cells = poseCells(names, oneTurn(5, page), out === undefined ? fullest : {})
        expect(new Set(cells.map(({ y }) => y)).size).toBe(names.length)
        for (const { strokes, y, w, h } of cells) {
          const name = names[y / h]!
          expect(strokes.length, name).toBeGreaterThan(40)
          expect(characterLayers(strokes, w - 10, h - 10).length, name).toBeLessThanOrEqual(
            characterCap(poseSpec(name)),
          )
        }
        await save(`poses-${String(page + 1)}`, cells)
      },
    )

  it("puts props in the hands", { timeout: 120_000 }, async () => {
    for (const [at, holding] of (
      [
        { right: "katana" },
        { right: "umbrella-open" },
        { right: "phone" },
        { left: "school-bag" },
        { right: "cup" },
        { right: "katana", left: "katana-sheath" },
      ] as const
    ).entries()) {
      const cells = heldCells(holding, oneCell(heldPoses.length, 5, at))
      expect(cells.length).toBeGreaterThan(0)
      expect(cells.every((cell) => cell.strokes.length > 40)).toBe(true)
      await save(`held-${Object.values(holding).join("-")}`, cells)
    }
  })

  it("wears a helmet and the dress, flight suit, kimono and ao dai", { timeout: 60_000 }, async () => {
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
      oneTurn(4),
    )
    expect(cells.length).toBeGreaterThanOrEqual(looks.length)
    expect(cells.every((cell) => cell.strokes.length > 30)).toBe(true)
    await save("wardrobe", cells)
  })

  for (let page = 0; page * 5 < actRows.length; page++)
    it(
      `draws acting rows ${String(page * 5 + 1)} to ${String(Math.min(actRows.length, page * 5 + 5))}`,
      { timeout: 60_000 },
      async () => {
        const rows = actRows.slice(page * 5, page * 5 + 5)
        const cells = actCells(rows, oneTurn(4, page))
        expect(cells.length).toBeGreaterThanOrEqual(rows.length)
        expect(cells.every((cell) => cell.strokes.length > 40)).toBe(true)
        await save(`acts-${String(page + 1)}`, cells)
      },
    )

  for (const [at, outfit] of (["casual", "coat"] as const).entries())
    it(`draws the adult fight poses in the ${outfit} outfit`, { timeout: 60_000 }, async () => {
      const cells = fightCells(
        outfit,
        unlessSaving((row, turn) => row % 2 === at && turn === row % 3),
      )
      expect(cells.length).toBeGreaterThan(0)
      expect(cells.every((cell) => cell.strokes.length > 40)).toBe(true)
      await save(`fights-${outfit}`, cells)
    })
})
