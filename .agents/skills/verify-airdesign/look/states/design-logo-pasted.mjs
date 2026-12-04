import { expect } from "@playwright/test"
import { slowPaint } from "../doom-deck.mjs"
import { designing, element, selectMany } from "../doom-design.mjs"

export const logoMarkup = `<svg width="480" height="200" viewBox="0 0 480 200" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M84 52L128 77.5V128.5L84 154L40 128.5V77.5L84 52Z" fill="#1D4ED8"/>
<path d="M84 52L128 77.5L84 103L40 77.5L84 52Z" fill="#60A5FA"/>
<path d="M84 103L128 77.5V128.5L84 154V103Z" fill="#1E3A8A"/>
<rect x="152" y="72" width="216" height="26" rx="6" fill="#0F172A"/>
<rect x="152" y="110" width="152" height="18" rx="5" fill="#475569"/>
<rect x="316" y="110" width="88" height="18" rx="5" fill="#94A3B8"/>
</svg>
`

export async function selectPicture(page) {
  const painted = page.locator("[data-slide-box] [data-node]").filter({ has: page.locator('[data-paint="image"]') })
  await expect(painted).toHaveCount(1, slowPaint)
  await expect
    .poll(() => painted.locator('[data-paint="image"]').evaluate((each) => getComputedStyle(each).backgroundImage))
    .toContain("blob:")
  await page.keyboard.press("Escape")
  await selectMany(page, [await painted.getAttribute("data-node")])
  await expect(page.locator("[data-design-element]")).toBeVisible()
}

async function drive(kit) {
  const { page } = kit
  await designing(kit)
  await page.evaluate((markup) => {
    const transfer = new DataTransfer()
    transfer.setData("text/plain", markup)
    document
      .querySelector("[data-editor-stage]")
      .dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: transfer }))
  }, logoMarkup)
  await selectPicture(page)
}

export default { name: "design-logo-pasted", design: element, drive }
