import { expect } from "@playwright/test"
import { presentCopy } from "../../apps/web/src/copy/present-copy"
import { slideListCopy } from "../../apps/web/src/copy/slide-list-copy"
import { forward, test } from "./api-stack"
import { openEditor, savedSlides } from "./editor-deck"

test.use({ viewport: { width: 1600, height: 1000 } })

const catalog = () => import("../../packages/catalog/src/index.ts")

test("the owner copies a present link from the Present menu and a signed-out visitor plays it to slide 2", async ({
  page,
  context,
  stack,
  browser,
  baseURL,
}) => {
  const { sessionCookieName, shareRoutes } = await catalog()
  const opened = await openEditor(page, context, stack)
  await page.getByRole("button", { name: slideListCopy.addSlide }).click()
  await expect.poll(async () => (await savedSlides(stack, opened)).length).toBe(2)

  await page.locator("[data-present-options]").click()
  const copy = page.getByRole("menuitem", { name: presentCopy.copyLink })
  await expect(copy).toContainText(presentCopy.copyHint)
  await expect(page.getByRole("menuitem", { name: presentCopy.linkOff })).toHaveCount(0)
  await copy.click()
  await expect(page.getByRole("menuitem", { name: presentCopy.copied })).toBeVisible()
  await expect(page.getByRole("menuitem", { name: presentCopy.linkOff })).toBeVisible()
  const token = (await stack.post(shareRoutes.people.path, { deck: opened.deck }, opened.cookie)).json.present
  expect(token).toMatch(/^[\w-]{22}$/)

  const stranger = await browser.newContext({
    ...(baseURL === undefined ? {} : { baseURL }),
    viewport: { width: 1280, height: 800 },
  })
  try {
    expect((await stranger.cookies()).map((cookie) => cookie.name)).not.toContain(sessionCookieName)
    const watcher = await stranger.newPage()
    await forward(watcher, stack)
    await watcher.goto(`/p/${String(token)}`)
    await expect(watcher.locator('[data-present-page="stage"]')).toBeVisible()
    await expect(watcher).toHaveTitle(/.+/)
    await watcher.locator("[data-present-play]").click()
    const shown = watcher.locator("[data-present-show] [data-present-slide]")
    await expect(shown).toHaveAttribute("data-present-slide", "1")
    await watcher.keyboard.press("ArrowRight")
    await expect(shown).toHaveAttribute("data-present-slide", "2")
    await watcher.keyboard.press("Escape")
    await expect(watcher.locator("[data-present-play]")).toHaveText(presentCopy.playAgain)
    await expect(watcher).toHaveURL(new RegExp(`/p/${String(token)}$`))
  } finally {
    await stranger.close()
  }
})
