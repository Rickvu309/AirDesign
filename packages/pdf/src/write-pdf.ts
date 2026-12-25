import { type Allowance, type Softened, softened } from "./blur.js"
import { Content, type Matrix, Resources, num } from "./content.js"
import { paintFills } from "./fills.js"
import { FontBook } from "./fonts.js"
import type { PdfInput } from "./input.js"
import { loadLibrary, writeImage } from "./library.js"
import { linkAnnotations } from "./links.js"
import { PdfObjects, type Ref, refText, textString } from "./objects.js"
import type { Pixels } from "./pixels.js"
import { collectText } from "./text.js"
import { type Placed, paintNodes } from "./walk.js"

const pointsPerPixel = 0.75
const pointsPerMillimetre = 72 / 25.4
const scale = (value: number) => String(Number(value.toFixed(6)))

const reachOf = ({ w, h }: PdfInput["size"]) => 4 * (w + h)

export function softLayers<Kept>(input: PdfInput, keep: (pixels: Pixels) => Promise<Kept>): Promise<Softened<Kept>> {
  const extent = reachOf(input.size)
  return softened(input, (layer, left) => writePdf(layer, extent, left), keep, { flatMasks: true })
}

export async function writePdf(asked: PdfInput, extent = reachOf(asked.size), shared?: Allowance): Promise<Uint8Array> {
  const objects = new PdfObjects()
  const soft = await softened(
    asked,
    (layer, left) => writePdf(layer, extent, left),
    async (pixels) => {
      const ref = objects.ref()
      writeImage(objects, ref, pixels, true)
      await objects.settled()
      return { ref, width: pixels.width, height: pixels.height }
    },
    { shared },
  )
  const input = { ...asked, slides: soft.slides }
  const catalog = objects.ref()
  const info = objects.ref()
  const pagesRef = objects.ref()
  const outlines = objects.ref()
  const { size, paper } = input
  const { w, h } = size
  const across = paper === undefined ? pointsPerPixel : (paper.w * pointsPerMillimetre) / w
  const down = paper === undefined ? pointsPerPixel : (paper.h * pointsPerMillimetre) / h
  const width = w * across
  const height = h * down
  const toPage: Matrix = [across, 0, 0, -down, 0, height]
  const pages = new Map<string, Ref>(input.slides.map((slide) => [slide.id, objects.ref()]))
  const marks = input.slides.map(() => objects.ref())
  const library = await loadLibrary(objects, input, soft.pictures)
  const book = new FontBook()
  for (const slide of input.slides) collectText(book, slide.nodes)
  const fonts = await book.embed(objects, input.font, input.subsetter)
  input.slides.forEach((slide, at) => {
    const page = pages.get(slide.id)!
    const resources = new Resources(library, extent)
    const content = new Content(resources).op(`${scale(across)} 0 0 ${scale(-down)} 0 ${num(height)} cm`)
    paintFills(content, slide.background, `0 0 ${num(w)} ${num(h)} re`, w, h)
    const placed: Placed[] = []
    paintNodes({ content, matrix: [1, 0, 0, 1, 0, 0], placed, fonts }, slide.nodes)
    resources.write()
    const stream = objects.ref()
    objects.stream(stream, "", content.text())
    const annots = linkAnnotations(placed, input.link, pages, toPage)
    objects.put(
      page,
      `<< /Type /Page /Parent ${refText(pagesRef)} /MediaBox [0 0 ${num(width)} ${num(height)}] /Resources ${refText(resources.ref)} /Contents ${refText(stream)}${annots.length === 0 ? "" : ` /Annots [${annots.join(" ")}]`} >>`,
    )
    const near = (step: number) => {
      const mark = marks[at + step]
      return mark === undefined ? "" : ` /${step < 0 ? "Prev" : "Next"} ${refText(mark)}`
    }
    objects.put(
      marks[at]!,
      `<< /Title ${textString(slide.name)} /Parent ${refText(outlines)}${near(-1)}${near(1)} /Dest [${refText(page)} /Fit] >>`,
    )
  })
  const kids = [...pages.values()].map(refText).join(" ")
  objects.put(pagesRef, `<< /Type /Pages /Kids [${kids}] /Count ${String(pages.size)} >>`)
  const first = marks[0]
  const last = marks.at(-1)
  objects.put(
    outlines,
    first === undefined || last === undefined
      ? "<< /Type /Outlines /Count 0 >>"
      : `<< /Type /Outlines /First ${refText(first)} /Last ${refText(last)} /Count ${String(marks.length)} >>`,
  )
  objects.put(
    catalog,
    `<< /Type /Catalog /Pages ${refText(pagesRef)} /Outlines ${refText(outlines)} /ViewerPreferences << /DisplayDocTitle true >> >>`,
  )
  objects.put(info, `<< /Title ${textString(input.title)} /Producer (AirDesign) >>`)
  return objects.bytes(catalog, info)
}
