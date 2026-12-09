import { expect, type Page } from "@playwright/test"
import { designCopy } from "../../apps/web/src/copy/design-copy"
import { editorCopy } from "../../apps/web/src/copy/editor-copy"
import * as doom from "../../packages/doom/src/index.ts"
import { test } from "./api-stack"
import { hexes } from "./editor-design-art"
import { accent, landNodes, landProps, openEditor, otherTab, spot, type Opened } from "./editor-deck"

const node = (page: Page, id: string) => page.locator(`[data-slide-box] [data-node="${id}"]`)
const themeRow = (page: Page) => page.locator("[data-theme-row]")

async function designing(
  page: Page,
  context: Parameters<typeof openEditor>[1],
  stack: Parameters<typeof openEditor>[2],
) {
  const opened = await openEditor(page, context, stack)
  await page.getByRole("button", { name: editorCopy.panelDesign, exact: true }).click()
  return opened
}

async function savedDeck(stack: Parameters<typeof openEditor>[2], opened: Opened) {
  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const answer = await stack.post(doomRoutes.open.path, { deck: opened.deck }, opened.cookie)
  const fold = doom.readFold(answer.json.fold)
  if (fold === undefined) throw new Error("No saved deck")
  return doom.deckOf(fold)
}

async function rgbOf(page: Page, hex: string) {
  return page.evaluate((color) => {
    const sample = document.createElement("span")
    sample.style.backgroundColor = color
    return sample.style.backgroundColor
  }, hex)
}

test("a deck on a retired theme moves to House in one undo step and repaints both tabs", async ({
  page,
  context,
  stack,
}) => {
  const { packageBuild } = await import("../../tooling/shared/package-build.mjs")
  const { style, offeredStyles }: typeof import("../../packages/taste/src/index.ts") = await packageBuild(
    process.cwd(),
    "@airdesign/taste",
  )
  const [house] = offeredStyles
  const neutral = style("neutral")!
  const opened = await designing(page, context, stack)
  await expect(themeRow(page).getByText(house!.name, { exact: true })).toBeVisible()
  await expect(themeRow(page).getByRole("button")).toHaveCount(0)

  const deck = await savedDeck(stack, opened)
  await landProps(stack, opened, deck.id, { theme: neutral.theme })
  await landNodes(stack, opened, [
    {
      id: "t:2",
      type: "shape",
      parent: opened.slide,
      props: { box: spot(1100, 220, 520, 320), geometry: { kind: "rect" }, fills: accent },
    },
  ])
  const other = await otherTab(context, stack, opened.deck)
  await other.getByRole("button", { name: editorCopy.panelDesign, exact: true }).click()
  const useHouse = page.getByRole("button", { name: designCopy.useTheme(house!.name) })
  await expect(themeRow(page).getByText(neutral.name, { exact: true })).toBeVisible()
  await expect(useHouse).toBeVisible()

  const savedTheme = async () => (await savedDeck(stack, opened)).theme
  await useHouse.focus()
  await page.keyboard.press("Enter")
  await expect.poll(savedTheme).toEqual(house!.theme)
  await expect(themeRow(page).getByText(house!.name, { exact: true })).toBeVisible()
  await expect(themeRow(other).getByText(house!.name, { exact: true })).toBeVisible()
  await expect(themeRow(other).getByRole("button")).toHaveCount(0)
  const rgb = await rgbOf(page, house!.theme.colors.accent1)
  await expect(node(other, "t:2").locator('[data-paint="solid"]')).toHaveCSS("background-color", rgb)
  await expect(page.locator('[data-slide-thumb] [data-node="t:2"] [data-paint="solid"]')).toHaveCSS(
    "background-color",
    rgb,
  )

  await page.keyboard.press("ControlOrMeta+z")
  await expect.poll(savedTheme).toEqual(neutral.theme)
  await expect(useHouse).toBeVisible()
  await page.keyboard.press("ControlOrMeta+Shift+z")
  await expect.poll(savedTheme).toEqual(house!.theme)
})

test("brand colours on House keep the House row and survive a reload", async ({ page, context, stack }) => {
  const { packageBuild } = await import("../../tooling/shared/package-build.mjs")
  const { offeredStyles }: typeof import("../../packages/taste/src/index.ts") = await packageBuild(
    process.cwd(),
    "@airdesign/taste",
  )
  const [house] = offeredStyles
  const opened = await designing(page, context, stack)
  const deck = await savedDeck(stack, opened)
  await landNodes(stack, opened, [
    {
      id: "t:2",
      type: "shape",
      parent: opened.slide,
      props: { box: spot(1100, 220, 520, 320), geometry: { kind: "rect" }, fills: accent },
    },
  ])
  await landProps(stack, opened, deck.id, { "theme.colors.accent1": hexes.navy })
  await expect(node(page, "t:2").locator('[data-paint="solid"]')).toHaveCSS("background-color", "rgb(31, 78, 121)")
  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  await page.getByRole("button", { name: editorCopy.panelDesign, exact: true }).click()
  await expect(node(page, "t:2").locator('[data-paint="solid"]')).toHaveCSS("background-color", "rgb(31, 78, 121)")
  await expect(themeRow(page).getByText(house!.name, { exact: true })).toBeVisible()
  await expect(themeRow(page).getByRole("button")).toHaveCount(0)
})
