import * as hb from "harfbuzzjs/lazy"

type Step = { readonly type: string; readonly values: readonly number[] }
export type Glyph = {
  readonly edge: number
  readonly text: string
  readonly from: number
  readonly wide: number
  readonly steps: readonly Step[]
}
export type Line = { readonly glyphs: readonly Glyph[]; readonly wide: number; readonly low: number }
export type Letters = {
  readonly line: (text: string) => Line
  readonly lacks: (text: string) => string
}

type Style = { readonly family: string; readonly axes: Readonly<Record<string, number>>; readonly edge?: number }
const usual: Style = { family: "Geist", axes: { wght: 800 } }
const styles: Readonly<Record<string, Style>> = {
  anton: { family: "Anton", axes: {} },
  archivo: { family: "Archivo", axes: { wdth: 125, wght: 800 } },
  bodoni: { family: "Bodoni Moda", axes: { opsz: 11, wght: 700 }, edge: 0.006 },
  newsreader: { family: "Newsreader", axes: { opsz: 72, wght: 600 }, edge: 0.009 },
  geist: usual,
}
export const styleOf = (face: string | undefined): Style => styles[face ?? ""] ?? usual

const heldLines = 200
const graphemes = new Intl.Segmenter()
const segmentsOf = (text: string) => Array.from(graphemes.segment(text.normalize("NFC")), ({ segment }) => segment)

function lettersFrom(read: (text: string) => Line, has: (letter: string) => boolean): Letters {
  const lines = new Map<string, Line>()
  return {
    line(asked) {
      const text = asked.normalize("NFC")
      const line = lines.get(text) ?? read(text)
      lines.delete(text)
      lines.set(text, line)
      if (lines.size > heldLines) lines.delete(lines.keys().next().value!)
      return line
    },
    lacks: (text) => [...new Set(segmentsOf(text).filter((each) => each.trim() !== "" && !has(each)))].join(" "),
  }
}

function shaped(font: hb.Font, text: string) {
  const buffer = new hb.Buffer()
  buffer.addText(text)
  buffer.guessSegmentProperties()
  hb.shape(font, buffer)
  const places = buffer.getGlyphPositions()
  return buffer.getGlyphInfos().map(({ codepoint, cluster }, at) => ({ codepoint, cluster, ...places[at]! }))
}

export async function lettersIn(file: ArrayBuffer, { axes, edge = 0.018 }: Style): Promise<Letters> {
  await hb.initialize()
  const font = new hb.Font(new hb.Face(new hb.Blob(file), 0))
  font.setVariations(Object.entries(axes).map(([tag, value]) => new hb.Variation(tag, value)))
  const capital = Math.abs(font.glyphExtents(shaped(font, "H")[0]!.codepoint)?.height ?? 0)
  if (capital === 0) throw new Error("this typeface has no capitals")
  function read(text: string): Line {
    const glyphs: { edge: number; text: string; from: number; wide: number; steps: Step[] }[] = []
    const found = shaped(font, text)
    const starts = [...new Set(found.map(({ cluster }) => cluster))].sort((one, other) => one - other)
    let x = 0
    let cluster = -1
    for (const glyph of found) {
      if (glyph.cluster !== cluster) {
        cluster = glyph.cluster
        const next = starts.find((start) => start > cluster) ?? text.length
        glyphs.push({ edge, text: text.slice(cluster, next), from: x / capital, wide: 0, steps: [] })
      }
      const into = glyphs.at(-1)!
      const across = x / capital - into.from
      for (const { type, values } of font.glyphToJson(glyph.codepoint))
        into.steps.push({
          type,
          values: values.map((value, at) =>
            at % 2 === 0 ? (value + (glyph.xOffset ?? 0)) / capital + across : (value + (glyph.yOffset ?? 0)) / capital,
          ),
        })
      x += glyph.xAdvance ?? 0
      into.wide = x / capital - into.from
    }
    const heights = glyphs.flatMap(({ steps }) => steps.flatMap(({ values }) => values.filter((_, at) => at % 2 === 1)))
    return { glyphs, wide: x / capital, low: Math.min(0, ...heights) }
  }

  return lettersFrom(read, (letter) => shaped(font, letter).every(({ codepoint }) => codepoint !== 0))
}

export function joined(own: Letters, other: Letters): Letters {
  const has = (letters: Letters, letter: string) => letters.lacks(letter) === ""
  function read(text: string): Line {
    const runs: { letters: Letters; text: string }[] = []
    for (const letter of segmentsOf(text)) {
      const letters = has(own, letter) || !has(other, letter) ? own : other
      const last = runs.at(-1)
      if (last?.letters === letters) last.text += letter
      else runs.push({ letters, text: letter })
    }
    const glyphs: Glyph[] = []
    let [wide, low] = [0, 0]
    for (const run of runs) {
      const line = run.letters.line(run.text)
      for (const glyph of line.glyphs) glyphs.push({ ...glyph, from: wide + glyph.from })
      wide += line.wide
      low = Math.min(low, line.low)
    }
    return { glyphs, wide, low }
  }
  return lettersFrom(read, (letter) => has(own, letter) || has(other, letter))
}
