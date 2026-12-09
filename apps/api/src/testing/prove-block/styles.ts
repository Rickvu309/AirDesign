import { fontShelf, paintedFamilies, shelfFolder, shelveFonts } from "../../../../../tooling/pdf/font-shelf.mjs"
import { FontSource } from "../../platform/font-source.js"
import { paintedSweep } from "../../platform/testing/painted-sweep.js"
import { type Box, verdict } from "./shared.js"

let shelved: Promise<void> | undefined

export async function stylesBox(name: string): Promise<Box> {
  shelved ??= shelveFonts(new FontSource(fontShelf(shelfFolder)), paintedFamilies)
  await shelved
  const found = await paintedSweep(name, async () => {})
  return verdict(
    "Styles",
    "the painted checks",
    found.map((what) => ({ what })),
    "every judged style and its variants, both slide sizes, at minimum, default and 1.5x, painted with offline fonts: quiet",
  )
}
