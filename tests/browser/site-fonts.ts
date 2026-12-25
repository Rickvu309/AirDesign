import { expect, type Page } from "@playwright/test"

const fonts = {
  geist: { file: /\/geist-latin-wght-normal\.[^.]+\.woff2$/, family: "Geist Variable" },
  newsreader: { file: /\/newsreader-latin-wght-normal\.[^.]+\.woff2$/, family: "Newsreader Variable" },
  newsreaderDisplay: { file: /\/newsreader-latin-opsz-normal\.[^.]+\.woff2$/, family: "Newsreader Display" },
}

export async function duringFontSwap<T>(
  page: Page,
  origin: string,
  font: keyof typeof fonts,
  measure: () => Promise<T>,
) {
  const { file, family } = fonts[font]
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(file, async (route) => {
    await held
    await route.continue()
  })
  const loaded = () => page.evaluate((face) => document.fonts.check(`16px "${face}"`), family)
  let before: T
  try {
    await page.goto(origin, { waitUntil: "domcontentloaded" })
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    expect(await loaded()).toBe(false)
    before = await measure()
  } finally {
    release()
  }
  await page.evaluate(() => document.fonts.ready)
  expect(await loaded()).toBe(true)
  await page.unroute(file)
  return { before, after: await measure() }
}
