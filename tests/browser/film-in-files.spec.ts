import { expect } from "@playwright/test"
import { test } from "./api-stack"
import { filmGrounds } from "./film-editor-art"
import { emptyFilm } from "./film-editor-page"

const [blue, green] = filmGrounds
const script = `
const one = insert({ kind: "shot", name: "Tides", beats: 12, ground: "${blue}" })
const asked = insert({ parent: one, kind: "text", name: "Asked", text: "When is low tide?", size: 170, weight: "Bold", box: { x: 160, y: 160, w: 1600, h: 220 } })
const card = insert({ parent: one, kind: "shape", shape: "rect", name: "Card", fill: "${green}", box: { x: 160, y: 460, w: 1600, h: 460 } })
const answer = insert({ parent: one, kind: "text", name: "Answer", text: "Today at 16:20", size: 200, weight: "Bold", color: "background", box: { x: 260, y: 570, w: 1400, h: 240 } })
const name = insert({ parent: one, kind: "text", name: "Name", text: "Latebird", size: 300, weight: "Bold", box: { x: 160, y: 380, w: 1600, h: 360 } })
animate({ target: card, at: 2, for: 1, from: { y: 700 } })
animate({ target: answer, at: 2, for: 1, from: { y: 700 } })
for (const each of [asked, card, answer]) animate({ target: each, at: 8, for: 1, to: { x: -2000 } })
animate({ target: name, at: 9, for: 1, from: { x: 2000 } })
`

test("a film in Files shows its fullest calm moment, not all its layers at once", async ({ page, context, stack }) => {
  await page.setViewportSize({ width: 960, height: 600 })
  const { deck, cookie } = await emptyFilm(page, context, stack)
  const made = await stack.toolBlocks("airdesign_execute", { deck, script }, cookie)
  expect(made[0]?.text).toContain('"ok":true')

  await page.goto("/all")
  const picture = page.locator(`article[data-deck="${deck}"] [data-deck-thumbnail] img`)
  await expect(picture).toBeVisible()
  const share = (x: number, y: number, w: number, h: number) =>
    picture.evaluate(
      async (image: HTMLImageElement, [left, top, wide, high]) => {
        await image.decode()
        const sheet = new OffscreenCanvas(480, 270)
        const pen = sheet.getContext("2d")!
        pen.drawImage(image, 0, 0, 480, 270)
        const { data } = pen.getImageData(left / 4, top / 4, wide / 4, high / 4)
        let dark = 0
        for (let at = 0; at < data.length; at += 4) if (data[at]! < 70) dark += 1
        return dark / (data.length / 4)
      },
      [x, y, w, h] as const,
    )
  expect(await share(160, 460, 80, 460)).toBeGreaterThan(0.95)
  const asked = await share(160, 160, 1400, 220)
  expect(asked).toBeGreaterThan(0.08)
  expect(asked).toBeLessThan(0.4)
  expect(await share(260, 940, 1400, 120)).toBe(0)
})
