import { readFileSync } from "node:fs"
import path from "node:path"
import { expect } from "@playwright/test"
import { airaCopy, editorCopy } from "../bin/product-copy.mjs"

const ask = "Build a deck for the board from these sources."
const brief = "# Q3 Results\n\n" + "Revenue reached $4.2M. Customer churn fell to 2.1%.\n".repeat(180)
const pdfText = "Page 1\nRevenue reached $4.2M in Q3.\n\nPage 2\nCustomer churn fell to 2.1%."
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2n9sAAAAASUVORK5CYII="

function source(title, data) {
  return { type: "document", title, source: { type: "text", media_type: "text/plain", data } }
}

async function transfer(page, name, type, data) {
  return page.evaluateHandle(
    ({ name, type, data }) => {
      const files = new DataTransfer()
      const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0))
      files.items.add(new File([bytes], name, { type }))
      return files
    },
    { name, type, data },
  )
}

async function paste(composer, clipboardData) {
  await composer.evaluate(
    (element, data) => element.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true })),
    clipboardData,
  )
}

export default async function drive(kit) {
  const { page, post, capture, note, doomRoutes, aira, signIn, repo } = kit
  const { cookie } = await signIn()
  await page.goto("/s?product=deck&format=wide")
  await page.locator("[data-editor-ready]").waitFor()
  const deck = new URL(page.url()).pathname.split("/").at(-1)
  const opened = (await post(doomRoutes.open, { deck }, cookie)).json
  const firstSlide = Object.values(opened.fold.nodes).find((node) => node.type === "slide").id
  await page.locator("[data-new-slide-layouts]").click()
  await page.getByRole("menuitem", { name: editorCopy.slideStarts.blank, exact: true }).click()
  let slide
  await expect
    .poll(async () => {
      const saved = (await post(doomRoutes.open, { deck }, cookie)).json
      slide = Object.values(saved.fold.nodes).find((node) => node.type === "slide" && node.id !== firstSlide)?.id
      return slide
    })
    .toBeDefined()
  const side = page.locator("[data-editor-panel]")
  const panel = side.locator("[data-aira-panel]")
  const log = side.getByRole("log")
  const fileError = panel.locator('[aria-live="assertive"]')
  const composer = side.getByRole("textbox", { name: airaCopy.askAira })
  await expect(composer).toBeEnabled()

  const attach = side.getByRole("button", { name: airaCopy.attachFiles })
  await expect(attach).toBeVisible()
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), attach.click()])
  await chooser.setFiles([
    { name: "Budget.docx", mimeType: "application/octet-stream", buffer: Buffer.from("Not supported") },
    { name: "Board brief.md", mimeType: "text/markdown", buffer: Buffer.from(brief) },
  ])
  await expect(fileError).toHaveText(airaCopy.fileRefusal.type)
  await expect(side.getByRole("button", { name: airaCopy.removeFile("Board brief.md") })).toBeVisible()
  await capture("attachment-refused")

  const pdf = readFileSync(path.join(repo, "tests/fixtures/aira-source.pdf"))
  const dropped = await transfer(page, "Q3 board review.pdf", "application/pdf", pdf.toString("base64"))
  await panel.dispatchEvent("drop", { dataTransfer: dropped })
  await expect(side.getByRole("button", { name: airaCopy.removeFile("Q3 board review.pdf") })).toBeVisible()
  await expect(fileError).toHaveText("")

  const pasted = await transfer(page, "Reference.png", "image/png", png)
  await paste(composer, pasted)
  const remove = side.getByRole("button", { name: airaCopy.removeFile("Reference.png") })
  await expect(remove).toBeVisible()
  await remove.click()
  await expect(remove).toHaveCount(0)
  await paste(composer, pasted)
  await expect(remove).toBeVisible()
  await composer.fill(ask)
  await capture("composer-with-files")

  const firstMessage = {
    role: "user",
    content: [
      { type: "text", text: `The deck for this conversation is ${deck}.` },
      source("Board brief.md", brief),
      source("Q3 board review.pdf", pdfText),
      { type: "image", source: { type: "base64", media_type: "image/png", data: png } },
      { type: "text", text: ask },
    ],
  }
  aira([
    { name: "add-results-grid.sse", fill: { deck, slide }, firstMessage },
    { name: "added-results-grid.sse", firstMessage },
  ])
  await side.getByRole("button", { name: airaCopy.send, exact: true }).click()
  await expect(log.getByText("The slide now shows revenue, customers and churn.", { exact: true })).toBeVisible()
  await expect(log.getByRole("list", { name: airaCopy.attachedFiles }).getByRole("listitem")).toHaveCount(3)
  await expect(side.getByRole("button", { name: airaCopy.newChat, exact: true })).toBeEnabled()
  await capture("sent-files")
  note(
    `The model transport checked the full ${String(brief.length)}-character brief, the PDF text and the picture on both model turns.`,
  )

  const saved = (await post(doomRoutes.open, { deck }, cookie)).json
  expect(Object.values(saved.fold.nodes).some((node) => node.text?.chars === "$4.2M")).toBe(true)
  await page.reload()
  await expect(log.getByRole("list", { name: airaCopy.attachedFiles }).getByRole("listitem")).toHaveCount(3)
  await capture("reopened-files")
}
