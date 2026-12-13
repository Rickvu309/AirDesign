import { embeddedPngArt } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { paintLook } from "./node-fills.js"
import { swatches } from "./testing/swatches-art.js"

const url = "https://pictures/known.png"
const known = (asset: string) => (asset === "known" ? url : undefined)

describe("a recolored picture", () => {
  it("paints its colour through the picture's own see-through shape, placed as the picture would be", () => {
    const look = paintLook({ kind: "image", asset: "known", fit: "fit", recolor: swatches.white, opacity: 1 }, known)
    expect(look).toMatchObject({
      backgroundColor: swatches.white,
      maskImage: `url("${url}")`,
      maskRepeat: "no-repeat",
      maskPosition: "center",
      maskSize: "contain",
      WebkitMaskImage: `url("${url}")`,
      WebkitMaskSize: "contain",
    })
    expect(look).not.toHaveProperty("backgroundImage")
  })
})

describe("an embedded PNG", () => {
  it("paints from its own data and never asks for a stored asset", () => {
    const asked: string[] = []
    const look = paintLook({ kind: "image", asset: embeddedPngArt, fit: "fill", opacity: 1 }, (asset) => {
      asked.push(asset)
      return undefined
    })
    expect(look).toMatchObject({ backgroundImage: `url("${embeddedPngArt}")`, backgroundSize: "cover" })
    expect(asked).toEqual([])
  })

  it("asks for an unknown data URL like any other asset and paints nothing", () => {
    expect(paintLook({ kind: "image", asset: "data:text/html,x", fit: "fill", opacity: 1 }, known)).toBeNull()
  })
})
