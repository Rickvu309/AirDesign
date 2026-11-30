import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { mediaSize } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { addressed, samplePictures } from "./sample-pictures.js"

const fixture = (file: string) => readFileSync(new URL(`../../../../tests/browser/fixtures/${file}`, import.meta.url))

describe("the sample pictures", () => {
  it.each(Object.entries(samplePictures))(
    "names %s by the hash of the fixture the verify stack serves",
    (file, asset) => {
      const bytes = fixture(file)
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(asset)
      expect(mediaSize(new Uint8Array(bytes))).not.toBeNull()
    },
  )

  it("turns every sample asset inside props into the address the verify stack serves it from", () => {
    const asset = samplePictures["rotterdam-ship-at-night.jpg"]
    expect(addressed({ picture: asset, tiles: [{ picture: asset, label: asset.slice(1) }] })).toEqual({
      picture: "https://images.verify.test/rotterdam-ship-at-night.jpg",
      tiles: [{ picture: "https://images.verify.test/rotterdam-ship-at-night.jpg", label: asset.slice(1) }],
    })
  })
})
