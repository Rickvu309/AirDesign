import { creditsCopy } from "../../apps/web/src/copy/credits-copy"
import { productCopy } from "../../apps/web/src/copy/product-copy"
import { undoCopy } from "../../apps/web/src/copy/undo-copy"
import { expect, type Page } from "@playwright/test"
import { test } from "./deck-test"

test("a normal deck name stays whole on the trash notice", async ({ page }) => {
  await page.setViewportSize({ width: 1470, height: 923 })
  await page.goto("/screens/s33-01-decks-trash-deck-moved-toast")
  const name = "Pricing Strategy Review"
  const notice = page.locator("[data-sonner-toast]")
  await expect(notice).toContainText(productCopy.moved)
  const deck = notice.locator("bdi")
  await expect(deck).toHaveText(name)
  const cut = await deck.evaluate((element) => {
    const style = getComputedStyle(element)
    const clamp = style.webkitLineClamp !== "none" && style.webkitLineClamp !== ""
    const tall = element.scrollHeight > element.clientHeight + 1
    const wide = element.scrollWidth > element.clientWidth + 1
    return { clamp, tall, wide, scrollHeight: element.scrollHeight, clientHeight: element.clientHeight }
  })
  expect(cut.clamp ? cut.tall : cut.wide).toBe(false)
  const action = notice.getByText(productCopy.moved, { exact: true })
  await expect(action).toBeVisible()
  const actionCut = await action.evaluate((element) => element.scrollWidth > element.clientWidth + 1)
  expect(actionCut).toBe(false)
})

test("the outcome stays above a long deck name on the same left edge", async ({ page }) => {
  await page.setViewportSize({ width: 1470, height: 923 })
  await page.goto("/screens/s33-01-decks-trash-deck-moved-toast")
  const notice = page.locator("[data-sonner-toast]")
  const deck = notice.locator("bdi")
  await deck.evaluate((element) => {
    element.textContent = "Quarterly pricing review for regional leads"
  })
  const phrase = notice.getByText(productCopy.moved, { exact: true })
  const [deckBox, phraseBox] = await Promise.all([deck.boundingBox(), phrase.boundingBox()])
  if (deckBox === null || phraseBox === null) throw new Error("Missing notice parts")
  expect(deckBox.y).toBeGreaterThan(phraseBox.y + phraseBox.height - 1)
  expect(Math.abs(phraseBox.x - deckBox.x)).toBeLessThanOrEqual(0.5)
})

