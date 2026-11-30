import { expect } from "@playwright/test"
import { PNG } from "pngjs"
import { test } from "./api-stack"
import { landNodes, openEditor, spot } from "./editor-deck"

const inkedFrom = 60
const channelSpread = 0.15

function fringedShare(shot: Buffer, ink: readonly number[]): { readonly inked: number; readonly fringed: number } {
  const png = PNG.sync.read(shot)
  const room = ink.map((channel) => 255 - channel)
  let inked = 0
  let fringed = 0
  for (let at = 0; at < png.data.length; at += 4) {
    const dark = [0, 1, 2].map((channel) => 255 - (png.data[at + channel] ?? 255))
    if (dark.reduce((sum, each) => sum + each, 0) < inkedFrom) continue
    inked += 1
    const cover = dark.map((each, channel) => each / (room[channel] ?? 1))
    if (Math.max(...cover) - Math.min(...cover) > channelSpread) fringed += 1
  }
  return { inked, fringed }
}

test("a filmstrip thumbnail draws slide text only in shades of the text's own color", async ({
  page,
  context,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  await landNodes(stack, opened, [
    {
      id: "t:1",
      type: "shape",
      parent: opened.slide,
      props: {
        box: spot(200, 600, 1400, 60),
        text: {
          chars: "Field service today and field service, target 2028",
          spans: [],
          paras: [{}],
          style: "body",
          resize: "height",
          alignV: "top",
        },
      },
    },
  ])
  const thumbText = page.locator('[data-slide-thumb] [data-node="t:1"]')
  await expect(thumbText.locator("[data-run]")).toBeAttached()
  await expect(page.locator("[data-slide-thumb] [data-fonts-pending]")).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
  const color = await thumbText.locator("[data-run]").evaluate((run) => getComputedStyle(run).color)
  const ink = (color.match(/\d+/g) ?? []).map(Number)

  const drawn = fringedShare(await thumbText.screenshot(), ink)
  expect(drawn.inked).toBeGreaterThan(50)
  expect(drawn.fringed / drawn.inked, JSON.stringify({ color, ...drawn })).toBeLessThan(0.02)
})
