import { expect } from "@playwright/test"
import { test } from "./api-stack"
import { accent, landNodes, openEditor, spot } from "./editor-deck"

test.use({ viewport: { width: 1600, height: 1000 } })

test.beforeEach(({ stack }) => stack.serverPaints(false))
test.afterEach(({ stack }) => stack.serverPaints(true))

test("a tab in the background answers a screenshot the server cannot paint without waiting to be seen", async ({
  page,
  context,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  await landNodes(stack, opened, [
    {
      id: "h:1",
      type: "shape",
      parent: opened.slide,
      props: { box: spot(160, 120, 1600, 200), fills: accent, geometry: { kind: "rect" } },
    },
  ])
  await expect(page.locator('[data-slide-box] [data-node="h:1"]')).toBeVisible()
  await page.evaluate(() => {
    const away = document.implementation.createHTMLDocument()
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => away.visibilityState })
    window.requestAnimationFrame = () => 0
    document.dispatchEvent(new Event("visibilitychange"))
  })
  const started = Date.now()
  const blocks = await stack.toolBlocks(
    "airdesign_execute",
    { deck: opened.deck, script: `screenshot({ target: "${opened.slide}" })` },
    opened.cookie,
  )
  expect(blocks.filter((block) => block.type === "image")).toHaveLength(1)
  expect(Date.now() - started).toBeLessThan(5_000)
})
