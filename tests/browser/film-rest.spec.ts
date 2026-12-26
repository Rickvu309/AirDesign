import { sampleRoutes } from "../../apps/web/src/samples/sample-routes"
import { expect, test } from "./deck-test"
import { buildFilmPage, dropFilmPage, openFilmPage } from "./film-engine"
import type { restTries } from "../film-pages/slide-at-rest"

type Tries = { readonly filmTries: typeof restTries }

let built = ""
test.beforeAll(async () => {
  built = await buildFilmPage("../film-pages/slide-at-rest.ts")
})
test.afterAll(async () => {
  await dropFilmPage(built)
})

test("a shot at rest looks the same as the slide it comes from", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await openFilmPage(page, built)
  for (const name of [sampleRoutes.cardGrid, sampleRoutes.linesArrows, sampleRoutes.pictureCrop, null]) {
    await page.evaluate(async (shown) => (window as unknown as Tries).filmTries.show(shown), name)
    const slide = page.locator(`[data-shown-slide="${name ?? "hard"}"]`)
    await slide.waitFor()
    const png = await slide.screenshot()
    const apart = await page.evaluate(
      async (screen) => (window as unknown as Tries).filmTries.apart(screen),
      png.toString("base64"),
    )
    expect(apart, name ?? "every kind of layer").toBeLessThan(0.0015)
  }
})
