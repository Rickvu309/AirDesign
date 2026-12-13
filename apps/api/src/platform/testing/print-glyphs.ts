import { Blob, Buffer as HbBuffer, Face, Font, Variation, shape } from "harfbuzzjs"
import type { FontSource } from "../font-source.js"

type Fonts = Pick<FontSource, "family" | "file">

export type PrintGlyphs = {
  readonly scale: number
  readonly chars: string
  readonly faces: Readonly<
    Record<
      string,
      {
        readonly a: number
        readonly d: number
        readonly g: readonly string[]
        readonly p: string
        readonly k: readonly number[]
      }
    >
  >
}

const printFaces = [
  { key: "Geist", family: "Geist", weight: 400 },
  { key: "Geist|bold", family: "Geist", weight: 700 },
  { key: "Source Serif 4", family: "Source Serif 4", weight: 400 },
  { key: "Source Code Pro", family: "Source Code Pro", weight: 400 },
] as const

const scale = 1000
const kerningAtLeast = 20

const chars = [
  ...Array.from({ length: 0x7f - 0x20 }, (_, at) => String.fromCharCode(0x20 + at)),
  ..."°±µ×÷©®™€−–½¼¾²³",
].join("")

const paired = [...chars].filter((char) => /[A-Za-z0-9.,'"/-]/u.test(char))

const whole = (value: number, upem: number) => Math.round((value * scale) / upem)

function pathOf(font: Font, glyph: number, upem: number) {
  let px = 0,
    py = 0,
    out = ""
  for (const { type, values } of font.glyphToJson(glyph)) {
    out += type
    const deltas: number[] = []
    for (let at = 0; at < values.length; at += 2) {
      const x = whole(values[at]!, upem),
        y = whole(values[at + 1]!, upem)
      deltas.push(x - px, y - py)
      if (at + 2 >= values.length) {
        px = x
        py = y
      }
    }
    out += deltas.join(",").replaceAll(",-", "-")
  }
  return out
}

const buffer = new HbBuffer()

function advanceOf(font: Font, text: string) {
  buffer.reset()
  buffer.addText(text)
  buffer.guessSegmentProperties()
  shape(font, buffer)
  return buffer.getGlyphPositions().reduce((total, { xAdvance }) => total + xAdvance, 0)
}

export async function printGlyphs(fonts: Fonts): Promise<PrintGlyphs> {
  const faces: Record<string, PrintGlyphs["faces"][string]> = {}
  for (const { key, family, weight } of printFaces) {
    const answer = await fonts.family(family)
    if (!answer.ok) throw new Error(`print glyphs: ${family} did not load (${answer.refusal})`)
    const file = answer.faces.find((each) => each.style === "normal")?.file
    if (file === undefined) throw new Error(`print glyphs: ${family} has no upright face`)
    const bytes = await fonts.file(family, file)
    if (bytes === undefined) throw new Error(`print glyphs: ${family} ${file} is not on the shelf`)
    const blob = new Blob(new Uint8Array(bytes))
    const face = new Face(blob, 0)
    const font = new Font(face)
    font.setVariations([new Variation("wght", weight)])
    const { upem } = face
    const extents = font.hExtents()
    const glyphs = [...chars].map((char) => {
      const glyph = font.nominalGlyph(char.codePointAt(0)!)
      if (glyph === undefined) throw new Error(`print glyphs: ${family} has no ${char}`)
      return String(whole(font.glyphHAdvance(glyph), upem)) + pathOf(font, glyph, upem)
    })
    const alone = new Map(paired.map((char) => [char, advanceOf(font, char)]))
    const pairs: string[] = []
    const kerning: number[] = []
    for (const left of paired)
      for (const right of paired) {
        const k = whole(advanceOf(font, left + right) - alone.get(left)! - alone.get(right)!, upem)
        if (Math.abs(k) >= kerningAtLeast) {
          pairs.push(left + right)
          kerning.push(k)
        }
      }
    faces[key] = {
      a: whole(extents.ascender, upem),
      d: whole(-extents.descender, upem),
      g: glyphs,
      p: pairs.join(""),
      k: kerning,
    }
    font.dispose()
    face.dispose()
    blob.dispose()
  }
  return { scale, chars, faces }
}
