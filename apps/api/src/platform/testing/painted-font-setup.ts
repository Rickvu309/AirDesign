import {
  fontShelf,
  paintedFamilies,
  shelfFolder,
  shelvedFamilies,
  shelveFonts,
} from "../../../../../tooling/pdf/font-shelf.mjs"
import { FontSource } from "../font-source.js"

export async function setup(): Promise<void> {
  await shelveFonts(new FontSource(fontShelf(shelfFolder)), paintedFamilies)
}

export async function shelveEveryTestFont(): Promise<void> {
  await shelveFonts(new FontSource(fontShelf(shelfFolder)), [...new Set([...shelvedFamilies, ...paintedFamilies])])
}
