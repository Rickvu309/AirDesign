import { join } from "node:path"
import { expect, type Page } from "@playwright/test"
import { editorCopy } from "../../apps/web/src/copy/editor-copy"
import { test } from "./api-stack"
import { covers } from "./gesture"
import { dragSlide, openEditor, savedNode, selectedIds, serveOriginals, type Opened } from "./editor-deck"

test.use({ viewport: { width: 1600, height: 1000 } })

const pictureFile = join(process.cwd(), "tests/browser/fixtures/picture.png")

type Stack = Parameters<typeof savedNode>[0]

const picked = async (page: Page, stack: Stack, opened: Opened) => {
  const [id] = await selectedIds(page)
  if (id === undefined || id === null) return undefined
  return (await savedNode(stack, opened, id)) as { box: { x: number; y: number; w: number; h: number } } | undefined
}

test("Place image inserts a picture from a file, and an icon lands beside what is already there", async ({
  page,
  context,
  stack,
}) => {
  covers("actions", "undo")
  await serveOriginals(page, stack.originals)
  const opened = await openEditor(page, context, stack)
  const actions = page.getByRole("button", { name: editorCopy.actions, exact: true })

  await actions.click()
  const chooser = page.waitForEvent("filechooser")
  await page.getByRole("option", { name: editorCopy.placeImage, exact: true }).click()
  await (await chooser).setFiles(pictureFile)
  const picture = page.locator('[data-slide-box] [data-paint="image"]')
  await expect(picture).toHaveCount(1)
  await expect(page.locator("[data-actions-panel]")).toBeHidden()
  await page.keyboard.press("ControlOrMeta+z")
  await expect(picture).toHaveCount(0)

  await page.keyboard.press("r")
  await dragSlide(page, { x: 0, y: 0 }, { x: 1400, y: 1080 })
  await actions.click()
  await page.getByRole("combobox", { name: editorCopy.actionsSearch }).fill("rocket")
  await page.getByRole("option", { name: "rocket", exact: true }).click()
  await expect.poll(async () => (await picked(page, stack, opened))?.box.x).toBeGreaterThanOrEqual(1400)
})

test("an icon a person points at stays under the pointer when a logo result arrives late", async ({
  page,
  context,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    void page.route("**/logos/find", async (route) => {
      resolve()
      await new Promise<void>((done) => {
        release = done
      })
      await route.fallback()
    })
  })
  const actions = page.getByRole("button", { name: editorCopy.actions, exact: true })

  await page.keyboard.press("r")
  await dragSlide(page, { x: 0, y: 0 }, { x: 1400, y: 1080 })
  await actions.click()
  await page.getByRole("combobox", { name: editorCopy.actionsSearch }).fill("rocket")
  const icon = page.getByRole("option", { name: "rocket", exact: true })
  await held
  await icon.hover()
  const box = await icon.boundingBox()
  if (box === null) throw new Error("the rocket icon is not on screen")
  const pointer = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  await page.evaluate((at) => {
    const watch = new MutationObserver(() => {
      if (document.querySelector("[data-logo-option]") === null) return
      watch.disconnect()
      const under = document.elementFromPoint(at.x, at.y)?.closest("[data-icon]")?.getAttribute("data-icon")
      document.body.dataset.underPointer = under ?? "nothing"
    })
    watch.observe(document.body, { subtree: true, childList: true })
  }, pointer)
  release()
  await expect(page.locator("body")).toHaveAttribute("data-under-pointer", "lucide/rocket")
  await page.mouse.click(pointer.x, pointer.y)
  await expect.poll(async () => (await picked(page, stack, opened))?.box.x).toBeGreaterThanOrEqual(1400)
})

test("in a short window the actions popover keeps its search in view and stays on the toolbar", async ({
  page,
  context,
  stack,
}) => {
  await page.setViewportSize({ width: 900, height: 400 })
  await openEditor(page, context, stack)
  const actions = page.getByRole("button", { name: editorCopy.actions, exact: true })
  await actions.click()
  const search = page.getByRole("combobox", { name: editorCopy.actionsSearch })
  await expect(search).toBeInViewport({ ratio: 1 })
  const popup = page.locator("[data-slot='popover-content']")
  await expect
    .poll(async () => {
      const [shown, button] = await Promise.all([popup.boundingBox(), actions.boundingBox()])
      if (shown === null || button === null) return "missing"
      return shown.y >= 0 && shown.y + shown.height <= button.y ? "above the toolbar" : "off"
    })
    .toBe("above the toolbar")
})
