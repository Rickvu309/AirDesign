import { randomBytes } from "node:crypto"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { devices, expect, type BrowserContext, type Page } from "@playwright/test"
import { deckViewCopy } from "../../apps/web/src/copy/deck-view-copy"
import { editorCopy } from "../../apps/web/src/copy/editor-copy"
import { photoCopy, turnWords } from "../../apps/web/src/copy/photo-copy"
import { shortcutCopy } from "../../apps/web/src/copy/shortcut-copy"
import { slideMenuCopy } from "../../apps/web/src/copy/slide-list-copy"
import { forward, signInBrowser, test, type Stack } from "./api-stack"
import { accent, clickSlide, landNodes, openEditor, savedNode, serveOriginals, slidePoint, spot } from "./editor-deck"

const routes = () => import("../../packages/catalog/src/index.ts")

test.use({ viewport: { width: 1600, height: 1000 } })

const beach = join(process.cwd(), "tests/browser/fixtures/cliff-beach.jpg")
const lighthouse = join(process.cwd(), "tests/browser/fixtures/lighthouse-at-dusk.jpg")

type Fills = { readonly fills?: readonly { readonly asset?: string; readonly fit?: string }[] }

async function drop(page: Page, file: string, x: number) {
  return dropBytes(page, [...(await readFile(file)), ...randomBytes(8)], "image/jpeg", x)
}

async function dropBytes(page: Page, bytes: readonly number[], type: string, x: number) {
  const at = await slidePoint(page, x, 540)
  const pictures = page.locator('[data-slide-box] [data-node]:has([data-paint="image"])')
  const before = await pictures.count()
  await page.evaluate(
    ([bytes, type, at]) => {
      const transfer = new DataTransfer()
      transfer.items.add(new File([new Uint8Array(bytes)], "picture", { type }))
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
    [bytes, type, at] as const,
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
  const { deckRoutes } = await routes()
  const { json: late } = await stack.post(
    deckRoutes.photo.path,
    { deck: opened.deck, sha256: original, recipe: { cutOut: {} } },
    opened.cookie,
  )
  expect(late.ok).toBe(true)
  expect(late.asset).not.toBe(original)
  await expect(page.locator(`[data-slide-box] [data-node="${id}"]`)).toHaveCount(0)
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
  const asset = async () => ((await savedNode(stack, opened, id)) as Fills | undefined)?.fills?.at(-1)?.asset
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
  await page.keyboard.down(shortcutCopy.keyNames.Space)
  await expect(page.locator("[data-photo-original]")).toBeVisible()
  await page.keyboard.up(shortcutCopy.keyNames.Space)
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

test("a drawing from another device, an icon, and a person who can only view get no bar", async ({
  page,
  context,
  stack,
  browser,
}) => {
  const { opened, id } = await openPhoto(page, context, stack)
  await landNodes(stack, opened, [
    {
      id: "t:1",
      type: "shape",
      parent: opened.slide,
      props: { box: spot(20, 900, 160, 160), geometry: { kind: "icon", name: "aws/lambda" }, fills: accent },
    },
  ])
  await clickSlide(page, 100, 980)
  await expect(page.locator('[data-selection-outline="t:1"]')).toBeVisible()
  await expect(bar(page)).toHaveCount(0)
  const mark = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200"/></svg>'
  const drawing = await dropBytes(page, [...new TextEncoder().encode(mark)], "image/svg+xml", 300)
  await expect
    .poll(async () => ((await savedNode(stack, opened, drawing)) as Fills | undefined)?.fills?.at(-1)?.asset)
    .toMatch(/^[0-9a-f]{64}$/)

  const elsewhere = await browser.newContext({ baseURL: new URL(page.url()).origin })
  await signInBrowser(elsewhere, opened.cookie)
  const other = await elsewhere.newPage()
  await forward(other, stack)
  await serveOriginals(other, stack.originals)
  await other.goto(`/s/${opened.deck}`)
  await expect(other.locator('[data-slide-box] [data-paint="image"]')).toHaveCount(2)
  await clickSlide(other, 960, 540)
  await expect(bar(other)).toBeVisible()
  await clickSlide(other, 300, 540)
  await expect(other.locator(`[data-selection-outline="${drawing}"]`)).toBeVisible()
  await expect(bar(other)).toHaveCount(0)
  await elsewhere.close()

  const phone = await browser.newContext({ ...devices["iPhone 13"], baseURL: new URL(page.url()).origin })
  await signInBrowser(phone, opened.cookie)
  const small = await phone.newPage()
  await forward(small, stack)
  await serveOriginals(small, stack.originals)
  await small.goto(`/s/${opened.deck}`)
  await expect(small.locator('[data-phone-slide] [data-paint="image"]')).toHaveCount(2)
  const nameOf = async (node: string) => ((await savedNode(stack, opened, node)) as { name?: string }).name
  const pick = async (at: number, node: string) =>
    small.getByRole("button", { name: deckViewCopy.editPhoto(at, await nameOf(node)), exact: true })
  await expect(await pick(1, id)).toHaveCount(1)
  await expect(await pick(2, drawing)).toHaveCount(0)
  await phone.close()

  const { shareRoutes } = await routes()
  await stack.post(shareRoutes.link.path, { deck: opened.deck, access: "everyone", role: "can-view" }, opened.cookie)
  const visitor = await browser.newContext({ baseURL: new URL(page.url()).origin })
  const seen = await visitor.newPage()
  await forward(seen, stack)
  await serveOriginals(seen, stack.originals)
  await seen.goto(`/s/${opened.deck}`)
  const photo = seen.locator('[data-paint="image"]').first()
  await expect(photo).toBeVisible()
  const place = (await photo.boundingBox())!
  await seen.mouse.click(place.x + place.width / 2, place.y + place.height / 2)
  await expect(tools(seen)).toHaveCount(0)
  await visitor.close()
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
