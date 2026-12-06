import { describe, expect, it } from "vitest"
import { box, input, openPdf, show } from "./testing/read-pdf.js"
import { textNode } from "./testing/text-fonts.js"
import { TextNotShaped } from "./text.js"
import { writePdf } from "./write-pdf.js"

const latin = new TextDecoder("latin1")
const white = [255, 255, 255]

async function textOf(bytes: Uint8Array) {
  const page = await (await openPdf(bytes)).getPage(1)
  const content = await page.getTextContent()
  return content.items.map((item) => ("str" in item ? item.str : "")).join("")
}

const count = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].length

describe("text", () => {
  it("reads back exactly as written, ligatures included", async () => {
    const bytes = await writePdf(input([{ nodes: [textNode("a", "Revenue grew 24% — office finance", { size: 16 })] }]))
    expect(await textOf(bytes)).toBe("Revenue grew 24% — office finance")
  })

  it("embeds one CID TrueType subset with a Unicode map per font file and weight, and no Type 3 font", async () => {
    const bytes = await writePdf(
      input([
        { nodes: [textNode("a", "Bold", { weight: 700 }), textNode("b", "Plain", { box: box(0, 100, 400, 100) })] },
        { nodes: [textNode("c", "Bold again", { weight: 700 }), textNode("d", "Narrow", { font: "narrow" })] },
      ]),
    )
    const file = latin.decode(bytes)
    expect(count(file, /\/Subtype \/Type0 /g)).toBe(3)
    expect(count(file, /\/Subtype \/CIDFontType2 /g)).toBe(3)
    expect(count(file, /\/FontFile2 /g)).toBe(3)
    expect(count(file, /\/ToUnicode /g)).toBe(3)
    expect(file).not.toMatch(/\/Type3/)
    expect(bytes.length).toBeLessThan(40_000)
  })

  it("puts each glyph on the line's baseline at its shaped place", async () => {
    const text = textNode("a", "I", { size: 80, box: box(100, 20, 200, 100) })
    const glyph = text.text!.lines[0]!.runs[0]!.glyphs![0]!
    const { at } = await show([text])
    const middle = 100 + glyph.advance / 2
    expect(at(middle, 20 + 80 - 10)).not.toEqual(white)
    expect(at(middle, 20 + 80 + 3)).toEqual(white)
    expect(at(100 + glyph.advance + 4, 20 + 80 - 10)).toEqual(white)
  })

  it("underlines and strikes a run across its spaces, from the font's own metrics", async () => {
    const line = (id: string, y: number, run: object) =>
      textNode(id, "I      I", { size: 40, box: box(0, y, 300, 60), run })
    const { at } = await show([
      line("plain", 0, {}),
      line("under", 60, { underline: true }),
      line("struck", 120, { strike: true }),
    ])
    const inkIn = (top: number, from: number, to: number) =>
      [...Array(to - from).keys()].some((step) => at(60, top + from + step)[0] < 128)
    expect([inkIn(0, 0, 50), inkIn(60, 40, 50), inkIn(60, 0, 40), inkIn(120, 15, 35)]).toEqual([
      false,
      true,
      false,
      true,
    ])
  })

  it("cuts text off at the layer's edge only when the text clips", async () => {
    const long = (id: string, y: number, clip: boolean) =>
      textNode(id, "IIIIIIIIII", { size: 40, box: box(0, y, 60, 50), ...(clip ? { overflow: "clip" as const } : {}) })
    const { at } = await show([long("open", 0, false), long("clipped", 100, true)])
    const ink = (y: number) => [...Array(40).keys()].some((step) => at(70 + step * 2, y)[0] < 128)
    expect(ink(30)).toBe(true)
    expect(ink(130)).toBe(false)
  })

  it("links a run to its address over the run's own box", async () => {
    const linked = textNode("a", "Visit us", {
      size: 20,
      box: box(40, 40, 300, 40),
      run: { link: "https://example.com" },
    })
    const doc = await openPdf(await writePdf(input([{ nodes: [linked] }])))
    const [link] = (await (await doc.getPage(1)).getAnnotations()) as { url?: string; rect: number[] }[]
    expect(link?.url).toBe("https://example.com/")
    const ink = linked.text!.lines[0]!.ink
    const points = (x: number, y: number) => [Math.round(x * 0.75), Math.round(150 - y * 0.75)]
    expect(link?.rect.map((value) => Math.round(value))).toEqual([...points(40, 40 + 24), ...points(40 + ink, 40)])
  })

  it("refuses to write text whose font has not been shaped yet, rather than paint the wrong glyphs", async () => {
    const waiting = textNode("a", "Loading", { line: { pending: true } })
    await expect(writePdf(input([{ nodes: [waiting] }]))).rejects.toBeInstanceOf(TextNotShaped)
    const unshaped = textNode("b", "Loading")
    const bare = {
      ...unshaped,
      text: {
        lines: unshaped.text!.lines.map((line) => ({
          ...line,
          runs: line.runs.map(({ glyphs: _glyphs, ...run }) => run),
        })),
      },
    }
    await expect(writePdf(input([{ nodes: [bare] }]))).rejects.toThrow(/waiting for its font/)
  })
})
