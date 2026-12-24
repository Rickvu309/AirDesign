import { expect, type Page } from "@playwright/test"
import { textFromMarkdown } from "../../packages/doom/src/index.ts"
import { test } from "./api-stack"
import { clickSlide, dragSlide, landNodes, openEditor, savedNode, selectedIds, spot } from "./editor-deck"

test.use({ viewport: { width: 1600, height: 1000 } })

const burmese = "မြန်မာဘာသာစကားသည်အရေးကြီးသည်".repeat(4)
const canvas = "[data-slide-box]"

function dictionaryReads(page: Page): string[] {
  const read: string[] = []
  page.on("request", (request) => {
    const name = /\/icu-(burmese|khmer|lao|thai)-[\w-]+\.wasm$/.exec(new URL(request.url()).pathname)?.[1]
    if (name !== undefined) read.push(name)
  })
  return read
}

async function typeInto(page: Page, words: string, place = () => clickSlide(page, 200, 700)) {
  await page.keyboard.press("t")
  await place()
  await expect(page.locator("[data-text-editor]")).toBeFocused()
  await page.keyboard.insertText(words)
  await page.keyboard.press("Escape")
}

const clustersPerLine = (page: Page) =>
  page.locator(`${canvas} [data-line]`).evaluateAll((lines) =>
    lines.flatMap((line) => {
      const marks = (line.textContent ?? "").replaceAll("\u2060", "")
      return /^\?+$/.test(marks) ? [marks.length] : []
    }),
  )

test("a deck reads a line-break dictionary only once its text needs one", async ({ page, context, stack }) => {
  const read = dictionaryReads(page)
  await openEditor(page, context, stack)
  await typeInto(page, "Revenue, Tiếng Việt, 東京")
  await expect(page.locator(`${canvas} [data-font-pending]`)).toHaveCount(0)
  await expect(page.locator(`${canvas} [data-line]`).filter({ hasText: "Revenue" })).toHaveCount(1)
  expect(read).toEqual([])
  await page.keyboard.press("Escape")
  await typeInto(page, burmese)
  await expect.poll(async () => (await clustersPerLine(page)).length).toBe(1)
  await expect(page.locator(`${canvas} [data-font-pending]`)).toHaveCount(0)
  expect(read).toEqual(["burmese"])
})

test("text breaks between words while its dictionary is late, and no line moves when it comes", async ({
  page,
  context,
  stack,
}) => {
  const { packageBuild } = await import("../../tooling/shared/package-build.mjs")
  const { loadFontLayout }: typeof import("../../packages/fonts/src/index.ts") = await packageBuild(
    process.cwd(),
    "@airdesign/fonts",
  )
  const { graphemes, opportunities } = (await loadFontLayout()).breaks({ text: burmese, locale: "und" })
  let attempts = 0
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route("**/assets/icu-burmese-*.wasm", async (route) => {
    if (++attempts === 1) {
      await route.abort()
      return
    }
    await held
    await route.fallback()
  })
  const opened = await openEditor(page, context, stack)
  const pending = page.locator(`${canvas} [data-font-pending]`)
  let early: number[]
  try {
    await typeInto(page, burmese, () => dragSlide(page, { x: 200, y: 700 }, { x: 800, y: 900 }))
    await expect.poll(() => attempts).toBe(2)
    await expect(pending.first()).toBeVisible()
    expect((await clustersPerLine(page)).length).toBeGreaterThan(1)
    early = await clustersPerLine(page)
  } finally {
    release()
  }
  await expect(pending).toHaveCount(0)
  const [id] = await selectedIds(page)
  expect(((await savedNode(stack, opened, id!))?.text as { chars: string } | undefined)?.chars).toBe(burmese)
  const box = page.locator(`${canvas} [data-node="${id!}"]`)
  await box.waitFor()
  const lines = await clustersPerLine(page)
  expect(lines).toEqual(early)
  let clusters = 0
  for (const line of lines) expect(opportunities).toContain(graphemes[(clusters += line)])
  expect(clusters).toBe(graphemes.length - 1)
})

test("a line that moves when its dictionary comes is painted and never saved", async ({ page, context, stack }) => {
  await page.addInitScript(() => {
    const { segment } = Intl.Segmenter.prototype
    Intl.Segmenter.prototype.segment = function (input: string) {
      if (this.resolvedOptions().granularity !== "word") return segment.call(this, input)
      const every = Array.from({ length: Math.ceil(input.length / 25) }, (_, at) => ({
        index: at * 25,
        input,
        segment: input.slice(at * 25, at * 25 + 25),
      }))
      return Object.assign(every, { containing: () => every[0]! })
    }
  })
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route("**/assets/icu-burmese-*.wasm", async (route) => {
    await held
    await route.fallback()
  })
  const opened = await openEditor(page, context, stack)
  const id = "t:1"
  let early: number[]
  let saved: Record<string, unknown> | undefined
  try {
    const text = { ...textFromMarkdown(burmese, "body"), resize: "height" }
    await landNodes(stack, opened, [
      { id, type: "shape", parent: opened.slide, props: { box: spot(200, 700, 600, 100), text } },
    ])
    await expect(page.locator(`${canvas} [data-font-pending]`).first()).toBeVisible()
    early = await clustersPerLine(page)
    saved = await savedNode(stack, opened, id)
  } finally {
    release()
  }
  expect(saved).toBeDefined()
  await expect(page.locator(`${canvas} [data-font-pending]`)).toHaveCount(0)
  expect(await clustersPerLine(page)).not.toEqual(early)
  await typeInto(page, "Later", () => clickSlide(page, 1200, 900))
  const [later] = await selectedIds(page)
  await expect.poll(async () => (await savedNode(stack, opened, later!))?.text).toMatchObject({ chars: "Later" })
  expect(await savedNode(stack, opened, id)).toEqual(saved)
})
