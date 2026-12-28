import { expect } from "@playwright/test"
import { editorCopy } from "../bin/product-copy.mjs"
import { newDoomDeck } from "../bin/new-deck.mjs"

export async function openFeedbackMenu({ page }, surface) {
  await page.goto("/")
  if (surface === "home") {
    const home = page.getByRole("button", { name: /@/ })
    await home.click()
    await expect(page.getByRole("menu")).toBeVisible()
    return { trigger: home }
  }
  await newDoomDeck(page)
  const ready = page.locator("[data-editor-ready]")
  const deck = await ready.getAttribute("data-editor-ready")
  const trigger = page.getByRole("button", { name: editorCopy.actions, exact: true })
  await trigger.click()
  await expect(page.getByRole("listbox", { name: editorCopy.actions })).toBeVisible()
  return { trigger, deck }
}
