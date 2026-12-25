import { readFileSync } from "node:fs"
import { expect, it } from "vitest"
import { markBar, markStem } from "./airdesign-mark-art"

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8")
const strokesOf = (svg: string) => [...svg.matchAll(/stroke-width="([\d.]+)"/g)].map((match) => match[1])

it("draws the site mark and favicon at the logo's weight, the same strokes as the studio icon", () => {
  expect([markStem, markBar]).toEqual(strokesOf(read("../../../web/public/favicon-art.svg")))
  expect([markStem, markBar]).toEqual(strokesOf(read("../../public/favicon-art.svg")))
})
