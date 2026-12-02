import { expect } from "@playwright/test"
import { editorCopy, productCopy } from "../bin/product-copy.mjs"

export async function openFeedbackMenu({ page }, surface) {
  await page.goto("/")
  if (surface === "home") {
    const home = page.getByRole("button", { name: /@/ })
    await home.click()
    await expect(page.getByRole("menu")).toBeVisible()
    return { trigger: home }
  }
  await page.getByRole("button", { name: productCopy.newDeck, exact: true }).first().click()
  const ready = page.locator("[data-editor-ready]")
  await ready.waitFor()
  const deck = await ready.getAttribute("data-editor-ready")
  const trigger = page.getByRole("button", { name: editorCopy.actions, exact: true })
  await trigger.click()
  await expect(page.getByRole("listbox", { name: editorCopy.actions })).toBeVisible()
  return { trigger, deck }
}
