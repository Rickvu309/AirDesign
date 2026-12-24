import { expect } from "@playwright/test"
import { airaCopy } from "../../apps/web/src/copy/aira-copy.ts"
import { test } from "./api-stack"
import { openEditor } from "./editor-deck"

test.use({ viewport: { width: 1600, height: 1000 }, locale: "en-US", timezoneId: "Asia/Ho_Chi_Minh" })

test("Aira stands on the message box after a request and asks for no frame while it rests", async ({
  page,
  context,
  stack,
}) => {
  await page.addInitScript(() => {
    const ask = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (each) => {
      document.documentElement.dataset.frames = String(Number(document.documentElement.dataset.frames ?? 0) + 1)
      return ask(each)
    }
  })
  await openEditor(page, context, stack)
  const side = page.locator("[data-editor-panel]")
  const frames = () => page.evaluate(() => Number(document.documentElement.dataset.frames ?? 0))
  const inkAbove = () =>
    side.locator("canvas[data-aira-stage]").evaluate((canvas: HTMLCanvasElement) => {
      const box = canvas.parentElement!.querySelector("[data-slot='prompt-input']")!.getBoundingClientRect()
      const panel = canvas.getBoundingClientRect()
      const dense = canvas.width / panel.width
      const top = (box.top - panel.top) * dense
      const above = canvas.getContext("2d")!.getImageData(0, top - 30 * dense, canvas.width, 28 * dense).data
      return above.some((value, index) => index % 4 === 3 && value > 0)
    })
  expect(await inkAbove()).toBe(false)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  stack.aira({ name: "added-results-grid.sse" })
  await side.getByRole("textbox", { name: airaCopy.askAira }).fill("Add a results grid to this slide")
  await page.keyboard.press("Enter")
  await expect(side.getByText("The slide now shows revenue, customers and churn.", { exact: true })).toBeVisible()
  await expect.poll(inkAbove).toBe(true)
  let seen = -1
  const askedSince = async () => {
    const before = seen
    seen = await frames()
    return seen - before
  }
  await expect.poll(askedSince, { intervals: [600], timeout: 20_000 }).toBe(0)
  expect(await inkAbove()).toBe(true)
})
