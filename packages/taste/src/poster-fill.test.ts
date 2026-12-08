import { describe, expect, it } from "vitest"

import { ciCdPoster } from "./testing/ci-cd-poster-sample.js"
import { highAvailabilityPoster } from "./blocks/explain/high-availability/testing/poster-sample.js"
import { laidBlock } from "./testing/laid-block.js"

const largest = (texts: readonly (readonly { readonly size: number }[])[]) =>
  Math.max(...texts.flat().map(({ size }) => size))

describe("posters that fill their page", () => {
  it("grows the release poster's text when its stages leave room", () => {
    const laid = laidBlock("ci-cd-pipeline", ciCdPoster)
    expect(laid.problems).toEqual([])
    expect(largest(laid.texts)).toBeGreaterThan(24)
  })

  it("draws the region as a frame and the serving group as a column across the zones", () => {
    const laid = laidBlock("high-availability", highAvailabilityPoster)
    expect(laid.problems).toEqual([])
    const region = laid.names.find((name) => name.startsWith("AWS Region eu-west-1 (Ireland)"))
    expect(region).toBeDefined()
    expect(laid.names).toContain("Web group")
  })
})
