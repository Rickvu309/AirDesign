import { expect, it } from "vitest"
import type { FontLayoutEngine } from "./layout-contract.js"
import { layoutRequests, servedLayout, type LayoutRequest } from "./served-layout.js"

const key = ({ family, weight, italic }: LayoutRequest) => `${family}|${String(weight)}|${String(italic)}`

it("names every face the layout asks for before any face has loaded", () => {
  const runs = [
    { font: "Inter", bold: false, italic: false },
    { font: "Inter", bold: true, italic: false },
    { font: "Geist", bold: false, italic: true },
    { font: "Playfair Display", bold: true, italic: true },
  ]
  const asked = new Set<string>()
  const laid = servedLayout(
    {} as FontLayoutEngine,
    {
      text: "abcd",
      runs: runs.map((run, at) => ({ ...run, range: { start: at, end: at + 1 }, size: 24, tracking: 0 })),
      width: 400,
      emergency: false,
      twoLines: false,
    },
    "en",
    (request) => {
      asked.add(key(request))
      return undefined
    },
  )
  expect(laid).toBeUndefined()
  expect(new Set(layoutRequests(runs).map(key))).toEqual(asked)
})
