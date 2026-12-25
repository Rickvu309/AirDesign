import { randomBytes } from "node:crypto"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { devices, expect, type BrowserContext, type Page } from "@playwright/test"
import { editorCopy } from "../../apps/web/src/copy/editor-copy"
import { photoCopy, turnWords } from "../../apps/web/src/copy/photo-copy"
import { slideMenuCopy } from "../../apps/web/src/copy/slide-list-copy"
import { forward, signInBrowser, test, type Stack } from "./api-stack"
import { accent, clickSlide, landNodes, openEditor, savedNode, serveOriginals, slidePoint, spot } from "./editor-deck"

test.use({ viewport: { width: 1600, height: 1000 } })

const beach = join(process.cwd(), "tests/browser/fixtures/cliff-beach.jpg")
const lighthouse = join(process.cwd(), "tests/browser/fixtures/lighthouse-at-dusk.jpg")

type Fills = { readonly fills?: readonly { readonly asset?: string; readonly fit?: string }[] }

async function drop(page: Page, file: string, x: number) {
  const at = await slidePoint(page, x, 540)
  const pictures = page.locator('[data-slide-box] [data-node]:has([data-paint="image"])')
  const before = await pictures.count()
  await page.evaluate(
    ([bytes, at]) => {
      const transfer = new DataTransfer()
      transfer.items.add(new File([new Uint8Array(bytes)], "photo.jpg", { type: "image/jpeg" }))
      document.querySelector("[data-editor-stage]")!.dispatchEvent(
        new DragEvent("drop", {
          bubbles: true,
          cancelable: true,
          dataTransfer: transfer,
          clientX: at.x,
          clientY: at.y,
        }),
      )
    },
    [[...(await readFile(file)), ...randomBytes(8)], at] as const,
  )
  await expect(pictures).toHaveCount(before + 1)
  return (await pictures.last().getAttribute("data-node")) ?? ""
}

const tools = (page: Page) => page.locator("[data-photo-tools]")
const press = (page: Page, name: string) => tools(page).getByRole("button", { name, exact: true }).click()
const bar = (page: Page, name: string = photoCopy.bar) => page.getByRole("toolbar", { name, exact: true })
const edit = (page: Page, part: string) => page.locator(`[data-photo-edit="${part}"]`)

async function openPhoto(page: Page, context: BrowserContext, stack: Stack) {
  stack.photos.refuse(null)
  await serveOriginals(page, stack.originals)
  const opened = await openEditor(page, context, stack)
  const id = await drop(page, beach, 960)
  const asset = async () => ((await savedNode(stack, opened, id)) as Fills | undefined)?.fills?.at(-1)?.asset
  await expect.poll(asset).toMatch(/^[0-9a-f]{64}$/)
  await page.getByRole("button", { name: editorCopy.panelDesign, exact: true }).click()
  await clickSlide(page, 960, 540)
  await expect(bar(page)).toBeVisible()
  return { opened, id, asset, original: (await asset())! }
}

