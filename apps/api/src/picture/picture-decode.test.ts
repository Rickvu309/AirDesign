import { acceptedMedia, limits } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { decodePicture } from "./picture-decode.js"

const tinyTextSvg = new TextEncoder().encode(
  `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><text x="0" y="8" font-size="8">A</text></svg>`,
)

describe("decoding a picture for the server painter", () => {
  it("never decodes more pixels than a stored picture may hold, however large the box it fills", async () => {
    const accepted = acceptedMedia(tinyTextSvg)
    if (typeof accepted === "string") throw new Error(`refused: ${accepted}`)
    const decoded = await decodePicture(accepted.bytes, { w: 12_000, h: 6_000 })
    if (decoded === undefined) throw new Error("no picture")
    expect(decoded.width * decoded.height).toBeLessThanOrEqual(limits.pixels)
    expect(decoded.rgba.length).toBe(decoded.width * decoded.height * 4)
    expect(Math.abs(decoded.width / decoded.height - 2)).toBeLessThan(0.01)
  })

  it("decodes a box within the limit at the size asked", async () => {
    const decoded = await decodePicture(tinyTextSvg, { w: 1_919.5, h: 1_080 })
    expect([decoded?.width, decoded?.height]).toEqual([1_920, 1_080])
  })
})
