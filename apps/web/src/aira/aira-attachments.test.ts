import { describe, expect, it } from "vitest"
import { airaSourceBytes } from "@airdesign/catalog"
import { attachmentFileBytes, readAttachments } from "@/aira/aira-attachments"
import pdf from "../../../../tests/fixtures/aira-source.pdf?raw"

describe("reading files for Aira", () => {
  it.each([
    ["Brief.txt", "text/plain", "Build the next deck."],
    ["Results.md", "", "# Earnings\n\nStrong expansion."],
    ["Results.csv", "text/csv", "Quarter,Revenue\nQ3,4200000"],
    ["Notes", "text/markdown", "An **untitled** brief."],
  ])("reads %s without changing its text", async (name, type, contents) => {
    const { files, refusal } = await readAttachments([], [new File([contents], name, { type })])
    expect(refusal).toBeUndefined()
    expect(files[0]).toMatchObject({
      details: { name },
      source: { type: "document", title: name, source: { data: contents } },
    })
  })

  it("extracts selectable PDF text in page order with page numbers", async () => {
    const file = new File([pdf], "Review.pdf", { type: "application/pdf" })
    const { files, refusal } = await readAttachments([], [file])
    expect(refusal).toBeUndefined()
    expect(files[0]?.source.source.data).toBe(
      "Page 1\nRevenue reached $4.2M in Q3.\n\nPage 2\nCustomer churn fell to 2.1%.",
    )
  })

  it("rejects a PDF with no selectable text", async () => {
    const blank = pdf.replace(/BT .* ET/gu, (stream) => " ".repeat(stream.length))
    expect(await readAttachments([], [new File([blank], "Scan.pdf")])).toMatchObject({
      files: [],
      refusal: "no-text",
    })
  })

  it.each([
    [
      "png",
      "image/png",
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2n9sAAAAASUVORK5CYII=",
    ],
    ["jpg", "image/jpeg", "/9j/4AAQSkZJRgABAQAAAQABAAD/2Q=="],
    ["webp", "image/webp", "UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQEf0PREQDAA=="],
  ])("makes a native image block for %s", async (extension, type, data) => {
    const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0))
    const file = new File([bytes], `Source.${extension}`, { type })
    const { files, refusal } = await readAttachments([], [file])
    expect(refusal).toBeUndefined()
    expect(files[0]?.source).toEqual({ type: "image", source: { type: "base64", media_type: type, data } })
  })

  it("keeps the files that fit and reports one reason for the rest", async () => {
    const file = new File(["Data"], "Source.txt")
    const result = await readAttachments(
      [],
      Array.from({ length: 6 }, () => file),
    )
    expect(result.files).toHaveLength(5)
    expect(result.refusal).toBe("count")
    expect(await readAttachments([], [new File(["Data"], "Source.zip"), file])).toMatchObject({
      files: [{ details: { name: "Source.txt" } }],
      refusal: "type",
    })
  })

  it("sends a picture as it is when it fits beside the other files", async () => {
    const bytes = new Uint8Array(70_000)
    bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const picture = new File([bytes], "Screen.png", { type: "image/png" })
    const note = new File(["Data"], "Note.txt")
    const { files, refusal } = await readAttachments([], [picture, note, note, note])
    expect(refusal).toBeUndefined()
    expect(files).toHaveLength(4)
    expect(files[0]?.source.source.data).toBe(btoa(String.fromCharCode(...bytes)))
  })

  it("refuses oversized originals, oversized combined sources and unreadable files", async () => {
    const oversized = new File(["x".repeat(attachmentFileBytes + 1)], "Large.txt")
    const long = new File(["x".repeat(airaSourceBytes / 2)], "Long.txt")
    const corrupt = new File(["bad data"], "Broken.pdf")
    expect(await readAttachments([], [oversized])).toMatchObject({ files: [], refusal: "size" })
    expect((await readAttachments([], [long, long])).refusal).toBe("budget")
    expect(await readAttachments([], [corrupt])).toMatchObject({ files: [], refusal: "unreadable" })
  })
})
