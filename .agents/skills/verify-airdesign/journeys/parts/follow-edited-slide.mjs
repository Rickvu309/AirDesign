import { createRequire } from "node:module"
import path from "node:path"

const { zoomCopy } = createRequire(import.meta.url)("../../../../../apps/web/src/copy/product-copy.ts")

function freezeArrival(surface) {
  return surface.evaluate((surface) => {
    const observer = new MutationObserver(() => {
      if (surface.querySelector("[data-view-arrival] svg") === null) return
      observer.disconnect()
      for (const animation of surface.getAnimations({ subtree: true })) {
        if (!(animation instanceof CSSAnimation || animation instanceof CSSTransition)) {
          animation.pause()
          animation.currentTime = 570
        }
      }
    })
    observer.observe(surface, { childList: true, subtree: true })
  })
}

export async function followEditedSlide({ kit, deck, first, cookie, view, execute, tell, ask, unfaulted }) {
  const { expect, capture, note, page } = kit
  const three = await execute({
    deck,
    script: `
      const second = insert({ kind: "slide", after: ${JSON.stringify(first)} })
      insert({ parent: second, kind: "text", textStyle: "title", text: "Where we went" })
      insert({ kind: "slide", after: second })
    `,
  })
  const third = three.structuredContent.result
  const editThird = {
    deck,
    script: `
      const title = insert({ parent: ${JSON.stringify(third)}, kind: "text", textStyle: "title", text: "Where we go next", box: { x: 120, y: 240, w: 1580, h: 210 } })
      const icon = insert({ parent: ${JSON.stringify(third)}, kind: "icon", icon: "rocket", box: { x: 120, y: 530, w: 240, h: 240 } });
      ({ title, icon })
    `,
  }
  await tell("view", "ui/notifications/tool-input", { arguments: editThird })
  const edited = await execute(editThird)
  expect(edited.structuredContent).not.toHaveProperty("screenshots")
  const { title: layer, icon } = edited.structuredContent.result
  const saved = await kit.post(kit.doomRoutes.open, { deck }, cookie)
  expect(saved.json.fold.nodes[layer].text.chars).toBe("Where we go next")
  const tile = view.locator(`[data-view-tile="${third}"]`)
  const art = view.locator(`[data-view-paint="${third}"]`)
  await unfaulted(expect(art.locator(`[data-node="${layer}"]`)).toBeVisible())
  await expect(tile).not.toHaveAttribute("aria-current", "true")
  await tell("view", "ui/notifications/tool-result", edited)
  await ask("view", "ping", {})
  await expect(view.locator("[data-view-tile]").nth(2)).toHaveAttribute("data-view-tile", third)
  await unfaulted(expect(tile).toHaveAttribute("aria-current", "true"))
  const settled = await capture("chat-view-edited-slide")
  const gridIcon = art.locator(`[data-node="${icon}"] svg`)
  await unfaulted(expect(gridIcon).toHaveCSS("width", "240px"))
  await unfaulted(expect(gridIcon).toHaveCSS("height", "240px"))
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await freezeArrival(art)
  const spark = await execute({
    deck,
    script: `insert({ parent: ${JSON.stringify(third)}, kind: "shape", shape: "rect", fill: "accent1", box: { x: 560, y: 530, w: 600, h: 210 } })`,
  })
  const sparkNode = art.locator(`[data-node="${spark.structuredContent.result}"]`)
  const trace = art.locator("[data-view-arrival] svg > rect")
  await unfaulted(expect(trace).toBeVisible())
  const bounds = async () => {
    const elementBox = await sparkNode.boundingBox()
    const traceBox = await trace.boundingBox()
    return Math.max(...["x", "y", "width", "height"].map((edge) => Math.abs(traceBox[edge] - elementBox[edge])))
  }
  expect(await bounds()).toBeLessThanOrEqual(2)
  await page.screenshot({ path: path.join(path.dirname(settled), "chat-grid-spark.png") })
  const beforeZoom = (await tile.boundingBox()).width
  await view.getByRole("button", { name: zoomCopy.zoomIn }).click()
  await expect.poll(async () => (await tile.boundingBox()).width).toBeGreaterThan(beforeZoom * 1.2)
  await expect.poll(bounds).toBeLessThanOrEqual(2)
  await page.emulateMedia({ reducedMotion: "reduce" })
  await expect(trace).toHaveCount(0)
  await expect(sparkNode).toHaveCSS("opacity", "1")

  await tile.click()
  await unfaulted(expect(view.locator(`[data-view-slide="${third}"]`)).toBeVisible())
  const slide = view.locator(`[data-view-slide="${third}"]`)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await freezeArrival(slide)
  const focused = await execute({
    deck,
    script: `insert({ parent: ${JSON.stringify(third)}, kind: "shape", shape: "rect", fill: "accent1", box: { x: 40, y: 40, w: 400, h: 100 } })`,
  })
  const focusedLayer = slide.locator(`[data-node="${focused.structuredContent.result}"]`)
  await expect(focusedLayer).toBeVisible()
  expect(await focusedLayer.evaluate((node) => node.getAnimations().length)).toBe(0)
  const thumbIcon = view.locator(`[data-view-thumb="${third}"] + [data-slide-card] [data-node="${icon}"] svg`)
  await expect(thumbIcon).toHaveCSS("width", "240px")
  await page.emulateMedia({ reducedMotion: "reduce" })
  note(
    "The 240 px icon keeps its authored size in the grid and filmstrip. The next live edit draws a spark outline at the layer's screen bounds through a zoom. Reduced motion and focused slide view show the finished layer immediately.",
  )
  note(
    `An outside agent edited slide 3 (${third}) without screenshot(). Its grid tile painted the edit at once, and the chat made slide 3 current as soon as it received the answer.`,
  )
}
