import { readFile } from "node:fs/promises"
import { expect, type Page } from "@playwright/test"
import { PNG } from "pngjs"
import { exportCopy } from "../../apps/web/src/copy/export-copy"
import { templateCopy } from "../../apps/web/src/copy/template-copy"
import { test, type Stack } from "./api-stack"
import { accent, landNodes, landProps, openPageFile, serveOriginals, spot, type Opened } from "./editor-deck"
import { dialog, openExport, printTitles, recordPrints } from "./export-pdf-controls"
import { studioProps } from "./figure-deck"
import { pick, pictureIds } from "./logo-pictures"
import type { Picture } from "./path-parity-score"
import { pdfPages } from "./pdf-file"
import { pdfPictures } from "./pdf-picture"

test.use({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 })

type Rgb = readonly [number, number, number]
type Region = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const backgrounds = ["accent1", "accent2", "accent3"] as const
const rgbOf = (hex: string): Rgb => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)) as unknown as Rgb

async function run(stack: Stack, opened: Opened, script: string): Promise<string> {
  const blocks = await stack.toolBlocks("airdesign_execute", { deck: opened.deck, script }, opened.cookie)
  const text = blocks.find((block) => block.type === "text")?.text ?? "{}"
  const { result } = JSON.parse(text) as { result?: string }
  if (result === undefined) throw new Error(text)
  return result
}

const pixel = (picture: Picture, x: number, y: number): Rgb => {
  const at = (y * picture.width + x) * 4
  return [picture.data[at] ?? 0, picture.data[at + 1] ?? 0, picture.data[at + 2] ?? 0]
}
const distance = (a: Rgb, b: Rgb) => Math.max(...a.map((value, at) => Math.abs(value - (b[at] ?? 0))))

function edgeFaults(picture: Picture, wanted: Rgb): readonly string[] {
  const [right, bottom] = [picture.width - 1, picture.height - 1]
  return Array.from({ length: 21 }, (_, at) => at / 20).flatMap((share) => {
    const [x, y] = [Math.round(share * right), Math.round(share * bottom)]
    return [
      ["top", x, 0] as const,
      ["bottom", x, bottom] as const,
      ["left", 0, y] as const,
      ["right", right, y] as const,
    ].flatMap(([edge, column, row]) => {
      const off = distance(pixel(picture, column, row), wanted)
      return off > 3 ? [`${edge} edge at ${String(column)}, ${String(row)} is ${String(off)} off`] : []
    })
  })
}

async function regionOf(page: Page, id: string): Promise<Region> {
  const slide = await page.locator("[data-slide-box]").boundingBox()
  const box = await page.locator(`[data-slide-box] [data-node="${id}"]`).boundingBox()
  if (slide === null || box === null) throw new Error(`${id} is not painted`)
  return {
    x: (box.x - slide.x) / slide.width,
    y: (box.y - slide.y) / slide.height,
    w: box.width / slide.width,
    h: box.height / slide.height,
  }
}

function cells(picture: Picture, { x, y, w, h }: Region, across: number, down: number): readonly Rgb[] {
  const column = (at: number) => Math.round((x + (w * at) / across) * picture.width)
  const row = (at: number) => Math.round((y + (h * at) / down) * picture.height)
  return Array.from({ length: across * down }, (_, at) => {
    const [i, j] = [at % across, Math.floor(at / across)]
    const sum = [0, 0, 0]
    let count = 0
    for (let top = row(j); top < row(j + 1); top += 1)
      for (let left = column(i); left < column(i + 1); left += 1) {
        pixel(picture, left, top).forEach((value, channel) => (sum[channel]! += value))
        count += 1
      }
    return sum.map((value) => value / count) as unknown as Rgb
  })
}

