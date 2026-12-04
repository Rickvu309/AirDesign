import { writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { expect } from "@playwright/test"
import { exportCopy, productCopy, settingsCopy, templateCopy } from "../bin/product-copy.mjs"

const ratioOf = (box) => Math.round((box.width / box.height) * 100) / 100

export default async function drive(kit) {
  const { page, capture, post, accountRoutes, doomRoutes, note, failReply } = kit
  const { cookie } = await kit.signIn()
  const fold = async (deck) => (await post(doomRoutes.open, { deck }, cookie)).json.fold
  const sizeOf = async (deck) => (await fold(deck)).nodes["s:1"].size

  await page.goto("/settings/account")
  const sizes = page.getByRole("group", { name: settingsCopy.slideSize })
  const wide = sizes.getByRole("button", { name: settingsCopy.slideFormats.wide, exact: true })
  const standard = sizes.getByRole("button", { name: settingsCopy.slideFormats.standard, exact: true })
  await expect(wide).toHaveAttribute("aria-pressed", "true")
  await capture("slide-size-wide")
  await standard.click()
  await expect(standard).toHaveAttribute("aria-pressed", "true")
  await expect.poll(async () => (await post(accountRoutes.profile, {}, cookie)).json.account.format).toBe("standard")
  await capture("slide-size-standard")
  await wide.focus()
  await page.keyboard.press("Tab")
  await expect(standard).toBeFocused()
  await capture("slide-size-focus")
  await page.reload()
  await expect(standard).toHaveAttribute("aria-pressed", "true")

  const restore = await failReply(accountRoutes.format, { status: 503, json: {} })
  await wide.click()
  await expect(page.getByRole("alert").filter({ hasText: settingsCopy.slideSizeFailed })).toBeVisible()
  await expect(standard).toHaveAttribute("aria-pressed", "true")
  await capture("slide-size-failed")
  await restore()
  expect((await post(accountRoutes.profile, {}, cookie)).json.account.format).toBe("standard")
  note(
    "Picked 4:3 in Settings, read it back from the server and after a reload. A failed save showed the alert and kept 4:3.",
  )

  await page.goto("/")
  await page.getByRole("button", { name: productCopy.newDeck, exact: true }).first().click()
  await page.locator("[data-editor-ready]").waitFor()
  const deck = new URL(page.url()).pathname.slice("/s/".length)
  expect(await sizeOf(deck)).toEqual({ w: 1440, h: 1080 })
  const canvas = await page.locator("[data-slide-box]").boundingBox()
  const thumb = await page.locator("[data-slide-thumb]").first().boundingBox()
  expect(ratioOf(canvas)).toBe(1.33)
  expect(Math.abs(thumb.width / thumb.height - 4 / 3)).toBeLessThan(0.03)
  await capture("slide-size-editor")
  note(
    `New deck from Home is 1440 x 1080 on the server; canvas ${canvas.width} x ${canvas.height}, filmstrip ${thumb.width} x ${thumb.height}.`,
  )

  const titleId = "s:4"
  expect((await fold(deck)).nodes[titleId].box).toMatchObject({ x: 96, w: 1248 })
  const titleBox = await page.locator(`[data-slide-box] [data-node="${titleId}"]`).boundingBox()
  await page.mouse.click(titleBox.x + titleBox.width / 2, titleBox.y + titleBox.height / 2)
  await expect(page.locator("[data-selection-outline]")).toBeVisible()
  await page.keyboard.press("Delete")
  await expect.poll(async () => (await fold(deck)).nodes[titleId]?.parent ?? null).toBeNull()
  await capture("slide-size-deleted")
  await page.keyboard.press("ControlOrMeta+z")
  await expect.poll(async () => (await fold(deck)).nodes[titleId]?.parent?.id ?? null).not.toBeNull()
  expect(await sizeOf(deck)).toEqual({ w: 1440, h: 1080 })
  await capture("slide-size-undone")
  note("Deleted the title on the 4:3 deck and undid it; the server has the title back and the deck stays 1440 x 1080.")

  await page.addInitScript(() => {
    window.print = () => {}
  })
  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  await page.getByRole("button", { name: templateCopy.share, exact: true }).click()
  await page.getByRole("tab", { name: templateCopy.exportTab }).click()
  await page.getByRole("dialog").getByRole("button", { name: exportCopy.action, exact: true }).click()
  await expect(page.locator("[data-print-page]")).toHaveCount(1)
  const out = dirname(await capture("slide-size-print"))
  const pdfPath = join(out, "slide-size.pdf")
  await writeFile(pdfPath, await page.pdf({ preferCSSPageSize: true }))
  note(`PDF written to ${pdfPath}`)

  await page.goto("/")
  const home = page.locator(`[data-deck-thumbnail]`).first()
  await expect(home).toBeVisible({ timeout: 20_000 })
  const homeBox = await home.boundingBox()
  expect(Math.abs(homeBox.width / homeBox.height - 4 / 3)).toBeLessThan(0.03)
  await capture("slide-size-home")
  note(`Home thumbnail ${homeBox.width} x ${homeBox.height}.`)

  let id = 0
  const call = async (script) => {
    const response = await post(
      kit.mcpRoutes.mcp,
      { jsonrpc: "2.0", id: ++id, method: "tools/call", params: { name: "airdesign_execute", arguments: { script } } },
      cookie,
      {
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2025-11-25",
      },
    )
    const message = response.json.events?.[0] ?? response.json
    const answer = (typeof message === "string" ? JSON.parse(message) : message).result.structuredContent
    expect(answer).toMatchObject({ ok: true })
    return answer.deck
  }
  expect(await sizeOf(await call("createDeck()"))).toEqual({ w: 1440, h: 1080 })
  expect(await sizeOf(await call('createDeck({ format: "wide" })'))).toEqual({ w: 1920, h: 1080 })
  expect(await sizeOf(await call('createDeck({ format: "standard" })'))).toEqual({ w: 1440, h: 1080 })
  note(
    "Agent createDeck() on a 4:3 account made 1440 x 1080; format wide made 1920 x 1080; format standard made 1440 x 1080.",
  )
}
