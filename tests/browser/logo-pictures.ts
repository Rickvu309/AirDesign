import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { expect, type Page } from "@playwright/test"
import { PNG } from "pngjs"
import { editorCopy } from "../../apps/web/src/copy/editor-copy"
import type { Stack } from "./api-stack"
import { savedNode, type Opened } from "./editor-deck"

export const logoFile = (name: string) => join(process.cwd(), "tests/fixtures/logos", name)
export const logoBytes = async (name: string) => [...(await readFile(logoFile(name)))]

export const pictures = (page: Page) => page.locator('[data-slide-box] [data-paint="image"]')
export const pictureIds = (page: Page) =>
  page
    .locator("[data-slide-box] [data-node]")
    .filter({ has: page.locator('[data-paint="image"]') })
    .evaluateAll((all) => all.map((each) => each.getAttribute("data-node") ?? ""))

export async function pick(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name: editorCopy.actions, exact: true }).click()
  const chooser = page.waitForEvent("filechooser")
  await page.getByRole("option", { name: editorCopy.placeImage, exact: true }).click()
  await (await chooser).setFiles(logoFile(name))
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.closest("input, textarea, [contenteditable]") === null))
    .toBe(true)
}

export async function drop(page: Page, name: string, type: string, at: { x: number; y: number }): Promise<void> {
  const bytes = await logoBytes(name)
  await page.evaluate(
    ([name, type, bytes, at]) => {
      const transfer = new DataTransfer()
      transfer.items.add(new File([new Uint8Array(bytes)], name, { type }))
      document.querySelector("[data-editor-stage]")!.dispatchEvent(
        new DragEvent("drop", {
          bubbles: true,
          cancelable: true,
          dataTransfer: transfer,
          clientX: at.x,
          clientY: at.y,
        }),
      )
    },
    [name, type, bytes, at] as const,
  )
}

export async function pasteMarkup(page: Page, markup: string): Promise<void> {
  await page.evaluate((markup) => {
    const transfer = new DataTransfer()
    transfer.setData("text/plain", markup)
    document
      .querySelector("[data-editor-stage]")!
      .dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: transfer }))
  }, markup)
}

export const figmaCopy = async () =>
  (await readFile(logoFile("svg-multi-colour-art.svg"), "utf8"))
    .replace('<svg xmlns="http://www.w3.org/2000/svg"', '<svg fill="none" xmlns="http://www.w3.org/2000/svg"')
    .replace("<title>Three squares</title>", "")

export async function inkShown(page: Page, id: string): Promise<number> {
  const shot = PNG.sync.read(await page.locator(`[data-slide-box] [data-node="${id}"]`).screenshot())
  let ink = 0
  for (let at = 0; at < shot.data.length; at += 4)
    if ((shot.data[at] ?? 255) + (shot.data[at + 1] ?? 255) + (shot.data[at + 2] ?? 255) < 600) ink += 1
  return ink / (shot.width * shot.height)
}

export const assetOf = async (stack: Stack, opened: Opened, id: string) =>
  ((await savedNode(stack, opened, id))?.fills as { asset: string; fit: string }[] | undefined)?.[0]

export async function stored(stack: Stack, opened: Opened, asset: string): Promise<Uint8Array | undefined> {
  const { deckRoutes } = await import("../../packages/catalog/src/index.ts")
  const answer = await stack.post(deckRoutes.media.path, { deck: opened.deck, sha256: asset }, opened.cookie)
  return answer.json.ok === true ? stack.originals.get(answer.json.url as string) : undefined
}

export const ratioOf = async (page: Page, id: string) => {
  const box = await page.locator(`[data-slide-box] [data-node="${id}"]`).boundingBox()
  return box === null ? 0 : box.width / box.height
}
