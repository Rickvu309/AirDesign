import { expect, type Page } from "@playwright/test"
import { templateCopy } from "../../apps/web/src/copy/template-copy"

export const dialog = (page: Page) => page.getByRole("dialog")
export const shareButton = (page: Page) => page.getByRole("button", { name: templateCopy.share, exact: true })

export async function openExport(page: Page): Promise<void> {
  await shareButton(page).click()
  await dialog(page).getByRole("tab", { name: templateCopy.exportTab }).click()
  await expect(dialog(page)).toHaveAttribute("data-share-dialog", "export")
}

export async function recordPrints(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const titles: string[] = []
    Object.assign(window, { printTitles: titles })
    window.print = () => {
      titles.push(document.title)
    }
  })
}

export const printTitles = (page: Page) =>
  page.evaluate(() => (window as unknown as { printTitles: readonly string[] }).printTitles)
