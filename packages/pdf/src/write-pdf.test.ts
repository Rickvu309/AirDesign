import { describe, expect, it } from "vitest"
import { redHex } from "./testing/colors-art.js"
import { box, input, node, openPdf, solid } from "./testing/read-pdf.js"
import { writePdf } from "./write-pdf.js"

const latin = new TextDecoder("latin1")

describe("writePdf", () => {
  it("writes an xref whose every offset starts its object, and a startxref that finds the table", async () => {
    const text = latin.decode(await writePdf(input([{ nodes: [node("a", { fills: [solid(redHex, 0.5)] })] }, {}])))
    const table = text.lastIndexOf("\nxref\n") + 1
    expect(Number(/startxref\n(\d+)/.exec(text)?.[1])).toBe(table)
    const rows = [...text.slice(table).matchAll(/^(\d{10}) 00000 n $/gm)].map((row) => Number(row[1]))
    expect(rows.length).toBeGreaterThan(5)
    rows.forEach((offset, at) => expect(text.slice(offset).startsWith(`${String(at + 1)} 0 obj\n`)).toBe(true))
  })

  it("opens in pdf.js with one page per slide at the deck size, the title, and an outline entry per slide", async () => {
    const doc = await openPdf(
      await writePdf(input([{ name: "Prix · été" }, { name: "Plan" }, {}], { title: "Qu'est-ce 2026" })),
    )
    expect(doc.numPages).toBe(3)
    for (const number of [1, 2, 3]) expect((await doc.getPage(number)).view).toEqual([0, 0, 300, 150])
    expect(((await doc.getMetadata()).info as { Title: string }).Title).toBe("Qu'est-ce 2026")
    const outline = await doc.getOutline()
    expect(outline.map(({ title }) => title)).toEqual(["Prix · été", "Plan", "Slide 3"])
    const pages = await Promise.all(outline.map(async ({ dest }) => doc.getPageIndex((dest as [never])[0])))
    expect(pages).toEqual([0, 1, 2])
  })

  it("fills a sheet of paper exactly, and its links follow the drawing", async () => {
    const size = { w: 1414, h: 2000 }
    const whole = node("site", { box: box(0, 0, size.w, size.h), fills: [solid(redHex)] })
    const corner = node("corner", { box: box(707, 1000, 707, 1000) })
    const extra = { size, paper: { w: 210, h: 297 }, link: (id: string) => `https://example.com/${id}` }
    const bytes = await writePdf(input([{ nodes: [whole, corner] }], extra))
    const page = await (await openPdf(bytes)).getPage(1)
    expect(page.view).toEqual([0, 0, 595.276, 841.89])
    const links = (await page.getAnnotations()) as { rect: number[] }[]
    expect(links.map(({ rect }) => rect)).toEqual([
      [0, 0, 595.276, 841.89],
      [297.638, 0, 595.276, 420.945],
    ])
    const { OPS } = await import("pdfjs-dist/legacy/build/pdf.mjs")
    const { fnArray, argsArray } = await page.getOperatorList()
    const [across, , , down] = argsArray[fnArray.indexOf(OPS.transform)] as number[]
    expect(across! * size.w).toBeCloseTo(595.276, 2)
    expect(-down! * size.h).toBeCloseTo(841.89, 2)
  })

  it("links a whole layer to its web address or to another slide's page", async () => {
    const targets: Record<string, string> = {
      site: "https://example.com/a b",
      mail: "mailto:hi@example.com",
      jump: "s1",
    }
    const bytes = await writePdf(
      input(
        [
          {
            nodes: [
              node("site", { box: box(10, 20, 100, 40) }),
              node("mail", { box: box(200, 20, 50, 50) }),
              node("frame", { box: box(0, 100, 200, 100), children: [node("jump", { box: box(20, 10, 40, 20) })] }),
              node("plain"),
            ],
          },
          {},
        ],
        { link: (id) => targets[id] ?? (id === "plain" ? "javascript:alert(1)" : undefined) },
      ),
    )
    const doc = await openPdf(bytes)
    const links = (await (await doc.getPage(1)).getAnnotations()) as { url?: string; dest?: [never]; rect: number[] }[]
    expect(links.map(({ url }) => url)).toEqual(["https://example.com/a%20b", "mailto:hi@example.com", undefined])
    expect(links[0]!.rect).toEqual([7.5, 105, 82.5, 135])
    expect(await doc.getPageIndex(links[2]!.dest![0])).toBe(1)
    expect(links[2]!.rect).toEqual([15, 52.5, 45, 67.5])
  })
})
