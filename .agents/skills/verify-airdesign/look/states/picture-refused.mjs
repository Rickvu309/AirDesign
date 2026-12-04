import { readFile } from "node:fs/promises"
import path from "node:path"
import { expect } from "@playwright/test"
import { editor } from "../editor-screen.mjs"
import { openDoomDeck, slidePoint } from "../doom-deck.mjs"

async function drive(kit) {
  const { page } = kit
  await openDoomDeck(kit)
  await page.route(`**${kit.deckRoutes.mediaUpload.path}`, (route) =>
    route.fulfill({ json: { ok: false, refusal: "limit" } }),
  )
  const answered = page.waitForResponse((response) => response.url().endsWith(kit.deckRoutes.mediaUpload.path))
  const bytes = [...(await readFile(path.join(kit.repo, "tests/browser/fixtures/picture.png")))]
  const at = await slidePoint(page, 1300, 540)
  await page.evaluate(
    ([bytes, at]) => {
      const transfer = new DataTransfer()
      transfer.items.add(new File([new Uint8Array(bytes)], "picture.png", { type: "image/png" }))
      document.querySelector("[data-editor-stage]").dispatchEvent(
        new DragEvent("drop", {
          bubbles: true,
          cancelable: true,
          dataTransfer: transfer,
          clientX: at.x,
          clientY: at.y,
        }),
      )
    },
    [bytes, at],
  )
  await expect(page.locator('[data-slide-box] [data-paint="image"]')).toHaveCount(1)
  await answered
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
}

export default { name: "picture-refused", design: editor, drive }