test("a cut-out waits with Cancel, lands as one undo step, and is never painted after the person moved on", async ({
  page,
  context,
  stack,
}) => {
  const { asset, original } = await openPhoto(page, context, stack)
  await expect(page.getByText(photoCopy.noEdits)).toBeVisible()

  stack.photos.hold()
  await press(page, photoCopy.cutOut)
  await expect(page.locator("[data-photo-waiting]")).toBeVisible()
  await clickSlide(page, 20, 1060)
  await expect(page.locator("[data-photo-waiting]")).toBeVisible()
  await press(page, photoCopy.cancel)
  await expect(page.locator("[data-photo-waiting]")).toHaveCount(0)
  stack.photos.release()
  await clickSlide(page, 960, 540)
  await expect(bar(page)).toBeVisible()
  expect(await asset()).toBe(original)

  await press(page, photoCopy.cutOut)
  await expect(edit(page, "cutOut")).toBeVisible()
  await expect.poll(asset).not.toBe(original)
  const cut = await asset()
  await expect(tools(page).getByRole("button", { name: photoCopy.cutOut, exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  )
  await expect(tools(page).getByRole("button", { name: photoCopy.erase, exact: true })).toHaveAttribute(
    "aria-disabled",
    "true",
  )
  await page.keyboard.press("ControlOrMeta+z")
  await expect.poll(asset).toBe(original)
  await page.keyboard.press("ControlOrMeta+Shift+z")
  await expect.poll(asset).toBe(cut)

  await press(page, photoCopy.original)
  await expect.poll(asset).toBe(original)
  await expect(page.getByText(photoCopy.noEdits)).toBeVisible()
})

test("undo while a photo waits stops it, and a photo deleted while it waits stays deleted", async ({
  page,
  context,
  stack,
}) => {
  const { opened, id, asset, original } = await openPhoto(page, context, stack)
  stack.photos.hold()
  const asked = stack.photos.asked()
  await press(page, photoCopy.cutOut)
  await expect.poll(() => stack.photos.asked()).toBe(asked + 1)
  await page.keyboard.press("ControlOrMeta+z")
  await expect(page.locator("[data-photo-waiting]")).toHaveCount(0)
  expect(await asset()).toBe(original)

  await press(page, photoCopy.cutOut)
  await expect(page.locator("[data-photo-waiting]")).toBeVisible()
  await clickSlide(page, 960, 540)
  await page.keyboard.press(slideMenuCopy.deleteKey)
  await expect(page.locator(`[data-slide-box] [data-node="${id}"]`)).toHaveCount(0)
  await expect(page.locator("[data-photo-waiting]")).toHaveCount(0)
  stack.photos.release()
  expect(((await savedNode(stack, opened, id)) as { parent?: unknown } | undefined)?.parent ?? null).toBeNull()
  await page.keyboard.press("ControlOrMeta+z")
  await expect.poll(asset).toBe(original)
})

test("light, look, crop with straighten and erase each land once, list in the panel, and come off one by one", async ({
  page,
  context,
  stack,
}) => {
  const { opened, id, asset, original } = await openPhoto(page, context, stack)
  await press(page, photoCopy.light)
  const light = page.getByRole("slider", { name: photoCopy.light })
  await expect(edit(page, "light")).toContainText(photoCopy.auto)
  await expect.poll(asset).not.toBe(original)
  const auto = await asset()
  await light.press("ArrowRight")
  await expect(edit(page, "light")).not.toContainText(photoCopy.auto)
  await expect.poll(asset).not.toBe(auto)
  await page.keyboard.press("ControlOrMeta+z")
  await expect.poll(asset).toBe(auto)
  await page.keyboard.press("Escape")
  await expect(bar(page)).toBeVisible()
  await expect(tools(page).getByRole("button", { name: photoCopy.light, exact: true })).toBeFocused()

  await press(page, photoCopy.crop)
  await expect(page.locator("[data-crop-handles]")).toBeVisible()
  await page.getByRole("slider", { name: photoCopy.straighten }).press("End")
  await expect(edit(page, "straighten")).toContainText(turnWords(15))
  await press(page, photoCopy.done)
  await expect(page.locator("[data-crop-handles]")).toHaveCount(0)
  await expect.poll(async () => ((await savedNode(stack, opened, id)) as Fills).fills?.at(-1)?.fit).toBe("crop")

  await press(page, photoCopy.erase)
  const area = page.locator("[data-photo-surface]")
  await expect(area).toBeVisible()
  const box = (await area.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5, { steps: 6 })
  await page.mouse.up()
  await press(page, photoCopy.erase)
  await expect(edit(page, "erase")).toBeVisible()
  await press(page, photoCopy.done)
  await expect(area).toHaveCount(0)

  await edit(page, "straighten").getByRole("button").click()
  await expect(edit(page, "straighten")).toHaveCount(0)
  await expect(edit(page, "light")).toBeVisible()
  await expect(edit(page, "erase")).toBeVisible()
  await page.locator("[data-photo-edits]").getByRole("button", { name: photoCopy.original, exact: true }).click()
  await expect.poll(asset).toBe(original)
})

test("Match look takes another photo of the deck, and Compare shows the original only while held", async ({
  page,
  context,
  stack,
}) => {
  const { opened } = await openPhoto(page, context, stack)
  await clickSlide(page, 20, 1060)
  const id = await drop(page, lighthouse, 960)
  const asset = async () => ((await savedNode(stack, opened, id)) as Fills).fills?.at(-1)?.asset
  await expect.poll(asset).toMatch(/^[0-9a-f]{64}$/)
  const original = await asset()
  await clickSlide(page, 960, 540)
  await expect(bar(page)).toBeVisible()
  await press(page, photoCopy.look)
  await bar(page, photoCopy.look).getByRole("group").getByRole("button").first().click()
  await expect(edit(page, "look")).toBeVisible()
  await expect.poll(asset).not.toBe(original)
  const matched = await asset()
  const compare = tools(page).getByRole("button", { name: photoCopy.compare })
  await compare.focus()
  await page.keyboard.down("Space")
  await expect(page.locator("[data-photo-original]")).toBeVisible()
  await page.keyboard.up("Space")
  await expect(page.locator("[data-photo-original]")).toHaveCount(0)
  expect(await asset()).toBe(matched)
})

test("a server that cannot cut out says so and leaves the photo as it was, and other layers have no bar", async ({
  page,
  context,
  stack,
}) => {
  const { opened, asset, original } = await openPhoto(page, context, stack)
  stack.photos.refuse("service")
  await press(page, photoCopy.cutOut)
  await expect(page.getByText(photoCopy.refused.service)).toBeVisible()
  await expect(page.locator("[data-photo-waiting]")).toHaveCount(0)
  expect(await asset()).toBe(original)
  await page.route("**/decks/photo", (route) => route.abort())
  await press(page, photoCopy.light)
  await expect(page.getByText(photoCopy.refused.offline)).toBeVisible()
  expect(await asset()).toBe(original)
  await page.keyboard.press("Escape")
  await landNodes(stack, opened, [
    {
      id: "t:1",
      type: "shape",
      parent: opened.slide,
      props: { box: spot(20, 900, 160, 160), geometry: { kind: "preset", name: "rect" }, fills: accent },
    },
  ])
  await clickSlide(page, 100, 980)
  await expect(page.locator('[data-selection-outline="t:1"]')).toBeVisible()
  await expect(bar(page)).toHaveCount(0)
})

test("on a phone a tap picks the photo, and the same edits run from the bar", async ({
  page,
  context,
  stack,
  browser,
}) => {
  const { opened, asset, original } = await openPhoto(page, context, stack)
  const phone = await browser.newContext({ ...devices["iPhone 13"], baseURL: new URL(page.url()).origin })
  await signInBrowser(phone, opened.cookie)
  const small = await phone.newPage()
  await forward(small, stack)
  await serveOriginals(small, stack.originals)
  await small.goto(`/s/${opened.deck}`)
  const slide = small.locator("[data-phone-slide] [data-view-slide]")
  await expect(slide.locator('[data-paint="image"]')).toBeVisible()
  await slide.tap()
  await expect(bar(small)).toBeVisible()
  await press(small, photoCopy.cutOut)
  await expect.poll(asset).not.toBe(original)
  await press(small, photoCopy.originalShort)
  await expect.poll(asset).toBe(original)
  await press(small, photoCopy.straighten)
  await small.getByRole("slider", { name: photoCopy.straighten }).press("Home")
  await expect.poll(asset).not.toBe(original)
  await press(small, photoCopy.done)
  await slide.tap({ position: { x: 4, y: 4 } })
  await phone.close()
})
