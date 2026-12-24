import { createRequire } from "node:module"
import { expect } from "@playwright/test"
import { hostLook } from "./chat-host.mjs"

const load = createRequire(import.meta.url)
const { deckViewCopy } = load("../../../../apps/web/src/copy/deck-view-copy.ts")
const { slideViewCopy } = load("../../../../apps/web/src/copy/slide-view-copy.ts")
const { zoomCopy } = load("../../../../apps/web/src/copy/product-copy.ts")

export async function pickBar(painted, bar) {
  const scale = (await painted.boundingBox()).width / 1920
  await painted.click({ position: { x: (bar.x + bar.w / 2) * scale, y: (bar.y + bar.h / 2) * scale } })
}

async function slidePixels(page, painted) {
  const box = await painted.boundingBox()
  const inset = 16
  return page.screenshot({
    clip: { x: box.x + inset, y: box.y + inset, width: box.width - inset * 2, height: box.height - inset * 2 },
  })
}

async function chromeContrast(header) {
  const ratios = await header.evaluate((element) => {
    const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true })
    const luminance = (color) => {
      canvas.fillStyle = color
      canvas.fillRect(0, 0, 1, 1)
      const channels = Array.from(canvas.getImageData(0, 0, 1, 1).data.slice(0, 3), (value) => {
        const srgb = value / 255
        return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
      })
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
    }
    const background = luminance(getComputedStyle(element).backgroundColor)
    return ["h1", "[aria-live]"].map((selector) => {
      const text = luminance(getComputedStyle(element.querySelector(selector)).color)
      return (Math.max(text, background) + 0.05) / (Math.min(text, background) + 0.05)
    })
  })
  for (const ratio of ratios) expect(ratio).toBeGreaterThanOrEqual(4.5)
  return ratios.map((ratio) => ratio.toFixed(2))
}

async function trackSlidePaint(button, next) {
  await button.evaluate((element, next) => {
    window.slidePaintTime = new Promise((resolve, reject) => {
      let ended = false
      const timeout = setTimeout(() => {
        ended = true
        reject(new Error(`Slide ${next} did not paint within 2 seconds`))
      }, 2000)
      element.addEventListener(
        "click",
        () => {
          const start = performance.now()
          const check = () => {
            if (ended) return
            const slide = document.querySelector(`[data-view-slide="${next}"]`)
            if (slide === null || slide.hasAttribute("data-fonts-pending")) return requestAnimationFrame(check)
            requestAnimationFrame(() => {
              clearTimeout(timeout)
              resolve(performance.now() - start)
            })
          }
          requestAnimationFrame(check)
        },
        { once: true, capture: true },
      )
    })
  }, next)
}

export async function islandFits(view) {
  const fit = await view.locator("[data-deck-view-island]").evaluate((island) => {
    const layer = island.querySelector("[data-island-layer]:not([data-leaving])")
    const style = getComputedStyle(layer)
    const box = island.getBoundingClientRect()
    return {
      island: [box.width, box.height],
      layer: [Number.parseFloat(style.width), Number.parseFloat(style.height)],
      overflow: layer.firstElementChild.scrollWidth - layer.firstElementChild.clientWidth,
      room: island.parentElement.clientWidth,
    }
  })
  expect(Math.abs(fit.island[0] - fit.layer[0]), JSON.stringify(fit)).toBeLessThan(0.02)
  expect(Math.abs(fit.island[1] - fit.layer[1]), JSON.stringify(fit)).toBeLessThan(0.02)
  expect(fit.overflow, JSON.stringify(fit)).toBe(0)
  expect(fit.island[0], JSON.stringify(fit)).toBeLessThanOrEqual(fit.room - 24 + 0.02)
  return fit
}

export async function settledIsland(view) {
  await expect(view.locator("[data-island-layer][data-leaving]")).toHaveCount(0)
  await view.locator("[data-deck-view-island]").evaluate(async (island) => {
    const nextFrames = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
    const running = () => island.getAnimations({ subtree: true }).filter((each) => each.playState === "running")
    await nextFrames()
    while (running().length > 0) {
      await Promise.allSettled(running().map((each) => each.finished))
      await nextFrames()
    }
  })
  return islandFits(view)
}

