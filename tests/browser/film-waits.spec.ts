import { expect, type Page, type Route } from "@playwright/test"
import { filmCopy } from "../../apps/web/src/copy/film-copy.ts"
import { test } from "./api-stack"
import { filmGrounds } from "./film-editor-art"
import { emptyFilm, opened } from "./film-editor-page"

const words = filmCopy.export
const [family] = ["Lora"] as const
const script = `const one = insert({ kind: "shot", name: "Only", beats: 1, ground: "${filmGrounds[0]}" })
insert({ parent: one, kind: "text", name: "Said", text: "Hello", font: "${family}", size: 300, box: { x: 160, y: 120, w: 1200, h: 360 } })`

type Kit = { readonly page: Page } & Pick<Parameters<Parameters<typeof test>[2]>[0], "context" | "stack">

async function filmWith({ page, context, stack }: Kit) {
  await page.setViewportSize({ width: 960, height: 600 })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  await stack.toolBlocks("airdesign_execute", { deck, script }, cookie)
  return `/s/${deck}`
}

const shades = (shown: Element) => {
  const pen = new OffscreenCanvas(480, 270).getContext("2d")!
  pen.drawImage(shown as HTMLCanvasElement | HTMLImageElement, 0, 0, 480, 270)
  const { data } = pen.getImageData(0, 0, 480, 270)
  return new Set(Array.from({ length: data.length / 4 }, (_, at) => data[at * 4])).size
}

async function heldBack(page: Page, which: Parameters<Page["route"]>[0]) {
  const waiting: Route[] = []
  let isOpen = false
  await page.route(which, async (route) => {
    if (isOpen) await route.continue()
    else waiting.push(route)
  })
  return {
    asked: () => waiting.length,
    letGo: async () => {
      isOpen = true
      await Promise.all(waiting.map(async (route) => route.continue()))
    },
  }
}

const pictures = (page: Page) => () =>
  page.evaluate(async () => {
    const held = await (await navigator.storage.getDirectory()).getDirectoryHandle("airdesign-films", { create: true })
    let count = 0
    for await (const name of held.keys()) if (name.startsWith("picture-")) count++
    return count
  })

const ofFamily = (url: URL) => url.pathname.startsWith("/fonts/") && url.searchParams.get("family") === family
const first = (page: Page) => page.locator("[data-film-first]")

test("a video opens with its first picture, and keeps it until a missing typeface has come", async ({
  page,
  context,
  stack,
}) => {
  const address = await filmWith({ page, context, stack })
  await page.goto(address)
  await opened(page)
  await expect.poll(pictures(page)).toBe(1)
  const typeface = await heldBack(page, ofFamily)
  await page.reload()
  await expect(first(page)).toBeVisible()
  await expect(page.getByText(filmCopy.loadingTypeface([family]))).toBeVisible()
  await expect(first(page)).toBeVisible()
  await typeface.letGo()
  await expect(page.getByText(filmCopy.loadingTypeface([family]))).toBeHidden()
  await expect(first(page)).toBeHidden()
})

test("the first picture keeps the words somebody was typing in, and leaves when it is touched", async ({
  page,
  context,
  stack,
}) => {
  const address = await filmWith({ page, context, stack })
  await page.goto(address)
  await opened(page)
  const stage = page.locator("[data-film-stage]")
  const onWords = async () => {
    const box = (await stage.boundingBox())!
    return { x: box.x + box.width * 0.2, y: box.y + box.height * 0.28 }
  }
  const at = await onWords()
  await page.mouse.dblclick(at.x, at.y)
  await expect(page.locator("[data-text-editor]")).toBeVisible()
  await expect.poll(pictures(page)).toBe(1)
  await heldBack(page, ofFamily)
  await page.reload()
  await expect(first(page)).toBeVisible()
  expect(await first(page).evaluate(shades)).toBeGreaterThan(20)
  await opened(page)
  await expect(first(page)).toBeVisible()
  await page.mouse.click(at.x, at.y)
  await expect(first(page)).toBeHidden()
})

test("a video opens with its words when the list of typefaces never answers", async ({ page, context, stack }) => {
  const address = await filmWith({ page, context, stack })
  const list = await heldBack(page, /\/assets\/catalog-/)
  await page.goto(address)
  await opened(page)
  expect(list.asked()).toBe(1)
  await expect.poll(() => page.locator("[data-film-stage]").evaluate(shades)).toBeGreaterThan(20)
})

test("an export waits for a typeface that is still on its way", async ({ page, context, stack }) => {
  const address = await filmWith({ page, context, stack })
  const typeface = await heldBack(page, ofFamily)
  await page.goto(address)
  await opened(page)
  await page.getByRole("button", { name: words.action }).click()
  await page.getByRole("radio", { name: words.sizes[720] }).click()
  const video = page.waitForEvent("download")
  const panel = page.getByRole("dialog", { name: words.title })
  for (let turn = 0; turn < 2; turn++) {
    await page.getByRole("button", { name: words.make }).click()
    await expect(panel.getByText(filmCopy.loadingTypeface([family]))).toBeVisible()
    await expect(panel.getByText(words.percent(0))).toBeHidden()
    if (turn === 0) await page.getByRole("button", { name: words.stop }).click()
  }
  await typeface.letGo()
  await video
  await expect(panel.getByText(words.made)).toBeVisible()
  await expect(panel.getByText(filmCopy.lostTypeface([family]))).toBeHidden()
})

test("Stop, then Make again goes on with the sound encoder that is already loading", async ({
  page,
  context,
  stack,
}) => {
  const address = await filmWith({ page, context, stack })
  await page.goto(address)
  await opened(page)
  const encoder = await heldBack(page, /aac-encoder/)
  await page.getByRole("button", { name: words.action }).click()
  await page.getByRole("radio", { name: words.sizes[720] }).click()
  const video = page.waitForEvent("download")
  for (let turn = 0; turn < 2; turn++) {
    await page.getByRole("button", { name: words.make }).click()
    await expect(page.getByText(words.soundComes)).toBeVisible()
    if (turn === 0) await page.getByRole("button", { name: words.stop }).click()
  }
  expect(encoder.asked()).toBe(1)
  await encoder.letGo()
  await video
  await expect(page.getByRole("dialog", { name: words.title }).getByText(words.made)).toBeVisible()
})
