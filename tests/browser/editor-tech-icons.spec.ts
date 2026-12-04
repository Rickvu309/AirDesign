import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { expect, type Page } from "@playwright/test"
import { PNG } from "pngjs"
import { editorCopy } from "../../apps/web/src/copy/editor-copy"
import { exportCopy } from "../../apps/web/src/copy/export-copy"
import { fillWords } from "../../apps/web/src/copy/fill-copy"
import * as doom from "../../packages/doom/src/index.ts"
import { corpusIcons } from "../../packages/catalog/src/testing/icon-corpus.ts"
import { test, type Stack } from "./api-stack"
import {
  clearSubtitle,
  clickSlide,
  landNodes,
  landProps,
  openEditor,
  savedNode,
  spot,
  type Opened,
} from "./editor-deck"
import { dialog, exportButton, printTitles, recordPrints } from "./export-pdf-controls"
import {
  corpusBoxes,
  distance,
  fractionOf,
  iconFaults,
  iconPaint,
  rgbOf,
  standaloneSvg,
  type IconPage,
  type Picture,
  type Rgb,
} from "./icon-paint-score"
import { lambdaOrange, referenceGround } from "./icon-paint-art"

test.use({ viewport: { width: 2000, height: 1200 } })

type Style = "technical" | "midnight"
const styles: readonly Style[] = ["technical", "midnight"]
const boxes = corpusBoxes(corpusIcons.length * 2)
const tinted = (at: number) => at >= corpusIcons.length
const slidePaint = (page: Page) => page.locator("[data-slide-box] [data-slide-paint]").first()

async function themeOf(name: Style): Promise<doom.Theme> {
  const { style } = await import("../../packages/taste/src/index.ts")
  const found = style(name)
  if (found === undefined) throw new Error(`no style ${name}`)
  return found.theme
}

async function deckNode(stack: Stack, opened: Opened): Promise<string> {
  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const fold = doom.readFold((await stack.post(doomRoutes.open.path, { deck: opened.deck }, opened.cookie)).json.fold)
  const deck = [...(fold?.nodes.values() ?? [])].find((node) => doom.propOf(node, "theme") !== undefined)
  if (deck === undefined) throw new Error("no deck")
  return deck.id
}

async function references(page: Page): Promise<ReadonlyMap<string, readonly Rgb[]>> {
  const packs = new Map<string, Readonly<Record<string, { viewBox: string; nodes: never[] }>>>()
  const svgs: string[] = []
  for (const name of corpusIcons) {
    const [pack = "", slug = ""] = name.split("/")
    if (!packs.has(pack))
      packs.set(
        pack,
        JSON.parse(await readFile(join(process.cwd(), `packages/render/src/icon-packs/${pack}.json`), "utf8")),
      )
    svgs.push(standaloneSvg(packs.get(pack)![slug]!))
  }
  const drawn = await page.evaluate(
    async ({ svgs: all, ground }) => {
      return Promise.all(
        all.map(async (svg) => {
          const image = new Image()
          image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
          await image.decode()
          const canvas = document.createElement("canvas")
          canvas.width = 120
          canvas.height = 120
          const context = canvas.getContext("2d")!
          context.fillStyle = ground
          context.fillRect(0, 0, 120, 120)
          context.drawImage(image, 0, 0, 120, 120)
          return canvas.toDataURL("image/png")
        }),
      )
    },
    { svgs, ground: referenceGround },
  )
  return new Map(
    drawn.map((url, at) => {
      const picture = PNG.sync.read(Buffer.from(url.split(",")[1]!, "base64"))
      const { palette } = iconPaint(picture, { x: 0, y: 0, w: 1, h: 1 }, [255, 255, 255])
      if (palette.length === 0) throw new Error(`${corpusIcons[at]!} draws only white on its own`)
      return [corpusIcons[at]!, palette]
    }),
  )
}

function expected(theme: doom.Theme, vendor: ReadonlyMap<string, readonly Rgb[]>): IconPage {
  const accent = rgbOf(doom.resolveColor({ var: "accent1" }, theme))
  return {
    background: rgbOf(doom.resolveColor({ var: "background" }, theme)),
    icons: boxes.map((box, at) => {
      const name = corpusIcons[at % corpusIcons.length]!
      const own = { name, box: fractionOf(box), want: vendor.get(name)! }
      return tinted(at)
        ? {
            name: `${name} in accent1`,
            box: own.box,
            want: [accent],
            lighter: true,
            original: fractionOf(boxes[at - corpusIcons.length]!),
          }
        : own
    }),
  }
}

