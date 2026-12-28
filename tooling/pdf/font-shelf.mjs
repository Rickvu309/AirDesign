import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import { homedir } from "node:os"
import { dirname, join } from "node:path"
import { setTimeout } from "node:timers/promises"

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
  "Geist",
  "IBM Plex Sans",
  "Inter",
  "Newsreader",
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

const waitsBeforeAnotherTry = [2_000, 8_000, 20_000]

const shelved = async (fonts, family, sleep) => {
  for (const wait of [...waitsBeforeAnotherTry, undefined]) {
    try {
      const answer = await fonts.family(family)
      for (const face of answer.faces ?? []) await fonts.file(family, face.file)
      return answer
    } catch (error) {
      if (wait === undefined) return { ok: false, refusal: String(error) }
      console.error(`the font ${family} did not download (${String(error)}), trying again in ${wait / 1000} s`)
      await sleep(wait)
    }
  }
}

export const shelveFonts = async (fonts, families = shelvedFamilies, sleep = setTimeout) => {
  for (const family of families) {
    const answer = await shelved(fonts, family, sleep)
    if (!answer.ok) throw new Error(`could not shelve the font ${family}: ${answer.refusal}`)
  }
}
