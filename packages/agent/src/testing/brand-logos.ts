import { brandImage, brandQuery, readStoredPicture, storedPicture, type StoredPicture } from "@airdesign/catalog"

import type { NamedImage, NamedImages } from "../named-image.js"
import { colors } from "./brand-colors-art.js"

const sizes = {
  "stripe.com": [512, 213, true],
  "microsoft.com": [338, 72, true],
  "slack.com": [497, 126, true],
  "netflix.com": [512, 138, true],
  "ibm.com": [512, 205, true],
  "salesforce.com": [271, 190, true],
  "github.com": [256, 250, true],
  "airbnb.com": [256, 275, true],
  "amazon.com": [399, 133, true],
  "nike.com": [998, 356, true],
  "intel.com": [512, 216, true],
  "dropbox.com": [256, 218, true],
  "spotify.com": [256, 256, true],
  "figma.com": [256, 384, true],
  "acme.example": [800, 400, false],
  "caterpillar.com": [512, 300, true],
} as const satisfies Record<string, readonly [number, number, boolean]>

export const brands = Object.keys(sizes) as readonly (keyof typeof sizes)[]

export const brandAsset = (brand: keyof typeof sizes) =>
  (brands.indexOf(brand) + 16).toString(16).padStart(2, "0").repeat(32)

function found(name: string): NamedImage {
  const query = brandImage(name)
  const brand = brands.find((each) => query !== undefined && brandQuery(each)?.word === query.word)
  if (brand === undefined) {
    const held = readStoredPicture(name)
    return held === undefined ? { ok: false, refusal: "none" } : stored(held)
  }
  const [width, height, alpha] = sizes[brand]
  const color = colors[brand]
  const word = brand.split(".")[0]!
  return {
    ok: true,
    asset: storedPicture(brandAsset(brand)),
    width,
    height,
    alpha,
    brand: { name: word[0]!.toUpperCase() + word.slice(1), ...(color === undefined ? {} : { color }) },
  }
}

function stored(asset: StoredPicture): NamedImage {
  const brand = brands.find((each) => brandAsset(each) === asset)
  if (brand === undefined) return { ok: true, asset }
  const [width, height, alpha] = sizes[brand]
  return { ok: true, asset, width, height, alpha }
}

export function brandRatio(asset: string): number | undefined {
  const brand = brands.find((each) => brandAsset(each) === asset)
  if (brand === undefined) return undefined
  const [width, height] = sizes[brand]
  return width / height
}

export const brandImages = async (_deck: unknown, names: readonly string[]): Promise<NamedImages> =>
  new Map(names.map((name) => [name, found(name)]))
