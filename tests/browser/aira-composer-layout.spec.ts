import { heldReply } from "./held-reply"
import { expect } from "@playwright/test"
import { airaCopy } from "../../apps/web/src/copy/aira-copy"
import { slideListCopy } from "../../apps/web/src/copy/slide-list-copy"
import { forward, signInBrowser, test } from "./api-stack"

test.use({ viewport: { width: 1440, height: 844 }, reducedMotion: "reduce" })

test("Stop stays under the pointer when Aira asks a question", async ({ page, context, stack }) => {
  await signInBrowser(context, await stack.signIn())
  await forward(page, stack)
  const { airaRoutes } = await import("../../packages/catalog/src/index.ts")
  const turn = heldReply()
  await page.route(`**${airaRoutes.turn.path}`, async (route) => {
    await turn.promise
    await route.fallback()
  })
  stack.aira({ name: "ask-audience.sse" })
  await page.goto("/s")
  await page.locator("[data-editor-ready]").waitFor()
  const panel = page.locator("[data-aira-panel]")
  await page.getByRole("button", { name: slideListCopy.deck.addSlide, exact: true }).first().click()
  await page.locator('[data-slide-entry="1"]').click()
  const target = panel.locator("form [data-aira-target]")
  await expect(target).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const field = panel.getByRole("textbox")
  const attach = panel.getByRole("button", { name: airaCopy.attachFiles, exact: true })
  const stop = panel.getByRole("button", { name: "Stop", exact: true })
  const send = panel.getByRole("button", { name: airaCopy.send, exact: true })
  const answer = panel.getByRole("button", { name: airaCopy.answer, exact: true })
  const composer = panel.locator('[data-slot="prompt-input"]')
  const controls = async () => [await field.boundingBox(), await composer.boundingBox()]
  await field.fill("Draft the opening.")
  const idle = await controls()
  const sendSlot = await send.boundingBox()
  const attachSlot = await attach.boundingBox()
  await field.press("Enter")
  await expect(stop).toBeVisible()
  await field.fill("Keep it concise.")
  const stopSlot = await stop.boundingBox()
  const working = await controls()
  turn.release()
  await expect(answer).toBeEnabled()
  expect(await stop.boundingBox()).toEqual(stopSlot)
  expect(await answer.boundingBox()).toEqual(attachSlot)
  await expect(attach).toHaveCount(0)
  expect(await controls()).toEqual(working)
  expect(working).toEqual(idle)
  if (stopSlot === null) throw new Error("Stop must have a position")
  await page.mouse.click(stopSlot.x + stopSlot.width / 2, stopSlot.y + stopSlot.height / 2)
  await expect(stop).toHaveCount(0)
  await expect(field).toHaveValue("Keep it concise.")
  expect(await controls()).toEqual(idle)
  expect(await send.boundingBox()).toEqual(sendSlot)
  expect(await attach.boundingBox()).toEqual(attachSlot)
})

test("Aira keeps the input controls still while a file read fails", async ({ page, context, stack }) => {
  await signInBrowser(context, await stack.signIn())
  await forward(page, stack)
  await page.goto("/s")
  await page.locator("[data-editor-ready]").waitFor()
  const panel = page.locator("[data-aira-panel]")
  const field = panel.getByRole("textbox")
  const attach = panel.getByRole("button", { name: airaCopy.attachFiles, exact: true })
  const send = panel.getByRole("button", { name: airaCopy.send, exact: true })
  await expect(field).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  const boxes = async () => [await field.boundingBox(), await attach.boundingBox(), await send.boundingBox()]
  const idle = await boxes()
  const pdf = heldReply()
  await page.route(/\/assets\/aira-pdf-.*\.js$/, async (route) => {
    await pdf.promise
    await route.continue()
  })
  try {
    await panel.locator("input[type=file]").setInputFiles({
      name: "damaged.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("invalid PDF contents"),
    })
    const reading = panel.getByText(airaCopy.readingFiles, { exact: true })
    await expect(reading).toBeVisible()
    expect(await boxes()).toEqual(idle)
    const readingTop = (await panel.locator('[data-slot="prompt-input"]').boundingBox())?.y
    pdf.release()
    await expect(panel.locator('form [aria-live="assertive"]')).not.toBeEmpty()
    expect(await boxes()).toEqual(idle)
    expect((await panel.locator('[data-slot="prompt-input"]').boundingBox())?.y).toBe(readingTop)
  } finally {
    pdf.release()
  }
})