async function placeCorpus(stack: Stack, opened: Opened, theme: doom.Theme, placed = false): Promise<IconPage> {
  await landProps(stack, opened, await deckNode(stack, opened), { theme })
  const nodes = boxes.map((box, at) => ({
    id: `ic:${String(at + 1)}`,
    type: "shape" as const,
    parent: opened.slide,
    props: {
      box: spot(box.x, box.y, box.w, box.h),
      geometry: { kind: "icon", name: corpusIcons[at % corpusIcons.length] },
      ...(tinted(at) ? { strokes: [{ kind: "solid", color: { var: "accent1" } }] } : {}),
    },
  }))
  if (!placed) {
    await clearSubtitle(stack, opened)
    await landProps(stack, opened, "s:4", { parent: null })
    await landNodes(stack, opened, nodes)
  }
  await expect(opened.page.locator("[data-slide-box] [data-geometry=icon] svg")).toHaveCount(boxes.length)
  const page = expected(theme, await references(opened.page))
  await expect.poll(async () => backgroundOff(await shot(opened.page), page)).toBeLessThan(12)
  return page
}

const lossy = (page: IconPage): IconPage => ({
  ...page,
  icons: page.icons.map(({ original: _original, ...icon }) => icon),
})

const shot = async (page: Page): Promise<Picture> => PNG.sync.read(await slidePaint(page).screenshot())

function backgroundOff(picture: Picture, page: IconPage): number {
  const at = (2 * picture.width + 2) * 4
  return distance([picture.data[at]!, picture.data[at + 1]!, picture.data[at + 2]!], page.background)
}

async function sharedIds(page: Page): Promise<readonly string[]> {
  return page.evaluate(() => {
    const seen = new Map<string, number>()
    for (const element of document.querySelectorAll("[id]")) seen.set(element.id, (seen.get(element.id) ?? 0) + 1)
    return [...seen].filter(([, count]) => count > 1).map(([id, count]) => `${id} x${String(count)}`)
  })
}

async function agentScreenshot(stack: Stack, opened: Opened): Promise<Picture> {
  const blocks = await stack.toolBlocks(
    "airdesign_execute",
    { deck: opened.deck, script: `screenshot({ target: "${opened.slide}" })` },
    opened.cookie,
  )
  const data = blocks.find((block) => block.type === "image")?.data
  if (data === undefined) throw new Error(JSON.stringify(blocks.map((block) => block.text ?? block.type)))
  const url = await opened.page.evaluate(async (data) => {
    const image = new Image()
    image.src = `data:image/jpeg;base64,${data}`
    await image.decode()
    const canvas = document.createElement("canvas")
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    canvas.getContext("2d")!.drawImage(image, 0, 0)
    return canvas.toDataURL("image/png")
  }, data)
  return PNG.sync.read(Buffer.from(url.split(",")[1]!, "base64"))
}

for (const style of styles)
  test(`the 30 corpus icons paint in their own colours and in accent1 on the canvas, the filmstrip and the agent's screenshot on ${style}, sharing no id`, async ({
    page,
    context,
    stack,
  }) => {
    const theme = await themeOf(style)
    const opened = await openEditor(page, context, stack)
    const want = await placeCorpus(stack, opened, theme)
    await expect(page.locator("[data-slide-thumb] [data-geometry=icon] svg")).toHaveCount(boxes.length)
    expect(await sharedIds(page)).toEqual([])
    expect(iconFaults("canvas", await shot(page), want)).toEqual([])
    expect(iconFaults("agent screenshot", await agentScreenshot(stack, opened), lossy(want))).toEqual([])
  })

test("the 30 corpus icons export as PDF pages on a light and a dark style for the poppler check @pdf", async ({
  page,
  context,
  stack,
}) => {
  await recordPrints(page)
  const themes = await Promise.all(styles.map(themeOf))
  const { iconPdf, iconPages } = await import("../../scripts/pdf-sample.mjs")
  const opened = await openEditor(page, context, stack)
  const pages: IconPage[] = []
  for (const [at, style] of styles.entries()) {
    pages.push(await placeCorpus(stack, opened, themes[at]!, at > 0))
    await exportButton(page).click()
    await dialog(page).getByRole("button", { name: exportCopy.action }).click()
    await expect.poll(async () => (await printTitles(page)).length).toBe(at + 1)
    expect(await sharedIds(page)).toEqual([])
    await writeFile(iconPdf(style), await page.pdf({ preferCSSPageSize: true }))
  }
  await writeFile(iconPages, JSON.stringify(Object.fromEntries(styles.map((style, at) => [style, pages[at]]))))
})

