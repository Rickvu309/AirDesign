import { expect, it } from "vitest"

import { exportBaseName, pngName, pngSize } from "./export-file.js"

const smile = "😀"

it("names the file after the deck, without characters a file name cannot hold", () => {
  for (const [name, base] of [
    ["Q3 Board", "Q3 Board"],
    ["Q3 / Board: final. ", "Q3 Board final"],
    ["", "Blank deck"],
    ["...", "Blank deck"],
    ["../../etc/passwd", ".. .. etc passwd"],
    ["Q3\u202Efdp.exe", "Q3 fdp.exe"],
    ["Q3\uD800", "Q3"],
    [smile.repeat(200), smile.repeat(120)],
  ] as const) {
    expect(exportBaseName(name, "deck")).toBe(base)
  }
})

it("names a file whose name holds only unsafe characters after its product", () => {
  expect(exportBaseName("???", "deck")).toBe("Blank deck")
  expect(exportBaseName("???", "page")).toBe("Blank page")
  expect(pngName("???", "page", 2, 12)).toBe("Blank page 02.png")
})

it("saves a 1920 by 1080 slide at twice its size", () => {
  expect(pngSize({ w: 1920, h: 1080, product: "deck" }, undefined)).toEqual({ w: 3840, h: 2160 })
})

it("saves a screen page at its own size, and a print page at twice its size", () => {
  expect(pngSize({ w: 1080, h: 1080, product: "page" }, undefined)).toEqual({ w: 1080, h: 1080 })
  expect(pngSize({ w: 1200, h: 628, product: "page" }, undefined)).toEqual({ w: 1200, h: 628 })
  expect(pngSize({ w: 1414, h: 2000, product: "page" }, { w: 210, h: 297 })).toEqual({ w: 2828, h: 4000 })
  expect(pngSize({ w: 1080, h: 1080, product: "deck" }, undefined)).toEqual({ w: 2160, h: 2160 })
})

it("keeps a huge slide inside the largest canvas every browser draws", () => {
  const { w, h } = pngSize({ w: 8000, h: 4500, product: "deck" }, undefined)
  expect(w).toBeLessThan(8000)
  expect(w * h).toBeLessThanOrEqual(16_777_216)
})

it("keeps each side of a long, thin slide inside the widest canvas", () => {
  expect(pngSize({ w: 20_000, h: 500, product: "deck" }, undefined).w).toBeLessThanOrEqual(16_384)
})

it("names each file by deck and slide number, padded so a folder sorts in deck order", () => {
  expect(pngName("Plan", "deck", 3, 9)).toBe("Plan 3.png")
  expect(pngName("Plan", "deck", 3, 12)).toBe("Plan 03.png")
  expect(pngName("Q3: plan/draft", "deck", 10, 12)).toBe("Q3 plan draft 10.png")
})
