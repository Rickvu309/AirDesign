import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { mediaSize } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { definitions } from "../catalog/block-list.js"
import { addressed, samplePictures } from "./sample-pictures.js"
import { sampleOf, variantsOf } from "./samples.js"

type Record = { readonly file: string; readonly author: string; readonly licence: string }
const records: readonly Record[] = JSON.parse(
  readFileSync(new URL("../../../../tests/browser/fixtures/sample-pictures.json", import.meta.url), "utf8"),
)
const ownWork = /^(?:Own work|AirDesign sample fixture)/
const surnameOf = ({ author }: Record) =>
  author
    .split(/ \/ | \(|, /)[0]!
    .replace(/ et al\.$/, "")
    .trim()
    .split(" ")
    .at(-1)!
const squeezed = (words: string) => words.replaceAll(" ", "").toLowerCase()
const stringsIn = (value: unknown): readonly string[] =>
  typeof value === "string"
    ? [value]
    : typeof value === "object" && value !== null
      ? Object.values(value).flatMap(stringsIn)
      : []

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

  it("credits each third-party photo in the words of a captioned sample", () => {
    const missing = definitions.flatMap((block) => {
      const worded = Object.keys(block.props).filter((name) => /caption|credit/i.test(name))
      if (worded.length === 0) return []
      return [undefined, ...variantsOf(block.name)].flatMap((variant) => {
        const sample = sampleOf(block.name, variant)
        const props = Object.fromEntries(
          Object.entries(block.props).map(([name, property]) => [name, sample[name] ?? property.default]),
        )
        const shown = new Set(stringsIn(props))
        const words = stringsIn(Object.fromEntries(worded.map((name) => [name, props[name]]))).join("\n")
        return records
          .filter(
            ({ file, licence }) =>
              !ownWork.test(licence) && shown.has(samplePictures[file as keyof typeof samplePictures]),
          )
          .filter((record) => !squeezed(words).includes(squeezed(surnameOf(record))))
          .map(
            (record) =>
              `${block.name}${variant === undefined ? "" : `--${variant}`}: ${record.file} needs "${surnameOf(record)}"`,
          )
      })
    })
    expect(missing).toEqual([])
  })
})
