import { mkdtempSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { judgePptx, pdfPicture, pngValid, pptxPictures } from "./views-files.mjs"

describe("export files", () => {
  it("fails every PowerPoint when the validator is missing, and says where it looked and what builds it", () => {
    const judged = judgePptx(["/a.pptx"], { dll: "/nowhere/PptxJudge.dll", present: () => false })
    expect(judged.get("/a.pptx")).toMatchObject({
      valid: false,
      why: expect.stringMatching(/\/nowhere\/PptxJudge\.dll.*bash tooling\/cloud\/pptx-judge\.sh/),
    })
  })

  it("passes a PowerPoint with no validator error and fails one with errors, file by file", () => {
    const said = [
      { file: "a.pptx", opened: "ok", list: [] },
      {
        file: "b.pptx",
        opened: "ok",
        list: ["Error: The element has unexpected child element 'a:ln'. /ppt/slides/slide1.xml"],
      },
      { file: "c.pptx", opened: "FileFormatException: not a package", list: [] },
    ]
    const exec = () => said.map((line) => JSON.stringify(line)).join("\n")
    const judged = judgePptx(["/a.pptx", "/b.pptx", "/c.pptx"], { exec, present: () => true })
    expect(judged.get("/a.pptx")).toEqual({ valid: true, why: "Open XML validator: 0 errors" })
    expect(judged.get("/b.pptx")).toMatchObject({
      valid: false,
      why: expect.stringMatching(/^1 validator errors, first: Error: The element/),
    })
    expect(judged.get("/c.pptx")).toMatchObject({
      valid: false,
      why: "does not open: FileFormatException: not a package",
    })
  })

  it("says why LibreOffice drew no picture", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "views-pptx-"))
    const file = path.join(dir, "neutral-pptx.pptx")
    const exec = () => {
      throw Object.assign(new Error("exit 1"), { stderr: "Error: source file could not be loaded" })
    }
    expect(pptxPictures([file], { exec, profile: dir }).get(file)).toEqual({
      why: "LibreOffice did not render it: Error: source file could not be loaded",
    })
  })

  it("reads a PDF's pages and draws its first", () => {
    const calls = []
    const poppler = (command, args) => {
      calls.push(command)
      return command === "pdfinfo" ? "Title: x\nPages:          1\n" : ""
    }
    expect(pdfPicture("/out/neutral-pdf.pdf", poppler)).toEqual({
      valid: true,
      picture: "/out/neutral-pdf-page.png",
      why: "1 page",
    })
    expect(calls).toEqual(["pdfinfo", "pdftoppm"])
  })

  it("reads the size of a PDF's page in points", () => {
    const poppler = () => "Pages:          1\nPage size:      595.28 x 841.89 pts (A4)\n"
    expect(pdfPicture("/out/a4-pdf.pdf", poppler).points).toEqual({ w: 595.28, h: 841.89 })
  })

  it("fails a PDF with no page", () => {
    expect(pdfPicture("/out/x.pdf", () => "Pages: 0\n")).toEqual({ valid: false, why: "pdfinfo reads no page" })
  })

  it("tells a PNG from a file that is not one", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "views-png-"))
    const png = path.join(dir, "a.png")
    const text = path.join(dir, "b.png")
    writeFileSync(png, Buffer.from("89504e470d0a1a0a0000", "hex"))
    writeFileSync(text, "<html>")
    expect(pngValid(png)).toEqual({ valid: true, picture: png, why: "a PNG" })
    expect(pngValid(text)).toEqual({ valid: false, why: "not a PNG file" })
  })
})
