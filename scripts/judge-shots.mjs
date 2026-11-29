import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"

import { packageBuild } from "./package-build.mjs"

const slideSize = { width: 1920, height: 1080 }

const placing = (block) =>
  [
    `const S = insert({ kind: "slide" })`,
    `const v = variables({})`,
    `insert({ kind: "block", block: ${JSON.stringify(block)}, parent: S, box: { x: v["layout.margin.side"], y: v["layout.region.body.y"] } })`,
    "S",
  ].join("\n")

export default async function drive(kit) {
  const { signIn, page, note, expect, repo, post, doomRoutes } = kit
  const { blocks, format, styles, out } = JSON.parse(process.env.JUDGE_SHOTS)
  const { connectOutsideAgent } = await import(`${repo}/.agents/skills/verify-airdesign/journeys/aira-panel.mjs`)
  const doom = await packageBuild(repo, "@airdesign/doom")
  mkdirSync(out, { recursive: true })
  const fitter = await page.context().newPage()
  await fitter.setViewportSize(slideSize)
  await page.setViewportSize({ width: 2400, height: 1500 })
  for (const style of styles) {
    const { cookie } = await signIn(`judge-${style}@example.com`)
    const call = await connectOutsideAgent(kit, cookie, "Claude Code")
    const { deck } = await call("execute", {
      script: `createDeck({ name: "Judge ${style}", style: "${style}", format: "${format}" })`,
    })
    const slides = []
    for (const block of blocks) {
      const landed = await call("execute", { deck, script: placing(block) })
      expect(landed.ok, `${block} in ${style}: ${JSON.stringify(landed).slice(0, 500)}`).toBe(true)
      slides.push({ slide: landed.result, image: `${block}-${style}.png` })
    }
    const opened = await post(doomRoutes.open, { deck }, cookie)
    const order = doom.slidesOf(doom.readFold(opened.json.fold)).map((slide) => slide.id)
    await page.goto(`/s/${deck}`)
    await page.locator(`[data-editor-ready="${deck}"]`).waitFor({ timeout: 60_000 })
    const thumbs = page.locator("[data-slide-thumb]")
    await expect(thumbs).toHaveCount(order.length, { timeout: 60_000 })
    for (const { slide, image } of slides) {
      await thumbs.nth(order.indexOf(slide)).click()
      await page.mouse.move(5, 5)
      await expect(page.locator("[data-fonts-pending], [data-font-pending]")).toHaveCount(0, { timeout: 30_000 })
      const shot = await page.locator("[data-slide-box]").first().screenshot()
      await fitter.setContent(
        `<body style="margin:0;overflow:hidden"><img style="display:block;width:${slideSize.width}px;height:${slideSize.height}px" src="data:image/png;base64,${shot.toString("base64")}"></body>`,
      )
      await fitter.evaluate(() => document.images[0].decode())
      writeFileSync(path.join(out, image), await fitter.screenshot({ scale: "css" }))
    }
    note(`${style}: deck ${deck}, ${String(slides.length)} blocks`)
  }
}
