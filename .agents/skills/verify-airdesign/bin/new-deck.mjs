export async function newDoomDeck(page) {
  await page.getByRole("button", { name: "New", exact: true }).click()
  await page.getByRole("menuitem", { name: "Deck", exact: true }).click()
  await page.getByRole("menuitem", { name: /^Auto/ }).click()
  await page.locator("[data-editor-ready]").waitFor()
}
