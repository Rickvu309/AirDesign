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
