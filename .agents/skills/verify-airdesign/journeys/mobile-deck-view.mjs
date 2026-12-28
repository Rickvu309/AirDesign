import { expect } from "@playwright/test"
import {
  deckViewCopy,
  slideViewCopy,
  productCopy,
  editorFileCopy,
  slideListCopy,
  homeCopy,
} from "../bin/product-copy.mjs"
import { openDoomDeck, readDoom, spot } from "../look/doom-deck.mjs"
import { textLayer } from "../look/doom-text.mjs"

async function swipeLeft(phone, page, slide) {
  const box = await slide.boundingBox()
  const y = box.y + box.height / 2
  const session = await phone.newCDPSession(page)
  for (const [type, touchPoints] of [
    ["touchStart", [{ x: box.x + box.width * 0.8, y }]],
    ["touchMove", [{ x: box.x + box.width * 0.2, y }]],
    ["touchEnd", []],
  ]) {
    await session.send("Input.dispatchTouchEvent", { type, touchPoints })
  }
}

export default async function drive(kit) {
  const { context, page, doomRoutes, deckRoutes, post, note } = kit
  const opened = await openDoomDeck(kit, [textLayer("m:1", "Mobile proof", spot(128, 128, 1500, 150))])
  const { deck, cookie, slide: first } = opened
  const name = "Mobile proof"
  await page.getByRole("button", { name: new RegExp(`^${editorFileCopy.deck.rename}:`) }).click()
  const title = page.getByRole("textbox", { name: editorFileCopy.deck.name })
  await title.fill(name)
  await title.press("Enter")
  await page.getByRole("button", { name: slideListCopy.deck.addSlide, exact: true }).first().click()
  await expect(page.locator("[data-slide-entry]")).toHaveCount(2)
  let saved
  await expect
    .poll(async () => {
      saved = await readDoom(kit, opened)
      return Object.values(saved.fold.nodes).filter((node) => node.type === "slide").length
    })
    .toBe(2)
  const second = Object.values(saved.fold.nodes).find((node) => node.type === "slide" && node.id !== first).id
  const phone = await context.browser().newContext({
    baseURL: new URL(page.url()).origin,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
    storageState: await context.storageState(),
  })
  const phones = [phone]
  try {
    let mobile = await phone.newPage()
    const writes = []
    const mutationPaths = new Set(
      [doomRoutes.create, doomRoutes.edit, deckRoutes.star, deckRoutes.trash].map(({ path }) => path),
    )
    mobile.on("request", (request) => {
      const path = new URL(request.url()).pathname
      if (mutationPaths.has(path)) writes.push(path)
    })
    await mobile.goto("/")
    const search = mobile.getByRole("searchbox")
    await search.fill("missing")
    await expect(mobile.getByRole("link", { name, exact: true })).toHaveCount(0)
    await search.fill("mobile proof")
    const entry = mobile.getByRole("link", { name, exact: true })
    await expect(entry).toBeVisible()
    await expect(mobile.getByRole("button", { name: homeCopy.newFile, exact: true })).toHaveCount(0)
    await entry.tap()
    let slide = mobile.locator("[data-phone-slide] [data-view-slide]")
    const next = mobile.getByRole("button", { name: slideViewCopy.deck.nextSlide })
    const previous = mobile.getByRole("button", { name: slideViewCopy.deck.previousSlide })
    await expect(slide).toHaveAttribute("data-view-slide", first)
    await expect(mobile.locator("[data-editor-ready]")).toHaveCount(0)
    await next.tap()
    await expect(slide).toHaveAttribute("data-view-slide", second)
    await previous.tap()
    await expect(slide).toHaveAttribute("data-view-slide", first)
    await mobile.getByRole("link", { name: deckViewCopy.back }).tap()
    await expect(search).toHaveValue("mobile proof")
    await entry.tap()
    await expect(slide).toHaveAttribute("data-view-slide", first)
    await swipeLeft(phone, mobile, slide)
    await expect(slide).toHaveAttribute("data-view-slide", second)
    await mobile.setViewportSize({ width: 844, height: 390 })
    await expect(slide).toHaveAttribute("data-view-slide", second)
    await expect(mobile.locator("[data-editor-ready]")).toHaveCount(0)
    const opening = (url) => url.pathname === doomRoutes.open.path
    await mobile.route(opening, (route) => route.fulfill({ status: 503 }))
    await mobile.goto(`/s/${deck}?node-id=${encodeURIComponent(second)}`)
    await expect(slide).toHaveAttribute("data-view-slide", second)
    await mobile.unroute(opening)
    note("A deck kept on this phone opened from the device while the server answered 503.")
    async function freshPhone() {
      await mobile.close()
      const fresh = await context.browser().newContext({
        baseURL: new URL(page.url()).origin,
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
        reducedMotion: "reduce",
        storageState: await context.storageState(),
      })
      phones.push(fresh)
      mobile = await fresh.newPage()
      mobile.on("request", (request) => {
        const path = new URL(request.url()).pathname
        if (mutationPaths.has(path)) writes.push(path)
      })
      slide = mobile.locator("[data-phone-slide] [data-view-slide]")
    }
    await freshPhone()
    await mobile.route(opening, (route) => route.fulfill({ status: 503 }))
    await mobile.goto(`/s/${deck}?node-id=${encodeURIComponent(second)}`)
    await expect(mobile.getByRole("heading", { name: productCopy.deckOpenFailed })).toBeVisible()
    await mobile.unroute(opening)
    await mobile.route(opening, (route) => route.fulfill({ json: { ok: false, refusal: "server" } }))
    const retry = mobile.getByRole("button", { name: productCopy.payTryAgain })
    await Promise.all([mobile.waitForResponse((response) => opening(new URL(response.url()))), retry.press("Enter")])
    await expect(retry).toBeFocused()
    await mobile.unroute(opening)
    await retry.press("Enter")
    await expect(slide).toHaveAttribute("data-view-slide", second)
    await expect(mobile.getByRole("main", { name: slideViewCopy.deck.slide })).toBeFocused()
    await freshPhone()
    const retryAgain = mobile.getByRole("button", { name: productCopy.payTryAgain })
    await mobile.route(opening, (route) => route.fulfill({ status: 503 }))
    await mobile.goto(`/s/${deck}`)
    await expect(retryAgain).toBeVisible()
    await mobile.unroute(opening)
    const gone = await post(doomRoutes.open, { deck: "missing-deck" }, cookie)
    await mobile.route(opening, (route) => route.fulfill({ json: gone.json }))
    await retryAgain.press("Enter")
    await expect(mobile.getByRole("heading", { name: productCopy.deckNotFoundTitle })).toBeFocused()
    await mobile.unroute(opening)
    for (const path of ["/s", "/aira", "/trash"]) {
      await mobile.goto(path)
      await expect(mobile).toHaveURL(/\/$/)
      await expect(mobile.getByRole("link", { name, exact: true })).toBeVisible()
    }
    expect(writes).toEqual([])
    expect((await readDoom(kit, opened)).fold).toEqual(saved.fold)
    expect((await post(deckRoutes.list, {}, cookie)).json.decks.map((entry) => entry.deck)).toEqual([deck])
    note("Phone search, taps, swipe, rotation and a bookmarked slide opened the Aira layout without deck writes.")
  } finally {
    for (const each of phones) await each.close()
  }
  await page.goto(`/s/${deck}?node-id=${encodeURIComponent(second)}`)
  const editor = page.locator("[data-editor-ready]")
  await expect(editor).toBeVisible()
  await page.setViewportSize({ width: 740, height: 844 })
  const viewer = page.locator("[data-mobile-deck]")
  await expect(viewer).toBeVisible()
  await expect(editor).toHaveCount(0)
  await page.goto(`/s/${deck}?node-id=${encodeURIComponent(second)}`)
  await expect(viewer).toBeVisible()
  await page.goto("/trash")
  await expect(page).toHaveURL(/\/$/)
}
