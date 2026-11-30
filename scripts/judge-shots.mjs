import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"

import { packageBuild } from "./package-build.mjs"

const slideSize = { width: 1920, height: 1080 }

const picturesOn = (doom, fold, slide) =>
  doom
    .descendantsOf(fold, slide)
    .flatMap((node) => doom.propOf(node, "fills") ?? [])
    .filter((paint) => paint.kind === "image").length

const loaded = (box) =>
  Promise.all(
    [...box.querySelectorAll('[data-paint="image"]')].map((layer) => {
      const image = new Image()
      image.src = /url\("?(.*?)"?\)/.exec(getComputedStyle(layer).backgroundImage)?.[1] ?? ""
      return image.decode()
    }),
  ).then(() => new Promise((painted) => requestAnimationFrame(() => requestAnimationFrame(painted))))

const placing = ({ block, props, whole, companion }) =>
  [
    `const S = insert({ kind: "slide" })`,
    `const v = variables({})`,
    `const at = ${String(whole)} ? { x: 0, y: 0 } : { x: v["layout.margin.side"], y: v["layout.region.body.y"] }`,
    ...(companion === undefined
      ? [`insert({ ...${JSON.stringify(props)}, kind: "block", block: ${JSON.stringify(block)}, parent: S, box: at })`]
      : [
          `insert({ ...${JSON.stringify(companion.props)}, kind: "block", block: ${JSON.stringify(companion.block)}, parent: S, box: { ...at, h: ${String(companion.h)} } })`,
          `insert({ ...${JSON.stringify(props)}, kind: "block", block: ${JSON.stringify(block)}, parent: S })`,
        ]),
    "S",
  ].join("\n")

export default async function drive(kit) {
  const { signIn, page, note, expect, repo, post, doomRoutes } = kit
  const { blocks, format, styles, out } = JSON.parse(process.env.JUDGE_SHOTS)
  const { connectOutsideAgent } = await import(`${repo}/.agents/skills/verify-airdesign/journeys/aira-panel.mjs`)
  const doom = await packageBuild(repo, "@airdesign/doom")
  mkdirSync(out, { recursive: true })
  await page.setViewportSize({ width: 2600, height: 1500 })
  for (const style of styles) {
    const { cookie } = await signIn(`judge-${style}@example.com`)
    const call = await connectOutsideAgent(kit, cookie, "Claude Code")
    const { deck } = await call("execute", {
      script: `createDeck({ name: "Judge ${style}", style: "${style}", format: "${format}" })`,
    })
    const slides = []
    for (const placed of blocks) {
      const landed = await call("execute", { deck, script: placing(placed) })
      expect(landed.ok, `${placed.block} in ${style}: ${JSON.stringify(landed).slice(0, 500)}`).toBe(true)
      slides.push({ slide: landed.result, image: `${placed.block}-${style}.png` })
    }
    const opened = await post(doomRoutes.open, { deck }, cookie)
    const fold = doom.readFold(opened.json.fold)
    const order = doom.slidesOf(fold).map((slide) => slide.id)
    await page.goto(`/s/${deck}`)
    await page.locator(`[data-editor-ready="${deck}"]`).waitFor({ timeout: 60_000 })
    const canvas = page.locator("[data-canvas-stage]")
    const paint = canvas.locator("[data-slide-box] [data-slide-paint]")
    const thumbs = page.locator("[data-slide-thumb]")
    await expect(thumbs).toHaveCount(order.length, { timeout: 60_000 })
    for (const { slide, image } of slides) {
      await thumbs.nth(order.indexOf(slide)).click()
      await canvas.focus()
      await page.keyboard.press("Shift+Digit0")
      await page.mouse.move(5, 5)
      await expect(page.locator("[data-fonts-pending], [data-font-pending]")).toHaveCount(0, { timeout: 30_000 })
      await expect(paint.locator('[data-paint="image"]')).toHaveCount(picturesOn(doom, fold, slide), {
        timeout: 60_000,
      })
      await paint.evaluate(loaded)
      await expect(paint).toHaveCSS("width", `${slideSize.width}px`)
      const box = await paint.boundingBox()
      expect(
        box && [box.x % 1, box.y % 1, box.width, box.height],
        `${image}: slide paint must align to whole CSS pixels at its native size`,
      ).toEqual([0, 0, slideSize.width, slideSize.height])
      writeFileSync(path.join(out, image), await paint.screenshot({ scale: "css", animations: "disabled" }))
    }
    note(`${style}: deck ${deck}, ${String(slides.length)} blocks`)
  }
}
