import { storedPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { imageNames, imageProblem, withAsset, type NamedImages } from "./named-image.js"

const logo = "https://images.example.com/logo.png"
const asset = storedPicture("b".repeat(64))
const slide = "s:1"

const pictures = [
  { op: "insert", kind: "picture", parent: slide, fill: { image: logo } },
  { op: "insert", kind: "picture", parent: slide, fill: { image: asset } },
  { op: "insert", kind: "shape", parent: slide, fill: "accent1" },
  { op: "update", target: "s:2", fill: { image: logo } },
] as unknown as readonly doom.Intent[]

describe("images an agent names by address", () => {
  it("names each https address and stored hash and leaves colours alone", () => {
    expect(pictures.map((change) => imageNames(change)[0])).toEqual([logo, asset, undefined, logo])
  })

  it("swaps a fetched address for its stored asset in the change that names it", () => {
    const found: NamedImages = new Map([[logo, { ok: true, asset }]])
    expect(
      pictures.map((change) => withAsset(change, found)).map((change) => ("fill" in change ? change.fill : undefined)),
    ).toEqual([{ image: asset }, { image: asset }, "accent1", { image: asset }])
  })

  it("says which address could not be used, and why", () => {
    const found: NamedImages = new Map([[logo, { ok: false, refusal: "private" }]])
    const problem = imageProblem(pictures[0]!, found)
    expect(problem?.ok).toBe(false)
    expect(problem?.fields.note).toContain(`"${logo}" was not used because it leads to a private`)
    expect(imageProblem(pictures[2]!, found)).toBeUndefined()
    expect(imageProblem(pictures[1]!, new Map([[asset, { ok: true, asset }]]))).toBeUndefined()
  })
})

const fillOf = (change: doom.Intent) => ("fill" in change ? change.fill : undefined)

describe("images in a stack of fills", () => {
  const scrim = { gradient: ["text", "text"], opacity: 0.5 }
  const stacked = {
    op: "update",
    target: "s:2",
    fill: ["accent1", { image: logo, opacity: 0.8 }, scrim, { image: asset }],
  } as unknown as doom.Intent

  it("fetches every image, keeps each paint's order and opacity, and names a bad one", () => {
    expect(imageNames(stacked)).toEqual([logo, asset])
    const stored = storedPicture("c".repeat(64))
    const found: NamedImages = new Map([
      [logo, { ok: true, asset: stored }],
      [asset, { ok: true, asset }],
    ])
    expect(fillOf(withAsset(stacked, found))).toEqual([
      "accent1",
      { image: stored, opacity: 0.8 },
      scrim,
      { image: asset },
    ])
    const single = { op: "update", target: "s:2", fill: { image: logo, opacity: 0.4 } } as unknown as doom.Intent
    expect(fillOf(withAsset(single, found))).toEqual({
      image: stored,
      opacity: 0.4,
    })
    expect(imageProblem(stacked, new Map([[logo, { ok: false, refusal: "private" }]]))?.ok).toBe(false)
    const colours = { op: "update", target: "s:2", fill: ["accent1", "accent2"] } as unknown as doom.Intent
    expect(imageNames(colours)).toEqual([])
    expect(fillOf(withAsset(colours, found))).toEqual(["accent1", "accent2"])
  })
})

describe("logos an agent names by brand", () => {
  const brand = "brand:stripe.com"
  const change = { op: "insert", kind: "picture", parent: slide, fill: { image: brand } } as unknown as doom.Intent

  it("names a brand beside https addresses and stored hashes", () => {
    expect(imageNames(change)).toEqual([brand])
    expect(imageNames({ ...change, fill: { image: "brand:" } } as unknown as doom.Intent)).toEqual([])
  })

  it("says when no logo was found and when the only icons are too small", () => {
    expect(imageProblem(change, new Map([[brand, { ok: false, refusal: "none" }]]))?.fields.note).toContain(
      "no logo was found for that brand",
    )
    expect(imageProblem(change, new Map([[brand, { ok: false, refusal: "small" }]]))?.fields.note).toContain(
      "under 64 px",
    )
  })
})
