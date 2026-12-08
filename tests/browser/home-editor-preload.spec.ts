import { expect, type Page } from "@playwright/test"
import { forward, test, type Stack } from "./api-stack"
import { openEditor } from "./editor-deck"

const editorChunk = /\/assets\/editor-[\w-]{8}\.js$/

async function freshTab(page: Page, stack: Stack): Promise<Page> {
  const fresh = await page
    .context()
    .browser()!
    .newContext({ viewport: { width: 1470, height: 923 } })
  await fresh.addCookies(await page.context().cookies())
  const tab = await fresh.newPage()
  await forward(tab, stack)
  return tab
}

test("Home asks for the editor only after its first deck card paints", async ({ page: editor, context, stack }) => {
  const opened = await openEditor(editor, context, stack)
  const page = await freshTab(editor, stack)
  await page.addInitScript(() => {
    new MutationObserver((_, observer) => {
      if (document.querySelector("article[data-deck] a") === null) return
      performance.mark("first-deck-card")
      observer.disconnect()
    }).observe(document, { childList: true, subtree: true })
  })
  await page.goto("/")
  await expect(page.locator(`article[data-deck="${opened.deck}"] a`)).toBeVisible()
  const order = () =>
    page.evaluate(() => {
      const card = performance.getEntriesByName("first-deck-card")[0]?.startTime ?? Infinity
      const editor = performance
        .getEntriesByType("resource")
        .filter((entry) => /\/assets\/editor-[\w-]{8}\.js$/.test(new URL(entry.name).pathname))
        .map((entry) => entry.startTime)
      return { card, editor }
    })
  await expect.poll(async () => (await order()).editor.length).toBeGreaterThan(0)
  const seen = await order()
  for (const asked of seen.editor) expect(asked).toBeGreaterThan(seen.card)
})

test("a deck clicked on Home before the editor preload starts still opens in the page", async ({
  page: editor,
  context,
  stack,
}) => {
  const opened = await openEditor(editor, context, stack)
  const page = await freshTab(editor, stack)
  await page.addInitScript(() => {
    Object.assign(window, { requestIdleCallback: () => 0, cancelIdleCallback: () => {} })
    Object.assign(window, { homeDocument: crypto.randomUUID() })
  })
  await page.goto("/")
  const home = await page.evaluate(() => (window as unknown as { homeDocument: string }).homeDocument)
  const card = page.locator(`article[data-deck="${opened.deck}"] a`)
  await expect(card).toBeVisible()
  const editorAsked = page.waitForRequest((request) => editorChunk.test(new URL(request.url()).pathname))
  await card.click()
  await editorAsked
  await expect(page.locator(`[data-editor-ready="${opened.deck}"]`)).toBeVisible()
  expect(new URL(page.url()).pathname).toBe(`/s/${opened.deck}`)
  expect(await page.evaluate(() => (window as unknown as { homeDocument?: string }).homeDocument)).toBe(home)
})

test("a deck clicked twice on Home while the editor loads opens once, so Back returns Home", async ({
  page: editor,
  context,
  stack,
}) => {
  const opened = await openEditor(editor, context, stack)
  const page = await freshTab(editor, stack)
  await page.addInitScript(() => {
    Object.assign(window, { requestIdleCallback: () => 0, cancelIdleCallback: () => {} })
  })
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route(
    (url) => editorChunk.test(url.pathname),
    async (route) => {
      await held
      await route.fallback()
    },
  )
  await page.goto("/")
  const card = page.locator(`article[data-deck="${opened.deck}"] a`)
  await expect(card).toBeVisible()
  const editorAsked = page.waitForRequest((request) => editorChunk.test(new URL(request.url()).pathname))
  await card.click()
  await editorAsked
  await card.click()
  release()
  await expect(page.locator(`[data-editor-ready="${opened.deck}"]`)).toBeVisible()
  await page.goBack()
  await expect(card).toBeVisible()
  expect(new URL(page.url()).pathname).toBe("/")
})