for (const width of [320, 480, 735]) {
  test(`Trash Undo and pointer Close fit at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 })
    await page.goto("/screens/s33-01-decks-trash-deck-moved-toast")
    const close = page.getByRole("button", { name: productCopy.close, exact: true })
    await expect(close).toBeVisible()
    for (const control of [close, page.getByRole("button", { name: undoCopy.undo, exact: true })]) {
      const box = await control.boundingBox()
      if (box === null) throw new Error("Missing toast control")
      expect(box.height).toBeGreaterThanOrEqual(28)
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(width)
    }
    await close.click()
    await expect(page.getByRole("button", { name: undoCopy.undo, exact: true })).toHaveCount(0)
  })
}

test("an offline deck shows no notice", async ({ page }) => {
  await page.clock.install()
  await page.goto("/screens/s49-02-editor-errors-offline")
  await expect(page.locator("[data-save-status]")).toHaveText(productCopy.savedOffline)
  await page.clock.fastForward(15000)
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0)
})

test("Trash Undo and Close dismiss by touch on a phone", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 320, height: 700 }, hasTouch: true })
  try {
    const page = await context.newPage()
    await page.goto("/screens/s33-01-decks-trash-deck-moved-toast")
    await page.getByRole("button", { name: productCopy.close, exact: true }).tap()
    await expect(page.getByRole("button", { name: undoCopy.undo, exact: true })).toHaveCount(0)
  } finally {
    await context.close()
  }
})

const longName = "Quarterly Pricing Strategy Review for RegionalEnterpriseLeads2026"

async function failMoveToTrash(page: Page) {
  await page.setViewportSize({ width: 1470, height: 923 })
  await page.route("**/account/profile", (route) =>
    route.fulfill({ json: { ok: true, account: { email: "person@example.com", name: "Person", format: "wide" } } }),
  )
  await page.route("**/decks/list", (route) =>
    route.fulfill({
      json: {
        ok: true,
        account: { email: "person@example.com" },
        decks: [
          {
            deck: "deck-1",
            name: longName,
            edited: "2026-11-26T00:00:00.000Z",
            created: "2026-11-26T00:00:00.000Z",
            doom: { rev: 1 },
          },
        ],
        trash: [],
      },
    }),
  )
  await page.route("**/decks/trash", (route) => route.fulfill({ status: 500, json: { ok: false } }))

  await page.goto("/")
  await page.getByRole("button", { name: `${longName} actions` }).click()
  await page.getByRole("menuitem", { name: productCopy.moveToTrash }).click()
}

test("a failed move keeps its notice and focus on Try again when the window narrows to the phone layout", async ({
  page,
}) => {
  await failMoveToTrash(page)
  const retry = page.getByRole("button", { name: productCopy.payTryAgain, exact: true })
  await retry.focus()
  await page.setViewportSize({ width: 320, height: 700 })
  await expect(page.locator("[data-mobile-home]")).toBeVisible()
  await expect(retry).toBeFocused()
})

test("multiline errors keep Try again and Close inside one white card", async ({ page }) => {
  await failMoveToTrash(page)

  const notice = page.locator("[data-sonner-toast]")
  const text = notice.getByText(productCopy.moveFailed, { exact: true })
  const name = notice.locator("bdi")
  await expect(text).toBeVisible()
  await expect(name).toHaveText(longName)
  await expect(name).toHaveAttribute("title", longName)
  const close = notice.getByRole("button", { name: productCopy.close, exact: true })
  const retry = notice.getByRole("button", { name: productCopy.payTryAgain, exact: true })
  const metrics = await close.evaluate((button) => {
    const card = button.parentElement
    if (!card) throw new Error("Missing notification")
    const box = card.getBoundingClientRect()
    return {
      width: box.width,
      inset: box.right - button.getBoundingClientRect().right,
      background: getComputedStyle(card).backgroundColor,
    }
  })
  expect(metrics.background).toBe("rgb(255, 255, 255)")
  expect(metrics.inset).toBeGreaterThan(0)
  expect(metrics.width).toBeLessThanOrEqual(420)

  await page.setViewportSize({ width: 320, height: 700 })
  expect(
    await text.evaluate((label) => label.scrollWidth <= label.clientWidth && label.scrollHeight <= label.clientHeight),
  ).toBe(true)
  expect(await name.evaluate((label) => label.clientHeight <= parseFloat(getComputedStyle(label).lineHeight) * 2)).toBe(
    true,
  )
  for (const control of [close, retry]) {
    await expect(control).toBeInViewport({ ratio: 1 })
    const box = await control.boundingBox()
    if (box === null) throw new Error("Missing error toast control")
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(320)
  }
})

test("status toasts size to their words within a sensible maximum and stay centered over main", async ({ page }) => {
  const { creditsRoutes } = await import("../../packages/catalog/src/index.ts")
  await page.setViewportSize({ width: 1470, height: 923 })
  await page.route("**/account/profile", (route) =>
    route.fulfill({ json: { ok: true, account: { email: "person@example.com", name: "Person", format: "wide" } } }),
  )
  await page.route("**/aira/usage", (route) =>
    route.fulfill({
      json: {
        ok: true,
        account: { email: "person@example.com" },
        usage: { used: 1, allowed: 2, resets: "2026-11-30T00:00:00.000Z" },
      },
    }),
  )
  const credits = { cents: 500, autoReset: false, history: [] }
  await page.route(`**${creditsRoutes.read.path}`, (route) => route.fulfill({ json: { ok: true, credits } }))
  await page.route(`**${creditsRoutes.reset.path}`, (route) =>
    route.fulfill({ json: { ok: true, credits: { ...credits, cents: 0 } } }),
  )

  await page.goto("/settings/usage")
  await page.getByRole("button", { name: creditsCopy.reset, exact: true }).click()
  await page.getByRole("button", { name: creditsCopy.confirm, exact: true }).click()
  const toast = page.locator("[data-sonner-toast]")
  await expect(toast).toContainText(creditsCopy.done)

  const metrics = await page.evaluate((message) => {
    const main = document.querySelector("[data-decks-main]")
    const pill = [...document.querySelectorAll("[data-sonner-toast] div")].find(
      (node) => node.textContent === message && getComputedStyle(node).backgroundColor === "rgb(34, 34, 34)",
    )
    if (!main || !pill) throw new Error("Missing status toast pill")
    const range = document.createRange()
    range.selectNodeContents(pill)
    const textBox = range.getBoundingClientRect()
    const pillBox = pill.getBoundingClientRect()
    const mainBox = main.getBoundingClientRect()
    return {
      pillWidth: pillBox.width,
      leftPad: textBox.left - pillBox.left,
      rightPad: pillBox.right - textBox.right,
      centerDelta: Math.abs(pillBox.left + pillBox.width / 2 - (mainBox.left + mainBox.width / 2)),
    }
  }, creditsCopy.done)

  expect(metrics.pillWidth).toBeLessThan(280)
  expect(Math.abs(metrics.rightPad - metrics.leftPad)).toBeLessThanOrEqual(2)
  expect(metrics.centerDelta).toBeLessThanOrEqual(2)
})
