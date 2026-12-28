import { expect } from "@playwright/test"
import { sharedDeckCopy } from "../../apps/web/src/copy/shared-deck-copy.ts"
import { templateCopy } from "../../apps/web/src/copy/template-copy.ts"
import { forward, test } from "./api-stack"
import { openFilm, opened } from "./film-editor-page"

test("one press copies a film's link and opens it to everyone, and Undo closes it again", async ({
  page,
  context,
  stack,
  browser,
}) => {
  const deck = await openFilm(page, context, stack)
  await context.grantPermissions(["clipboard-read", "clipboard-write"])
  await page.goto(`/s/${deck}`)
  await opened(page)
  const share = page.getByRole("button", { name: templateCopy.share, exact: true })
  await share.click()
  const dialog = page.getByRole("dialog")
  await expect(dialog.getByRole("tab")).toHaveCount(0)
  await expect(dialog.locator("[data-make-template-entry]")).toHaveCount(0)
  await dialog.getByRole("button", { name: templateCopy.closedLink.open }).click()
  await expect(dialog.getByRole("status")).toContainText(templateCopy.closedLink.watched)
  await expect(dialog.getByRole("radio", { name: templateCopy.deckAccessLabels.everyone })).toBeChecked()
  await expect(dialog.getByRole("combobox", { name: templateCopy.linkPermission })).toBeVisible()
  await expect(dialog.getByRole("button", { name: templateCopy.copyLink })).toBeVisible()
  const link = await page.evaluate(() => navigator.clipboard.readText())
  const outside = await browser.newContext()
  const guest = await outside.newPage()
  await forward(guest, stack)
  await guest.goto(link)
  await expect(guest.locator("[data-film-begin]")).toBeEnabled({ timeout: 20_000 })

  await dialog.getByRole("button", { name: templateCopy.closedLink.undo }).dblclick({ delay: 60 })
  await expect(dialog.getByRole("button", { name: templateCopy.closedLink.open })).toBeVisible()
  await guest.reload()
  await expect(guest.getByRole("heading", { name: sharedDeckCopy.closedTitle })).toBeVisible()
  await outside.close()
  await page.keyboard.press("Escape")
  await expect(dialog).toHaveCount(0)

  let press = () => undefined as void
  const pressed = new Promise<void>((resolve) => {
    press = resolve
  })
  await page.route("**/templates/list", async (route) => {
    await pressed
    await route.fallback()
  })
  await share.click()
  await dialog.getByRole("button", { name: templateCopy.closedLink.open }).click()
  await expect(dialog.getByRole("status")).toContainText(templateCopy.closedLink.watched)
  const late = page.waitForResponse("**/templates/list")
  press()
  await (await late).finished()
  await page.evaluate(() => new Promise((shown) => requestAnimationFrame(() => requestAnimationFrame(shown))))
  await expect(dialog.getByRole("radio", { name: templateCopy.deckAccessLabels.everyone })).toBeChecked()
  await expect(dialog.getByRole("status")).toContainText(templateCopy.closedLink.watched)
  await page.keyboard.press("Escape")
  await expect(dialog).toHaveCount(0)
  await expect(share).toBeFocused()
})
