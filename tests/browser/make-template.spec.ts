import { expect, type Page } from "@playwright/test"
import { editorCopy } from "../../apps/web/src/copy/editor-copy"
import { exportCopy } from "../../apps/web/src/copy/export-copy"
import { slideViewCopy } from "../../apps/web/src/copy/slide-view-copy"
import { templateCopy } from "../../apps/web/src/copy/template-copy"
import { signInBrowser, test, type Stack } from "./api-stack"
import { openEditor, type Opened } from "./editor-deck"
import { dialog, openExport, printTitles, recordPrints } from "./export-pdf-controls"

const notice = (page: Page) => page.locator("[data-post-export-nudge]")

async function exportPdf(page: Page): Promise<void> {
  const prints = (await printTitles(page)).length + 1
  await openExport(page)
  await dialog(page).getByRole("button", { name: exportCopy.action }).press("Enter")
  await expect.poll(async () => (await printTitles(page)).length).toBe(prints)
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")))
}

async function landedInTemplate(page: Page, stack: Stack, opened: Opened): Promise<void> {
  const { templateRoutes } = await import("../../packages/catalog/src/index.ts")
  await page.waitForURL((url) => url.pathname.startsWith("/s/") && url.pathname !== `/s/${opened.deck}`)
  await page.locator("[data-editor-ready]").waitFor()
  await expect(page.locator('[data-template-badge="restricted"]')).toContainText(templateCopy.templateStatus.restricted)
  await expect(notice(page)).toHaveCount(0)
  const deck = new URL(page.url()).pathname.slice("/s/".length)
  const found = await stack.post(templateRoutes.ofDeck.path, { deck }, opened.cookie)
  expect(found.json).toMatchObject({ ok: true, template: { visibility: "restricted", rev: 1, mine: true } })
}

test("after each PDF export, the notice offers Make template and opens a private template marked by its pill", async ({
  page,
  context,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await recordPrints(page)
  const opened = await openEditor(page, context, stack)
  await expect(notice(page)).toHaveCount(0)
  await exportPdf(page)
  await expect(notice(page)).toBeVisible()
  await expect(notice(page)).toContainText(templateCopy.exportedShort)
  await expect(notice(page)).toContainText(templateCopy.exportedNudgeHeadline)
  await notice(page).getByRole("button", { name: templateCopy.dismiss }).click()
  await expect(notice(page)).toHaveCount(0)
  await exportPdf(page)
  await notice(page).getByRole("button", { name: templateCopy.makeTemplate }).click()
  await landedInTemplate(page, stack, opened)
  await exportPdf(page)
  await expect(notice(page)).toHaveCount(0)
})

test("the deck menu makes a template, and a template deck does not offer it again", async ({
  page,
  context,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  const menu = page.locator("[data-editor-sidebar]").getByRole("button", { name: / actions$/ })
  await menu.click()
  await page.getByRole("menuitem", { name: templateCopy.makeTemplate }).click()
  await landedInTemplate(page, stack, opened)
  await menu.click()
  await expect(page.getByRole("menuitem").first()).toBeVisible()
  await expect(page.getByRole("menuitem", { name: templateCopy.makeTemplate })).toHaveCount(0)
})

test("someone the deck is shared with can edit it but is not offered Make template", async ({
  page,
  context,
  stack,
}) => {
  const { shareRoutes } = await import("../../packages/catalog/src/index.ts")
  await recordPrints(page)
  const opened = await openEditor(page, context, stack)
  const editor = await stack.signIn()
  const email = await stack.emailOf(editor)
  const shared = await stack.post(shareRoutes.share.path, { deck: opened.deck, email, role: "can-edit" }, opened.cookie)
  expect(shared.json.ok).toBe(true)
  await context.clearCookies()
  await signInBrowser(context, editor)
  await page.goto(`/s/${opened.deck}`)
  await page.locator("[data-editor-ready]").waitFor()
  await page
    .locator("[data-editor-sidebar]")
    .getByRole("button", { name: / actions$/ })
    .click()
  await expect(page.getByRole("menuitem").first()).toBeVisible()
  await expect(page.getByRole("menuitem", { name: templateCopy.makeTemplate })).toHaveCount(0)
  await page.keyboard.press("Escape")
  await exportPdf(page)
  await expect(notice(page)).toHaveCount(0)
})

test("a template's pill sits on the head controls' line with the panel open, hidden and in grid view", async ({
  page,
  context,
  stack,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const opened = await openEditor(page, context, stack)
  const menu = page.locator("[data-editor-sidebar]").getByRole("button", { name: / actions$/ })
  await menu.click()
  await page.getByRole("menuitem", { name: templateCopy.makeTemplate }).click()
  await landedInTemplate(page, stack, opened)
  const middle = async (shown: ReturnType<Page["locator"]>) => {
    const box = await shown.boundingBox()
    return box === null ? null : Math.round(box.y + box.height / 2)
  }
  const share = page.getByRole("button", { name: templateCopy.share, exact: true }).locator("visible=true")
  const pill = page.locator("[data-template-badge]")
  const onLine = async () => {
    await expect(pill).toBeVisible()
    await expect
      .poll(async () => {
        const [badge, button] = [await middle(pill), await middle(share)]
        return badge === null || button === null ? null : badge - button
      })
      .toBe(0)
  }
  const panel = (open: boolean) =>
    page
      .getByRole("button", { name: editorCopy.sidePanel })
      .locator("visible=true")
      .first()
      .evaluate((toggle, want) => {
        if ((toggle.getAttribute("aria-expanded") === "true") !== want) (toggle as HTMLElement).click()
      }, open)
  await panel(true)
  await onLine()
  await panel(false)
  await onLine()
  await page.getByRole("button", { name: slideViewCopy.deck.gridView }).first().click()
  await page.locator("[data-editor-grid]").waitFor()
  await panel(false)
  await onLine()
  await panel(true)
  await onLine()
})
