import { expect, type Page } from "@playwright/test"
import { filmCopy } from "../../apps/web/src/copy/film-copy"
import { homeCopy } from "../../apps/web/src/copy/home-copy"
import { test } from "./api-stack"
import { openEditor } from "./editor-deck"

const told = /.{0,40}\b(?:videos?|films?|motion)\b.{0,40}/giu

async function saysNothing(page: Page, where: string) {
  const text = await page.evaluate(() => {
    const labels = [...document.querySelectorAll("[aria-label], [title], [placeholder]")].flatMap((each) =>
      ["aria-label", "title", "placeholder"].map((name) => each.getAttribute(name) ?? ""),
    )
    return [document.body.innerText, ...labels].join("\n")
  })
  expect(text.length, where).toBeGreaterThan(50)
  expect(text.match(told) ?? [], where).toEqual([])
}

test("an account that may not make videos reads no word of them", async ({ page, context, stack }) => {
  await openEditor(page, context, stack)
  await expect(page.locator("[data-aira-panel]")).toBeVisible()
  await saysNothing(page, "deck")
  await page.goto("/all")
  const add = page.getByRole("button", { name: homeCopy.newFile, exact: true })
  await add.click()
  await expect(page.getByRole("menuitem", { name: homeCopy.kinds.deck })).toBeVisible()
  await saysNothing(page, "/all")
  for (const path of [
    "/aira",
    "/recents",
    "/community",
    "/trash",
    "/settings/usage",
    "/settings/agents",
    "/settings/account",
  ]) {
    await page.goto(path)
    await page.waitForLoadState("networkidle")
    expect(new URL(page.url()).pathname, path).toBe(path)
    await saysNothing(page, path)
  }
  await page.goto("/s?product=motion")
  await page.locator("[data-editor-ready]").waitFor()
  await expect(page.locator("[data-film-clock]")).toHaveCount(0)
})

test("the account in the setting makes a video, until the door closes under an open tab", async ({
  page,
  context,
  stack,
}) => {
  const { cookie } = await openEditor(page, context, stack)
  const add = page.getByRole("button", { name: homeCopy.newFile, exact: true })
  const motion = page.getByRole("menuitem", { name: homeCopy.kinds.motion })
  const pressMotion = async () => {
    await add.click()
    await motion.click()
    await page.getByRole("menuitem", { name: homeCopy.autoSize }).click()
  }
  stack.videosFor(await stack.emailOf(cookie))
  await page.goto("/all")
  await pressMotion()
  await expect(page.getByRole("heading", { name: filmCopy.start.opening.title })).toBeVisible({ timeout: 15_000 })

  await page.goto("/all")
  await add.click()
  await expect(motion).toBeVisible()
  await page.keyboard.press("Escape")
  stack.videosFor()
  await pressMotion()
  await expect(page).not.toHaveURL(/\/s/)
  await add.click()
  await expect(page.getByRole("menuitem", { name: homeCopy.kinds.deck })).toBeVisible()
  await expect(motion).toHaveCount(0)
})