for (const { format, name, paper } of [
  { format: "a4", name: "A4", paper: { w: 210, h: 297 } },
  { format: "poster", name: "Poster", paper: { w: 297, h: 420 } },
])
  test(`${name} prints one sheet of true paper per page, its colour to every edge and its layers where the canvas has them`, async ({
    page,
    context,
    stack,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await recordPrints(page)
    await serveOriginals(page, stack.originals)
    const opened = await openPageFile(page, context, stack, format)
    await pick(page, "jpeg-white-box.jpg")
    await expect.poll(() => pictureIds(page)).toHaveLength(1)
    const [picture = ""] = await pictureIds(page)
    await landProps(stack, opened, picture, { box: spot(150, 1500, 500, 300) })
    const insertPage = 'insert({ kind: "slide" })'
    const slides = [opened.slide, await run(stack, opened, insertPage), await run(stack, opened, insertPage)]
    for (const [at, slide] of slides.entries())
      await landProps(stack, opened, slide, { fills: [{ kind: "solid", color: { var: backgrounds[at] } }] })
    const figure = await run(
      stack,
      opened,
      `insert({ kind: "block", block: "figure", parent: "${opened.slide}", ...${JSON.stringify(await studioProps())} })`,
    )
    const painted = backgrounds.map((name) => rgbOf(opened.theme.colors[name]))
    await expect(page.locator("[data-slide-entry]")).toHaveCount(3)
    await page.locator('[data-slide-entry="1"]').click()
    await landNodes(stack, opened, [
      {
        id: "t:7",
        type: "shape",
        parent: opened.slide,
        props: {
          box: spot(100, 100, 1000, 120),
          text: {
            chars: "Read the board pack",
            spans: [{ end: 9 }, { end: 19, link: "https://airdesign.app/board" }],
            paras: [{}],
            style: "title",
            resize: "fixed",
            alignV: "top",
          },
        },
      },
      { id: "t:8", type: "shape", parent: opened.slide, props: { box: spot(900, 1700, 200, 120), link: slides[2] } },
    ])
    await expect(page.locator(`[data-slide-box] [data-node="${figure}"] [data-paint="image"]`)).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(page.locator("[data-selection-outline]")).toHaveCount(0)
    await page.mouse.move(0, 0)
    const canvas = PNG.sync.read(await page.locator("[data-slide-box]").screenshot())
    const regions = await Promise.all(["t:7", picture, figure].map((id) => regionOf(page, id)))

    await openExport(page)
    await dialog(page).getByRole("radio", { name: "PDF", exact: true }).click()
    await dialog(page).getByRole("button", { name: exportCopy.action }).click()
    await expect.poll(() => printTitles(page)).toHaveLength(1)
    const pdf = await page.pdf({ preferCSSPageSize: true })

    const pages = pdfPages(pdf)
    expect(pages).toHaveLength(3)
    for (const { box } of pages) {
      const [, , w = 0, h = 0] = box.map((points) => (points / 72) * 25.4)
      expect(Math.abs(w - paper.w)).toBeLessThan(0.25)
      expect(Math.abs(h - paper.h)).toBeLessThan(0.25)
    }
    expect(pages[0]?.content).toMatch(/\bBT\b[\s\S]*\bT[jJ]\b/)
    expect(pages[0]?.links).toEqual(expect.arrayContaining(["https://airdesign.app/board", "page"]))

    const sheets = await pdfPictures(pdf, 2480)
    expect(sheets.map((sheet, at) => edgeFaults(sheet, painted[at]!))).toEqual([[], [], []])
    for (const region of regions) {
      const wanted = cells(canvas, region, 24, 12)
      const found = cells(sheets[0]!, region, 24, 12)
      expect(wanted.some((cell) => distance(cell, painted[0]!) > 40)).toBe(true)
      expect(Math.max(...found.map((cell, at) => distance(cell, wanted[at]!)))).toBeLessThan(16)
    }
  })

test("a Square page saves as a PNG of its own 1080 by 1080 pixels, painted like the canvas", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const opened = await openPageFile(page, context, stack, "square")
  await landNodes(stack, opened, [
    { id: "t:1", type: "shape", parent: opened.slide, props: { box: spot(0, 540, 540, 540), fills: accent } },
  ])
  await openExport(page)
  await dialog(page).getByRole("radio", { name: "PNG", exact: true }).click()
  const saved = page.waitForEvent("download")
  await dialog(page).getByRole("button", { name: exportCopy.action }).click()
  const file = await readFile(await (await saved).path())
  const png = PNG.sync.read(file)
  expect({ w: png.width, h: png.height }).toEqual({ w: 1080, h: 1080 })
  await expect(dialog(page)).toHaveCount(0)
  const notice = page.locator("[data-post-export-nudge]")
  await expect(notice).toContainText(templateCopy.exportedShort)
  const savedAgain = page.waitForEvent("download")
  await notice.getByRole("button", { name: exportCopy.again }).click()
  expect((await readFile(await (await savedAgain).path())).equals(file)).toBe(true)

  const canvas = PNG.sync.read(await page.locator("[data-slide-box]").screenshot())
  const quarters = (picture: Picture) => cells(picture, { x: 0.1, y: 0.1, w: 0.8, h: 0.8 }, 2, 2)
  const [found, wanted] = [quarters(png), quarters(canvas)]
  expect(Math.max(...found.map((cell, at) => distance(cell, wanted[at]!)))).toBeLessThan(4)
  expect(distance(found[0]!, found[2]!)).toBeGreaterThan(40)
})
