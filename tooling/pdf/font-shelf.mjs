import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import { homedir } from "node:os"
import { dirname, join } from "node:path"

export const shelvedFamilies = [
  "Barlow Condensed",
  "Inter",
  "IBM Plex Sans",
  "Instrument Serif",
  "Lato",
  "Lora",
  "Montserrat",
  "Noto Sans Arabic",
  "Noto Sans JP",
  "Noto Sans KR",
  "Noto Sans SC",
  "Playfair Display",
  "Geist",
  "Source Sans 3",
  "Source Serif 4",
]

export const paintedFamilies = [
  "Barlow Condensed",
  "IBM Plex Sans",
  "Inter",
  "Source Sans 3",
  "Source Serif 4",
  "Source Code Pro",
  "Noto Sans Symbols 2",
]

export const shelfFolder = join(homedir(), ".cache/airdesign/fonts")

export const fontShelf = (folder) => ({
  read: async (key) => {
    try {
      return await readFile(join(folder, key))
    } catch (error) {
      if (error.code === "ENOENT") return undefined
      throw error
    }
  },
  write: async (key, bytes) => {
    const file = join(folder, key)
    await mkdir(dirname(file), { recursive: true })
    const partial = `${file}.${String(process.pid)}.partial`
    await writeFile(partial, bytes)
    await rename(partial, file)
  },
})

export const offShelf = async (input) => {
  console.error(
    `a browser test asked for ${String(input)}, a font the shelf does not hold. Add its family to shelvedFamilies in tooling/pdf/font-shelf.mjs.`,
  )
  return new Response(null, { status: 404 })
}

export const shelveFonts = async (fonts, families = shelvedFamilies) => {
  for (const family of families) {
    const answer = await fonts.family(family).catch((error) => ({ ok: false, refusal: String(error) }))
    if (!answer.ok) throw new Error(`could not shelve the font ${family}: ${answer.refusal}`)
  }
}