test("a deck of Lucide icons fetches no pack, and placing an AWS icon fetches only the AWS pack", async ({
  page,
  context,
  stack,
}) => {
  const fetched: string[] = []
  page.on("request", (request) => {
    const file = /\/assets\/(aws|azure|gcp|k8s|tech|pack-art)-[^/]*\.js$/.exec(new URL(request.url()).pathname)
    if (file !== null) fetched.push(file[1]!)
  })
  const opened = await openEditor(page, context, stack)
  await landNodes(stack, opened, [
    {
      id: "ic:1",
      type: "shape",
      parent: opened.slide,
      props: {
        box: spot(840, 400, 240, 240),
        geometry: { kind: "icon", name: "lucide/rocket" },
        strokes: [{ kind: "solid", color: { var: "accent1" } }],
        stroke: { weight: 10, align: "center", dash: "solid" },
      },
    },
  ])
  await expect(page.locator('[data-slide-box] [data-node="ic:1"] svg path').first()).toBeAttached()
  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  await expect(page.locator('[data-slide-box] [data-node="ic:1"] svg path').first()).toBeAttached()
  expect(fetched).toEqual([])
  await landNodes(stack, opened, [
    {
      id: "ic:2",
      type: "shape",
      parent: opened.slide,
      props: { box: spot(240, 400, 240, 240), geometry: { kind: "icon", name: "aws/lambda" } },
    },
  ])
  await expect(page.locator('[data-slide-box] [data-node="ic:2"] svg path').first()).toBeAttached()
  expect([...new Set(fetched)].sort()).toEqual(["aws", "pack-art"])
})

test("a pack icon switches between Original and a colour, and undo, redo, reload and offline replay keep the choice", async ({
  page,
  context,
  stack,
}) => {
  const theme = await themeOf("technical")
  const { pictureWords } = await import("../../apps/web/src/copy/picture-panel-copy")
  const opened = await openEditor(page, context, stack)
  const icon = "ic:1"
  const box = spot(840, 400, 240, 240)
  await landNodes(stack, opened, [
    { id: icon, type: "shape", parent: opened.slide, props: { box, geometry: { kind: "icon", name: "aws/lambda" } } },
  ])
  await landProps(stack, opened, await deckNode(stack, opened), { theme })
  const orange = lambdaOrange
  const accent = doom.resolveColor({ var: "accent1" }, theme)
  const background = rgbOf(doom.resolveColor({ var: "background" }, theme))
  const painted = async (): Promise<string | null> => {
    const picture = PNG.sync.read(await page.locator(`[data-slide-box] [data-node="${icon}"]`).screenshot())
    const { dominant } = iconPaint(picture, { x: 0, y: 0, w: 1, h: 1 }, background)
    if (dominant !== null && distance(dominant, rgbOf(orange)) < 40) return "original"
    return dominant !== null && distance(dominant, rgbOf(accent)) < 40 ? "accent1" : null
  }
  const strokes = async () => ((await savedNode(stack, opened, icon))?.strokes as unknown[] | undefined) ?? []
  const choice = (name: string) => page.locator("[data-design-panel]").getByRole("button", { name, exact: true })

  await expect.poll(painted).toBe("original")
  await page.getByRole("button", { name: editorCopy.panelDesign, exact: true }).click()
  await clickSlide(page, 960, 520)
  await expect(choice(pictureWords.original)).toHaveAttribute("aria-pressed", "true")
  await choice(fillWords.color).click()
  await expect.poll(painted).toBe("accent1")
  await expect.poll(strokes).toEqual([{ kind: "solid", color: { var: "accent1" } }])

  await page.keyboard.press("ControlOrMeta+z")
  await expect.poll(painted).toBe("original")
  await expect.poll(strokes).toEqual([])
  await page.keyboard.press("ControlOrMeta+Shift+z")
  await expect.poll(painted).toBe("accent1")
  await expect.poll(strokes).toEqual([{ kind: "solid", color: { var: "accent1" } }])

  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  await expect.poll(painted).toBe("accent1")

  let offline = true
  await page.route(
    (url) => url.pathname.startsWith("/doom/") || url.pathname.startsWith("/decks/"),
    (route) => (offline ? route.abort("internetdisconnected") : route.fallback()),
  )
  await clickSlide(page, 960, 520)
  await choice(pictureWords.original).click()
  await expect.poll(painted).toBe("original")
  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  await expect.poll(painted).toBe("original")
  expect(await strokes()).toEqual([{ kind: "solid", color: { var: "accent1" } }])
  offline = false
  await page.evaluate(() => window.dispatchEvent(new Event("online")))
  await expect.poll(strokes).toEqual([])
})