export async function verifyDeckCanvas({ page, view, note }) {
  const tiles = view.locator("[data-view-tile]")
  const level = view.locator("[data-zoom-level]")
  const look = view.locator("[data-deck-view-look]")
  const box = (index) => tiles.nth(index).boundingBox()
  const near = (value, within = 0.5) => ({ asymmetricMatch: (actual) => Math.abs(actual - value) < within })
  const fitted = await level.textContent()
  const start = await box(1)
  const canvas = view.locator("[data-deck-canvas]")
  const room = await canvas.boundingBox()
  await canvas.evaluate((element) => {
    window.wheeled = 0
    element.addEventListener("wheel", (event) => {
      window.wheeled += event.deltaY
    })
  })
  await page.mouse.move(room.x + room.width / 2, room.y + room.height / 2)
  await page.mouse.wheel(0, 120)
  await expect.poll(() => canvas.evaluate(() => window.wheeled)).toBeGreaterThan(0)
  const wheeled = await canvas.evaluate(() => window.wheeled)
  await expect.poll(async () => (await box(1)).y).toEqual(near(start.y - wheeled))
  expect((await box(1)).x).toEqual(near(start.x))
  await expect(level).toHaveText(fitted)
  const panned = await box(1)
  await page.keyboard.down("ControlLeft")
  await page.mouse.wheel(0, -10)
  await page.keyboard.up("ControlLeft")
  await expect(level).not.toHaveText(fitted)
  const pinched = (await canvas.evaluate(() => window.wheeled)) - wheeled
  const zoomed = await box(1)
  expect(zoomed.width / panned.width).toEqual(near(Math.exp(-pinched * 0.01), 0.002))
  const grab = { x: zoomed.x + zoomed.width / 2, y: zoomed.y + zoomed.height / 2 }
  await page.mouse.move(grab.x, grab.y)
  await page.mouse.down()
  await page.mouse.move(grab.x + 30, grab.y + 20, { steps: 5 })
  await page.mouse.up()
  await expect(look).toHaveAttribute("data-deck-view-look", "grid")
  expect((await box(1)).x).toEqual(near(zoomed.x + 30))
  expect((await box(1)).y).toEqual(near(zoomed.y + 20))
  const stepped = await box(1)
  await view.getByRole("button", { name: zoomCopy.zoomIn }).click()
  await expect.poll(async () => (await box(1)).width / stepped.width).toEqual(near(1.25, 0.002))
  await view.getByRole("button", { name: zoomCopy.zoomIn }).click()
  await view.getByRole("button", { name: zoomCopy.zoomIn }).click()
  await page.keyboard.press("ArrowDown")
  await expect(tiles.nth(4)).toHaveAttribute("aria-current", "true")
  const shown = await box(4)
  expect(shown.x).toBeGreaterThanOrEqual(room.x)
  expect(shown.y).toBeGreaterThanOrEqual(room.y)
  expect(shown.x + shown.width).toBeLessThanOrEqual(room.x + room.width)
  expect(shown.y + shown.height).toBeLessThanOrEqual(room.y + room.height)
  await page.keyboard.press("ArrowUp")
  await expect(tiles.first()).toHaveAttribute("aria-current", "true")
  await level.click()
  await expect(level).toHaveText(fitted)
  await expect.poll(async () => (await box(1)).x).toEqual(near(start.x))
  expect((await box(1)).y).toEqual(near(start.y))
  note(
    `The grid opened fitted at ${fitted}. The wheel panned ${wheeled} px, Ctrl with the wheel zoomed ${(zoomed.width / panned.width).toFixed(3)}x at the pointer, a 36 px drag on a slide panned without opening it, Zoom in stepped 1.25x, ArrowDown moved to slide 5 and kept it in view, and the level fitted every slide again.`,
  )
}

