import { describe, expect, it } from "vitest"
import { colourArt as art } from "./colour-art.js"
import { drawCharacter } from "./character.js"
import { characterLayers } from "./layers.js"
import { pointsOf } from "./outline.js"
import { scriptNames, scriptOf } from "./scripts.js"
import { sheetBase } from "./testing/sheet.js"

const hunter = {
  ...sheetBase,
  look: {
    ...sheetBase.look,
    build: "adult" as const,
    hair: "undercut" as const,
    eyes: "sharp" as const,
    outfit: "coat" as const,
  },
  pose: { name: "stand" as const, joints: {} },
  light: 180,
}

const schoolboy = {
  ...sheetBase,
  look: {
    ...sheetBase.look,
    build: "teen" as const,
    hair: "short" as const,
    eyes: "round" as const,
    outfit: "schoolboy" as const,
    hairInk: "black" as const,
  },
  pose: { name: "stand" as const, joints: {} },
  shot: "bust" as const,
  script: "dusk" as const,
}

const channel = (hex: string, at: number) => Number.parseInt(hex.slice(1 + at * 2, 3 + at * 2), 16)
const lightOf = (hex: string) => channel(hex, 0) * 0.3 + channel(hex, 1) * 0.5 + channel(hex, 2) * 0.2

describe("colour pass", () => {
  it("leaves the ink drawing untouched until a colour script is set", () => {
    expect(drawCharacter(hunter, { w: 300, h: 640 }).some((stroke) => stroke.color !== undefined)).toBe(false)
  })

  it("paints each garment apart from skin, with the script's shadow and rim", () => {
    const strokes = drawCharacter(schoolboy, { w: 300, h: 640 })
    const head = strokes.find((stroke) => stroke.name === "Head")
    const shirt = strokes.find((stroke) => stroke.name === "Chest")
    const hair = strokes.find((stroke) => stroke.name === "Hair")
    expect(head?.color).toBeDefined()
    expect(shirt?.color).toBeDefined()
    expect(lightOf(shirt!.color!)).toBeGreaterThan(lightOf(head!.color!) + 18)
    expect(hair?.color).toBe(art.hair.black.base)
    expect(strokes.some((stroke) => stroke.name === "Brow shadow")).toBe(true)
    expect(strokes.find((stroke) => stroke.name === "Cheek shadow")?.color).toBe(
      strokes.find((stroke) => stroke.name === "Nose shadow")?.color,
    )
    expect(strokes.some((stroke) => stroke.name === "Hair shine" && stroke.color !== art.line)).toBe(true)
    expect(strokes.some((stroke) => stroke.name === "Nose shadow" && stroke.color !== undefined)).toBe(true)
    expect(strokes.some((stroke) => stroke.name === "Top shadow" && stroke.color !== undefined)).toBe(true)
    const dusk = scriptOf("dusk")
    expect(strokes.some((stroke) => stroke.name === "Head rim" && stroke.color === dusk.rim)).toBe(true)
    expect(strokes.some((stroke) => stroke.name === "Hair rim" && stroke.color === dusk.rim)).toBe(true)
    expect(strokes.some((stroke) => stroke.color === "#".concat("000000"))).toBe(true)
    const rain = drawCharacter({ ...schoolboy, script: "rain" }, { w: 300, h: 640 })
    const duskShadow = strokes.find((stroke) => stroke.name === "Nose shadow")?.color
    const rainShadow = rain.find((stroke) => stroke.name === "Nose shadow")?.color
    expect(duskShadow).not.toBe(rainShadow)
    const layers = characterLayers(strokes, 300, 640)
    expect(layers.find((layer) => layer.name === "Head")?.props).toMatchObject({
      fills: [{ kind: "solid", color: head?.color }],
    })
    expect(layers.length).toBeLessThanOrEqual(160)
  })

  it("keeps lit skin light under every script and shades the neck under the jaw", { timeout: 20_000 }, () => {
    const down = (d: string) => pointsOf(d).map(([, y]) => y)
    for (const script of scriptNames) {
      const strokes = drawCharacter({ ...schoolboy, script }, { w: 300, h: 640 })
      const head = strokes.find((stroke) => stroke.name === "Head")?.color
      const neck = strokes.find((stroke) => stroke.name === "Neck")
      const shade = strokes.find((stroke) => stroke.name === "Chin shadow")
      expect(head, script).toBeDefined()
      expect(lightOf(head!), script).toBeGreaterThan(lightOf(art.skin.base) - 12)
      expect(neck?.color, script).toBe(head)
      expect(
        strokes.some((stroke) => stroke.name === "Neck shadow"),
        script,
      ).toBe(false)
      expect(shade?.d, script).toBeTruthy()
      expect(shade?.color, script).toBe(strokes.find((stroke) => stroke.name === "Nose shadow")?.color)
      expect(lightOf(shade!.color!), script).toBeLessThan(lightOf(neck!.color!) - 40)
      const neckDown = down(neck!.d)
      const shadeDown = down(shade!.d)
      const top = Math.min(...neckDown)
      const tall = Math.max(...neckDown) - top
      expect(Math.max(...shadeDown) - Math.min(...shadeDown), script).toBeLessThan(tall * 0.28)
      expect(Math.min(...shadeDown), script).toBeLessThan(top + tall * 0.15)
      expect(Math.max(...shadeDown), script).toBeLessThan(top + tall * 0.28)
    }
  })

  it("gives each eye style its own iris", { timeout: 20_000 }, () => {
    const iris = (eyes: "sharp" | "round" | "calm") =>
      drawCharacter({ ...schoolboy, look: { ...schoolboy.look, eyes } }, { w: 300, h: 640 }).find(
        (stroke) => stroke.name === "Iris",
      )?.color
    expect(iris("sharp")).not.toBe(iris("round"))
    expect(iris("calm")).not.toBe(iris("sharp"))
    expect(iris("round")).not.toBe(iris("calm"))
  })
})
