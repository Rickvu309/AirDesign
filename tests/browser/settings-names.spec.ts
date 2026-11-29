import { expect } from "@playwright/test"
import { test } from "./deck-test"
import { productCopy } from "../../apps/web/src/copy/product-copy"
import { settingsCopy } from "../../apps/web/src/copy/settings-copy"

test("the slide size preference names its segments by its row and marks the chosen one", async ({ page }) => {
  await page.goto("/screens/s81-03-settings-settings-account-tab")
  const sizes = page.getByRole("group", { name: settingsCopy.slideSize })
  await expect(sizes.getByRole("button")).toHaveText([
    settingsCopy.slideFormats.wide,
    settingsCopy.slideFormats.standard,
  ])
  await expect(sizes.getByRole("button", { pressed: true })).toHaveText(settingsCopy.slideFormats.wide)
  await sizes.getByRole("button", { name: settingsCopy.slideFormats.standard }).click()
  await expect(sizes.getByRole("button", { pressed: true })).toHaveText(settingsCopy.slideFormats.standard)
})

test("the warning dialog's Close sits at the same inset as its warning tile", async ({ page }) => {
  await page.goto("/screens/s33-03-decks-trash-empty-trash-confirm")
  const dialog = page.getByRole("dialog")
  const close = dialog.getByRole("button", { name: productCopy.close })
  const frame = await dialog.boundingBox()
  const button = await close.boundingBox()
  if (!frame || !button) throw new Error("the dialog or its Close has no box")
  expect(button.y - frame.y).toBe(24)
  expect(frame.x + frame.width - (button.x + button.width)).toBe(24)
})