export async function verifyChatDeckNavigation({
  page,
  view,
  painted,
  slide,
  bar,
  captures,
  note,
  seenBy,
  tell,
  edit,
}) {
  await view.getByRole("button", { name: deckViewCopy.clearSelection }).click()
  await expect(view.locator("[data-view-selection], [data-view-selected]")).toHaveCount(0)
  await expect.poll(async () => (await seenBy("view")).contexts.at(-1).structuredContent.selected).toEqual([])

  const added = await edit(`
      const added = []
      for (let number = 2; number <= 5; number++) {
        const next = insert({ kind: "slide" })
        insert({ parent: next, kind: "text", textStyle: "title", text: "Hiking trips · " + number, box: { x: 120, y: 240, w: 760, h: 300 } })
        added.push(next)
      }
      added
    `)
  const slideIds = [slide, ...added.structuredContent.result]
  const chrome = view.locator("[data-deck-view-ready]")
  const header = view.locator(".deck-view-bar")
  const root = view.locator("html")
  const showing = view.locator("[data-view-slide]")
  const tiles = view.locator("[data-view-tile]")
  const next = view.getByRole("button", { name: slideViewCopy.deck.nextSlide })
  const previous = view.getByRole("button", { name: slideViewCopy.deck.previousSlide })
  const fullscreen = view.getByRole("button", { name: deckViewCopy.fullscreen, exact: true })
  await expect(view.getByText("1 / 5", { exact: true })).toBeVisible()
  const resize = async (width, height) => {
    await page.setViewportSize({ width: width + 48, height: height + 48 })
    await page.locator("#view").evaluate(
      (frame, { width, height }) => {
        Object.assign(frame.style, { width: width + "px", height: height + "px" })
      },
      { width, height },
    )
    await expect.poll(async () => (await chrome.boundingBox()).width).toBe(width)
  }
  const lead = async (minimum) => {
    await expect.poll(async () => (await showing.boundingBox()).width).toBeGreaterThanOrEqual(minimum)
    expect(await chrome.evaluate((element) => element.scrollWidth)).toBe((await chrome.boundingBox()).width)
  }
  const measure = async (name, targets) => {
    const boxes = Object.fromEntries(
      await Promise.all(Object.entries(targets).map(async ([key, locator]) => [key, await locator.boundingBox()])),
    )
    note(`Chat deck view ${name} boxes: ${JSON.stringify(boxes)}`)
  }

  await resize(300, 250)
  await expect(previous).toBeDisabled()
  await expect.poll(async () => (await seenBy("view")).sizes.at(-1)?.width).toBe(300)
  await lead(300)
  await captures.narrow()
  await measure("narrow", { header, next, slide: showing })
  await next.click()
  await expect(showing).toHaveAttribute("data-view-slide", slideIds[1])
  await previous.click()
  await expect(showing).toHaveAttribute("data-view-slide", slide)
  note("At 300 px the card's bar stepped from slide 1 to 2 and back.")

  await resize(736, 560)
  await expect(root).toHaveAttribute("data-host-theme", "light")
  await expect(header).toHaveCSS("background-color", "rgb(255, 255, 255)")
  await lead(736)
  await page.mouse.move(0, 0)
  const lightPixels = await slidePixels(page, painted)
  await captures.light()
  await measure("light", { header, fullscreen, slide: showing })

  await page.evaluate(() => {
    document.body.dataset.theme = "dark"
  })
  await tell("view", "ui/notifications/host-context-changed", { theme: "dark", styles: { variables: hostLook } })
  await expect(root).toHaveAttribute("data-host-theme", "dark")
  await expect(header).toHaveCSS("background-color", "rgb(38, 38, 36)")
  await expect(header).toHaveCSS("border-top-color", "rgba(250, 249, 245, 0.15)")
  await expect(chrome).toHaveCSS("background-color", "rgb(28, 28, 27)")
  await expect(header.locator("h1")).toHaveCSS("color", "rgb(250, 249, 245)")
  await expect(header.getByText("1 / 5", { exact: true })).toHaveCSS("color", "rgb(204, 202, 193)")
  await lead(736)
  expect((await slidePixels(page, painted)).equals(lightPixels)).toBe(true)
  const hostContrast = await chromeContrast(header)
  await captures.dark()
  await measure("dark", { header, fullscreen, slide: showing })
  await tell("view", "ui/notifications/host-context-changed", { styles: { variables: {} } })
  await expect(header).toHaveCSS("background-color", "rgb(30, 30, 30)")
  const fallbackContrast = await chromeContrast(header)
  note(
    `Dark text contrast (title, counter): host ${hostContrast.join(", ")}; theme fallback ${fallbackContrast.join(", ")}. Slide pixels match light mode.`,
  )
  await page.evaluate(() => {
    delete document.body.dataset.theme
  })
  await tell("view", "ui/notifications/host-context-changed", { theme: "light", styles: { variables: hostLook } })
  await expect(root).toHaveAttribute("data-host-theme", "light")

  await pickBar(painted, bar)
  await expect(view.locator("[data-view-selected]")).toBeVisible()
  await page.keyboard.press("ArrowRight")
  await expect(showing).toHaveAttribute("data-view-slide", slideIds[1])
  await expect(view.locator("[data-view-selection]")).toHaveCount(0)
  for (const [key, index] of [
    ["End", 4],
    ["ArrowLeft", 3],
    ["Home", 0],
  ]) {
    await page.keyboard.press(key)
    await expect(showing).toHaveAttribute("data-view-slide", slideIds[index])
  }

  await page.setViewportSize({ width: 1518, height: 871 })
  const sized = (await seenBy("view")).sizes
  await fullscreen.click()
  await expect(chrome).toHaveAttribute("data-deck-view-look", "grid")
  await expect(chrome).toHaveCSS("padding-top", "16px")
  await expect(chrome).toHaveCSS("padding-right", "24px")
  await expect(chrome).toHaveCSS("padding-bottom", "16px")
  await expect(chrome).toHaveCSS("padding-left", "24px")
  await expect(tiles).toHaveCount(5)
  await expect(tiles.first()).toHaveAttribute("aria-current", "true")
  await expect(showing).toHaveCount(0)
  const grid = await settledIsland(view)
  await captures.fullscreen()
  await verifyDeckCanvas({ page, view, note })
  await measure("fullscreen grid", { island: view.locator("[data-deck-view-island]"), tile: tiles.first() })

  await tiles.nth(1).click()
  await expect(chrome).toHaveAttribute("data-deck-view-look", "slide")
  await expect(showing).toHaveAttribute("data-view-slide", slideIds[1])
  await expect.poll(async () => (await seenBy("view")).contexts.at(-1).structuredContent.slide).toBe(slideIds[1])
  await view.locator(`[data-view-thumb="${slide}"]`).click()
  await expect(showing).toHaveAttribute("data-view-slide", slide)
  await expect(view.locator(`[data-view-thumb="${slide}"]`)).toHaveAttribute("aria-current", "true")
  await lead(1120)
  const picked = await settledIsland(view)
  await pickBar(painted, bar)
  await expect(view.locator("[data-view-selected]")).toBeVisible()
  await expect(view.locator("[data-view-selection]")).toHaveCount(0)
  await captures.fullscreenSlide()
  await measure("fullscreen slide", { island: view.locator("[data-deck-view-island]"), slide: showing })
  expect((await seenBy("view")).sizes).toEqual(sized)
  await page.keyboard.press("Escape")
  await expect(view.locator("[data-view-selected]")).toHaveCount(0)
  await expect(chrome).toHaveAttribute("data-deck-view-look", "slide")
  await page.keyboard.press("Escape")
  await expect(chrome).toHaveAttribute("data-deck-view-look", "grid")
  await expect(tiles.first()).toHaveAttribute("aria-current", "true")
  const back = await settledIsland(view)
  expect(back.island).toEqual(grid.island)
  note(
    `The island measured ${grid.island.join(" x ")} px in the grid, ${picked.island.join(" x ")} px on a slide and ${back.island.join(" x ")} px back in the grid, each equal to its content.`,
  )
  expect((await seenBy("view")).modes).toEqual(["fullscreen"])
  await page.keyboard.press("Escape")
  await expect(fullscreen).toBeVisible()
  await expect(chrome).toHaveCSS("padding-top", "0px")
  await expect.poll(async () => (await seenBy("view")).modes).toEqual(["fullscreen", "inline"])
  await expect.poll(async () => (await seenBy("view")).sizes.length).toBeGreaterThan(sized.length)
  note(
    "Fullscreen opens on the grid with the insets and leaves sizing to the host. A tile opens its slide, a preview picks another, and Escape clears the pick, returns to the grid, then returns to inline.",
  )

  await resize(736, 560)
  const times = []
  await next.click()
  for (const [index, button] of [
    [0, previous],
    [1, next],
    [2, next],
    [3, next],
    [4, next],
  ]) {
    await trackSlidePaint(button, slideIds[index])
    await button.click()
    times.push(await chrome.evaluate(() => window.slidePaintTime))
  }
  const median = times.toSorted((a, b) => a - b)[2]
  note(
    `Five header steps click-to-paint (ms): ${times.map((time) => time.toFixed(2)).join(", ")}; median ${median.toFixed(2)}.`,
  )
  expect(median).toBeLessThanOrEqual(50)
}
