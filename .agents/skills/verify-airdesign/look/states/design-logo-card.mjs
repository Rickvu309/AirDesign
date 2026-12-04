import { expect } from "@playwright/test"
import { slowPaint, slidePoint } from "../doom-deck.mjs"
import { designing, element } from "../doom-design.mjs"
import { logoMarkup } from "./design-logo-pasted.mjs"

async function drive(kit) {
  const { page } = kit
  await designing(kit)
  const theme = page.getByRole("combobox", { name: /^Change theme/ })
  await theme.press("Enter")
  await page.keyboard.type("Midnight")
  await expect(page.getByRole("option", { name: "Midnight", exact: true })).toBeFocused(slowPaint)
  await page.keyboard.press("Enter")
  await expect(theme.getByText("Midnight", { exact: true })).toBeVisible(slowPaint)
  const point = await slidePoint(page, 960, 760)
  await page.evaluate(
    async ([markup, point]) => {
      const image = new Image()
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`
      await image.decode()
      const canvas = new OffscreenCanvas(480, 200)
      const context = canvas.getContext("2d")
      context.fillStyle = "white"
      context.fillRect(0, 0, 480, 200)
      context.drawImage(image, 0, 0, 480, 200)
      const jpeg = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.92 })
      const transfer = new DataTransfer()
      transfer.items.add(new File([jpeg], "logo.jpg", { type: "image/jpeg" }))
      document.querySelector("[data-editor-stage]").dispatchEvent(
        new DragEvent("drop", {
          bubbles: true,
          cancelable: true,
          dataTransfer: transfer,
          clientX: point.x,
          clientY: point.y,
        }),
      )
    },
    [logoMarkup, point],
  )
  await expect
    .poll(() =>
      page.locator('[data-slide-box] [data-paint="image"]').evaluate((each) => getComputedStyle(each).backgroundImage),
    )
    .toContain("blob:")
  await expect(page.locator("[data-selection-outline]")).toHaveCount(1)
}

export default { name: "design-logo-card", design: element, drive }
