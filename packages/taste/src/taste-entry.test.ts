import { readdirSync } from "node:fs"
import { describe, expect, it } from "vitest"

import * as taste from "./index.js"

describe("the taste entry", () => {
  it("pairs every style's theme file with its text file", () => {
    const files = readdirSync(new URL("../files/procedures/choose-style/styles", import.meta.url))
    const named = (extension: string) =>
      files
        .filter((file) => file.endsWith(extension))
        .map((file) => file.slice(0, -extension.length))
        .sort()
    expect(named(".json")).toEqual(named(".md"))
    expect(named(".json").length).toBeGreaterThan(0)
  })

  it("reads the kit’s cover, logo and architecture templates with their sizes", () => {
    expect(taste.pieces()).toEqual([
      { name: "cloud-zone", size: { w: 296, h: 248 } },
      { name: "co-brand-header", size: { w: 640, h: 96 } },
      { name: "cover", size: { w: 1440, h: 368 } },
      { name: "logo-cover", size: { w: 1440, h: 600 } },
      { name: "logo-strip", size: { w: 1680, h: 80 } },
      { name: "partner-wall", size: { w: 1680, h: 576 } },
      { name: "service-card", size: { w: 248, h: 152 } },
    ])
  })
})
