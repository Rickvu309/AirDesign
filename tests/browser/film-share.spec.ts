import { expect } from "@playwright/test"
import { templateCopy } from "../../apps/web/src/copy/template-copy.ts"
import { forward, test } from "./api-stack"
import { openFilm, opened } from "./film-editor-page"

test("a film's link is opened to everyone from its editor, and no PDF is offered", async ({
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
  await dialog.getByRole("radio", { name: templateCopy.deckAccessLabels.everyone }).click()
  await expect(dialog.getByRole("radio", { name: templateCopy.deckAccessLabels.everyone })).toBeChecked()
  await expect(dialog.getByRole("combobox", { name: templateCopy.linkPermission })).toBeVisible()
  await dialog.getByRole("button", { name: templateCopy.copyLink }).click()
  await expect(dialog.getByRole("button", { name: templateCopy.linkCopied })).toBeVisible()
  const link = await page.evaluate(() => navigator.clipboard.readText())
  await page.keyboard.press("Escape")
  await expect(dialog).toHaveCount(0)
  await expect(share).toBeFocused()

  const outside = await browser.newContext()
  const guest = await outside.newPage()
  await forward(guest, stack)
  await guest.goto(link)
  await expect(guest.locator("[data-film-begin]")).toBeEnabled({ timeout: 20_000 })
  await outside.close()
})
