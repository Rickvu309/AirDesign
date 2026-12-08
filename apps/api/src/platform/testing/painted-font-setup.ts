import { fontShelf, paintedFamilies, shelfFolder, shelveFonts } from "../../../../../tooling/pdf/font-shelf.mjs"
import { FontSource } from "../font-source.js"

export async function setup(): Promise<void> {
  await shelveFonts(new FontSource(fontShelf(shelfFolder)), paintedFamilies)
}
