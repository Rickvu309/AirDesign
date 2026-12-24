import { createRequire } from "node:module"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { PNG } from "pngjs"
import type { Picture } from "./path-parity-score"

type Canvas = { readonly toBuffer: (type: "image/png") => Buffer }
type Page = {
  readonly getViewport: (options: { readonly scale: number }) => { readonly width: number; readonly height: number }
  readonly render: (options: object) => { readonly promise: Promise<void> }
}
type Pdfjs = {
  readonly getDocument: (options: object) => {
    readonly promise: Promise<{
      readonly numPages: number
      readonly getPage: (number: number) => Promise<Page>
      readonly canvasFactory: {
        readonly create: (w: number, h: number) => { readonly canvas: Canvas; readonly context: object }
      }
    }>
  }
}

export async function pdfPictures(pdf: Buffer, width: number): Promise<readonly Picture[]> {
  const file = createRequire(join(process.cwd(), "apps/web/package.json")).resolve("pdfjs-dist/legacy/build/pdf.mjs")
  const { getDocument } = (await import(pathToFileURL(file).href)) as Pdfjs
  const doc = await getDocument({ data: new Uint8Array(pdf), verbosity: 0 }).promise
  const pictures: Picture[] = []
  for (let number = 1; number <= doc.numPages; number += 1) {
    const page = await doc.getPage(number)
    const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width })
    const { canvas, context } = doc.canvasFactory.create(Math.floor(viewport.width), Math.floor(viewport.height))
    await page.render({ canvasContext: context, viewport, canvas, background: "white" }).promise
    pictures.push(PNG.sync.read(canvas.toBuffer("image/png")))
  }
  return pictures
}
