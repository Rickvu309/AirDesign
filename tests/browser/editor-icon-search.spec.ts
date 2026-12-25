import { expect, type Page } from "@playwright/test"
import { editorCopy } from "../../apps/web/src/copy/editor-copy"
import { corpusAliases } from "../../packages/catalog/src/testing/icon-corpus.ts"
import { test } from "./api-stack"
import { covers } from "./gesture"
import { openEditor, savedNode, selectedIds, type Opened } from "./editor-deck"
import { tracedSpans, typicalWait, workBetween } from "./renderer-thread"

test.use({ viewport: { width: 1600, height: 1000 } })

const lazyFile = /\/assets\/(icon-search|aws|azure|gcp|k8s|tech|pack-art)-[^/]*\.js$/

function lazyFetches(page: Page): string[] {
  const chunksLoaded: string[] = []
  page.on("request", (request) => {
    const file = lazyFile.exec(new URL(request.url()).pathname)
    if (file !== null) chunksLoaded.push(file[1]!)
  })
  return chunksLoaded
}

const topIcons = (page: Page) =>
  page
    .locator("[data-actions-group='icons'] [role='option']")
    .evaluateAll((options) => options.slice(0, 3).map((option) => option.getAttribute("data-icon")))

const typedMark = "icons-typed"
const shownMark = "icons-shown"

async function typeUntilShown(page: Page, words: string, expected: string): Promise<void> {
  const shown = page.evaluate(
    ({ wanted, typedMark, shownMark }) =>
      new Promise<void>((resolve) => {
        const field = document.querySelector<HTMLInputElement>("[data-actions-panel] input")!
        field.addEventListener(
          "input",
          () => {
            console.timeStamp(typedMark)
            const look = () => {
              const top = [...document.querySelectorAll("[data-actions-group='icons'] [role='option']")].slice(0, 3)
              const found = top.find((option) => option.getAttribute("data-icon") === wanted)
              if (found?.querySelector("svg") != null) {
                console.timeStamp(shownMark)
                requestAnimationFrame(() => resolve())
              } else requestAnimationFrame(look)
            }
            look()
          },
          { once: true },
        )
      }),
    { wanted: expected, typedMark, shownMark },
  )
  await page.locator("[data-actions-panel] input").fill(words)
  await shown
}

test("Actions finds every corpus alias in its top three icons and paints them with under 50 ms of work after the keystroke, and only opening it fetches the search", async ({
  page,
  context,
  stack,
}) => {
  covers("actions")
  const chunksLoaded = lazyFetches(page)
  await openEditor(page, context, stack)
  expect(chunksLoaded).toEqual([])
  await page.getByRole("button", { name: editorCopy.actions, exact: true }).click()
  const packs = page.getByRole("group", { name: editorCopy.iconPacks })
  await expect(packs.getByRole("button", { name: editorCopy.packTabs.all })).toHaveAttribute("aria-pressed", "true")
  await expect.poll(() => chunksLoaded).toEqual(["icon-search"])
  for (const pack of ["aws", "gcp", "azure", "k8s", "tech"] as const) {
    await packs.getByRole("button", { name: editorCopy.packTabs[pack] }).click()
    await expect(page.locator(`[data-icon^='${pack}/'] svg`).first()).toBeVisible()
  }
  await packs.getByRole("button", { name: editorCopy.packTabs.all }).click()
  const spans = await tracedSpans(await context.newCDPSession(page), async () => {
    for (const [words, expected] of Object.entries(corpusAliases)) {
      await typeUntilShown(page, words, expected)
      expect(await topIcons(page), words).toContain(expected)
    }
  })
  const work = workBetween(spans, typedMark, shownMark)
  expect(work).toHaveLength(Object.keys(corpusAliases).length)
  expect(Math.max(...work), "main-thread work from a keystroke to its painted icons, in ms").toBeLessThan(50)
  expect(typicalWait(spans, typedMark, shownMark), "the middle wait for the icons, in ms").toBeLessThan(50)
})

test("a pack tab narrows the icons, and an AWS and a tech icon land in their own colours with one undo step each", async ({
  page,
  context,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  const search = page.getByRole("combobox", { name: editorCopy.actionsSearch })
  const place = async (pack: "aws" | "tech", words: string, name: string): Promise<string> => {
    await page.getByRole("button", { name: editorCopy.actions, exact: true }).click()
    await page
      .getByRole("group", { name: editorCopy.iconPacks })
      .getByRole("button", { name: editorCopy.packTabs[pack] })
      .click()
    await search.fill(words)
    const shown = page.locator("[data-actions-group='icons'] [role='option']")
    await expect(shown.first()).toHaveAttribute("data-icon", name)
    expect(
      (await shown.evaluateAll((all) => all.map((each) => each.getAttribute("data-icon")))).every((each) =>
        each?.startsWith(`${pack}/`),
      ),
    ).toBe(true)
    await page.locator(`[data-icon='${name}']`).click()
    await expect.poll(async () => (await selectedIds(page))[0] ?? "").not.toBe("")
    return (await selectedIds(page))[0]!
  }
  const saved = (id: string) => savedNode(stack, opened as Opened, id)
  const bucket = await place("aws", "bucket", "aws/s3")
  await expect.poll(async () => (await saved(bucket))?.geometry).toMatchObject({ name: "aws/s3" })
  expect((await saved(bucket))?.strokes ?? []).toEqual([])
  await expect(page.locator(`[data-slide-box] [data-node="${bucket}"] svg path`).first()).toBeAttached()
  const stage = page.locator("[data-editor-stage]")
  await stage.click({ position: { x: 20, y: 20 } })
  const pg = await place("tech", "pg", "tech/postgresql")
  expect(pg).not.toBe(bucket)
  await expect.poll(async () => (await saved(pg))?.geometry).toMatchObject({ name: "tech/postgresql" })
  await stage.click({ position: { x: 20, y: 20 } })
  await page.keyboard.press("ControlOrMeta+z")
  await expect.poll(async () => (await saved(pg))?.parent).toBeNull()
  await expect.poll(async () => (await saved(bucket))?.geometry).toMatchObject({ name: "aws/s3" })
  await page.keyboard.press("ControlOrMeta+Shift+z")
  await expect.poll(async () => (await saved(pg))?.parent).not.toBeNull()
})
