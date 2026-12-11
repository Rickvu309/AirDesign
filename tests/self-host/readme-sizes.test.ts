import { readFileSync } from "node:fs"

import { expect, it } from "vitest"

import { memoryMegabytes, sizesVerdict } from "./readme-sizes.mjs"

const readme = readFileSync(new URL("../../README.md", import.meta.url), "utf8")
const measuredOnTheSecondWalk = memoryMegabytes(
  ["airdesign-app-1 349.5MiB / 15.61GiB", "airdesign-postgres-1 51.43MiB / 15.61GiB"].join("\n"),
)

it("adds the app's and the database's memory from docker stats, in megabytes", () => {
  expect(measuredOnTheSecondWalk).toBeCloseTo(420.4, 1)
})

it("holds the README's image and memory figures to what the walk measured", () => {
  expect(sizesVerdict(readme, { image: 575, memory: measuredOnTheSecondWalk })).toMatchObject({ ok: true })
})

it("fails a README figure off by more than a fifth", () => {
  const verdict = sizesVerdict(readme, { image: 575, memory: 600 })
  expect(verdict.ok).toBe(false)
  expect(verdict.line).toContain("correct it in the README")
})
