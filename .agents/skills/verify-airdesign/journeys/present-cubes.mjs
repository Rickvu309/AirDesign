import { createRequire } from "node:module"
import { expect } from "@playwright/test"
import { packageBuild } from "../../../../tooling/shared/package-build.mjs"
import { presentCopy } from "../bin/product-copy.mjs"
import { openDoomDeck } from "../look/doom-deck.mjs"
import { connectOutsideAgent } from "./aira-panel.mjs"
import { settled } from "./parts/by-hand.mjs"

const { silentStep } = createRequire(import.meta.url)("../../../../apps/web/src/copy/aira-copy.ts")

const hiddenTitle = "Words the owner kept"

export default async function drive(kit) {
  const { page, note } = kit
  const moving = (on) => on.emulateMedia({ reducedMotion: "no-preference" })
  const capture = async (label, on = page) => {
    await kit.capture(label, { of: on })
    await moving(page)
  }
  await moving(page)
  const { shareRoutes } = await packageBuild(kit.repo, "@airdesign/catalog")
  const opened = await openDoomDeck(kit)
  const { deck, cookie } = opened
  const call = await connectOutsideAgent(kit, cookie, "Cubes agent")
  const placed = await call("execute", {
    deck,
    script: `
      const cubes = (props) => insert({ kind: "block", block: "cubes", parent: insert({ kind: "slide" }), box: { x: 120, y: 200, w: 1680, h: 760 }, ...props })
      const bars = cubes({ title: ${JSON.stringify(hiddenTitle)} })
      const word = cubes({ shape: "word", word: "Hà Nội", subtitle: "" })
      const low = insert({ kind: "block", block: "cubes", parent: insert({ kind: "slide" }), box: { x: -300, y: 340, w: 1680, h: 760 }, shape: "part", count: 7, total: 10, subtitle: "" })
      const last = insert({ kind: "slide" })
      insert({ kind: "text", parent: last, text: "Thank you", box: { x: 120, y: 120, w: 900, h: 90 } })
      ;({ bars, word, low })
    `,
  })
  expect(placed, JSON.stringify(placed)).toMatchObject({ ok: true })
  expect(await call(silentStep, { deck, runId: placed.runId })).toMatchObject({ ok: true })
  await page.locator("[data-slide-entry]").nth(1).click()

  await page.locator("[data-present-options]").click()
  await page.getByRole("menuitem", { name: presentCopy.copyLink }).click()
  await expect(page.getByRole("menuitem", { name: presentCopy.copied })).toBeVisible()
  await page.keyboard.press("Escape")

  const show = (on) => on.locator("[data-present-show] [data-present-slide]")
  const live = (on) => on.locator("[data-present-cubes]")
  const slideIs = (on, number, why) =>
    expect(show(on), why).toHaveAttribute("data-present-slide", String(number), settled)
  const doing = (on, act) => expect(live(on)).toHaveAttribute("data-cubes-live", act, settled)
  const tallest = async (on) => {
    const label = await show(on).getByText("44", { exact: true }).last().boundingBox()
    return [label.x + label.width / 2, label.y - (await show(on).boundingBox()).height / 4]
  }

  await page.getByRole("button", { name: presentCopy.present, exact: true }).click()
  await doing(page, "build")
  await capture("cubes-building")
  await doing(page, "still")
  const [x, y] = await tallest(page)
  await page.mouse.click(x, y)
  await doing(page, "burst")
  await slideIs(page, 2, "a click on the cubes knocks them over and stays on the slide")
  await capture("cubes-burst")
  await doing(page, "still")
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 120, y, { steps: 6 })
  await capture("cubes-turned")
  await page.mouse.up()
  await doing(page, "still")
  await slideIs(page, 2, "a drag turns the cubes and stays on the slide")
  await page.keyboard.press("ArrowRight")
  await doing(page, "fly")
  await capture("cubes-flying")
  await doing(page, "still")
  const read = await call("execute", { deck, script: `get({ target: ${JSON.stringify(placed.result.word)} })` })
  const edited = await call("execute", {
    deck,
    runId: read.runId,
    script: `update({ target: ${JSON.stringify(placed.result.word)}, props: { word: "Huế" } })`,
  })
  expect(edited, JSON.stringify(edited)).toMatchObject({ ok: true })
  expect(await call(silentStep, { deck, runId: edited.runId })).toMatchObject({ ok: true })
  await capture("cubes-edited")
  await page.keyboard.press("ArrowRight")
  await doing(page, "fly")
  await doing(page, "still")
  await page.mouse.move(x, y + 20)
  await capture("cubes-behind-next")
  await page.getByRole("button", { name: presentCopy.next }).click()
  await slideIs(page, 5, "the Next button works with cubes behind it")
  await doing(page, "drop")
  await doing(page, "still")
  await capture("cubes-gone")
  await page.keyboard.press("Escape")
  note(
    "The cubes built, burst on a click, turned on a drag, flew into the next slide and fell away before a slide without any.",
  )

  const present = (await kit.post(shareRoutes.people, { deck }, cookie)).json.present
  const guest = await kit.context.browser().newContext({ baseURL: kit.origin, viewport: { width: 1280, height: 800 } })
  const watcher = await guest.newPage()
  await watcher.goto(`/p/${present}`)
  await slideIs(watcher, 1)
  await watcher.keyboard.press("ArrowRight")
  await doing(watcher, "build")
  await doing(watcher, "still")
  await watcher.keyboard.press("ArrowRight")
  await doing(watcher, "fly")
  await capture("guest-cubes-flying", watcher)

  await watcher.emulateMedia({ reducedMotion: "reduce" })
  await doing(watcher, "still")
  await watcher.keyboard.press("ArrowLeft")
  await slideIs(watcher, 2)
  await doing(watcher, "still")
  await watcher.mouse.click(...(await tallest(watcher)))
  await slideIs(watcher, 3, "with less motion asked for, a click on the cubes goes on")
  await guest.close()
  note("A guest saw the same cubes move, and with less motion asked for they stood finished and a click went on.")
}
