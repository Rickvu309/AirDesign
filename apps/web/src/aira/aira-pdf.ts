import { airaSourceBytes } from "@airdesign/catalog"
import { bytesOf } from "@airdesign/doom"
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs"

if (typeof Worker !== "undefined") {
  GlobalWorkerOptions.workerSrc = new URL(
    "../../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs",
    import.meta.url,
  ).href
}

export async function readPdf(bytes: Uint8Array): Promise<{ readonly text: string } | "budget" | "no-text"> {
  const task = getDocument({ data: bytes, disableFontFace: true, useSystemFonts: false, stopAtErrors: true })
  try {
    const pdf = await task.promise
    if (pdf.numPages > 100) return "budget"
    const pages: string[] = []
    let size = 0
    let readable = false
    for (let at = 1; at <= pdf.numPages; at += 1) {
      const page = await pdf.getPage(at)
      const { items } = await page.getTextContent()
      const contents = items
        .map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : " ") : ""))
        .join("")
        .trim()
      const text = `Page ${String(at)}\n${contents || "[No selectable text]"}`
      size += bytesOf(text) + 2
      if (size > airaSourceBytes) return "budget"
      readable ||= contents !== ""
      pages.push(text)
      page.cleanup()
    }
    return readable ? { text: pages.join("\n\n") } : "no-text"
  } finally {
    await task.destroy()
  }
}
