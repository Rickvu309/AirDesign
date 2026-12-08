import { writeFile } from "node:fs/promises"
import { expect, type Page } from "@playwright/test"
import { exportCopy } from "../../apps/web/src/copy/export-copy"
import { productCopy } from "../../apps/web/src/copy/product-copy.ts"
import { test } from "./api-stack"
import { type Opened, clickSlide, dragSlide, openEditor, savedNode, selectedIds } from "./editor-deck"
import { dialog, openExport, printTitles, recordPrints } from "./export-pdf-controls"
import { covers } from "./gesture"
import * as doom from "../../packages/doom/src/index.ts"
import { corpus } from "../../packages/doom/src/testing/connector-corpus.ts"
import { diagramWrites, landWrites } from "./connector-corpus"

test.use({ viewport: { width: 1600, height: 1000 } })

type Point = { readonly x: number; readonly y: number }
type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

async function landDiagram(stack: Parameters<typeof savedNode>[0], opened: Opened) {
  const index = corpus.findIndex((each) => each.name === "label midpoint inside a third card")
  const { writes, ids } = diagramWrites(index, opened.slide, "n")
  await landWrites(stack, opened, writes)
  return { ids, link: ids["Mobile to Billing: TLS 1.3"]! }
}

async function painted(page: Page, id: string) {
  return page.locator(`[data-slide-box] [data-node="${id}"]`).evaluate((element) => {
    const node = element as HTMLElement
    const left = parseFloat(node.style.left || "0")
    const top = parseFloat(node.style.top || "0")
    const rect = node.querySelector('mask[id$="-label"] rect:nth-of-type(2)')
    const d = node.querySelector("g[mask] path")?.getAttribute("d") ?? ""
    const numbers = [...d.matchAll(/-?\d+(?:\.\d+)?/g)].map((each) => Number(each[0]))
    const route = numbers.flatMap((value, at) => (at % 2 === 0 ? [{ x: left + value, y: top + numbers[at + 1]! }] : []))
    const plate =
      rect === null
        ? null
        : {
            x: left + Number(rect.getAttribute("x")),
            y: top + Number(rect.getAttribute("y")),
            w: Number(rect.getAttribute("width")),
            h: Number(rect.getAttribute("height")),
          }
    return { plate, route }
  })
}

async function cardBox(page: Page, id: string): Promise<Rect> {
  return page.locator(`[data-slide-box] [data-node="${id}"]`).evaluate((element) => {
    const { left, top, width, height } = (element as HTMLElement).style
    return { x: parseFloat(left), y: parseFloat(top), w: parseFloat(width), h: parseFloat(height) }
  })
}

function offRoute(route: readonly Point[], at: Point): number {
  return Math.min(
    ...route.slice(1).map((to, index) => {
      const from = route[index]!
      const dx = to.x - from.x
      const dy = to.y - from.y
      const share = Math.max(0, Math.min(1, ((at.x - from.x) * dx + (at.y - from.y) * dy) / (dx * dx + dy * dy)))
      return Math.hypot(from.x + share * dx - at.x, from.y + share * dy - at.y)
    }),
  )
}

const meets = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

async function label(
  page: Page,
  line: string,
  ids: Readonly<Record<string, string>>,
  cards = ["Mobile", "Auth", "Billing", "Audit"],
  solved?: readonly Point[],
) {
  const { plate, route: drawn } = await painted(page, line)
  const route = solved ?? drawn
  if (plate === null) return { plate, off: Infinity, covers: [] as string[] }
  const center = { x: plate.x + plate.w / 2, y: plate.y + plate.h / 2 }
  const boxes = await Promise.all(cards.map(async (name) => [name, await cardBox(page, ids[name]!)] as const))
  const covered = boxes.flatMap(([name, box]) => (meets(plate, box) ? [name] : []))
  return { plate, off: Math.round(offRoute(route, center) * 2) / 2, covers: covered }
}

const rounded = (rect: Rect | null) => rect && { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.w) }

test("a connector label stays on its connector and off every card through drags, undo, redo, reload and offline replay", async ({
  page,
  context,
  stack,
}) => {
  covers("move", "undo", "redo", "edit-text")
  const opened = await openEditor(page, context, stack)
  const { ids, link } = await landDiagram(stack, opened)
  const clear = async () => {
    const now = await label(page, link, ids)
    expect(now).toMatchObject({ off: 0, covers: [] })
    return rounded(now.plate)
  }
  await expect.poll(async () => (await label(page, link, ids)).plate).not.toBeNull()
  const built = await clear()

  await dragSlide(page, { x: 1720, y: 540 }, { x: 1720, y: 340 })
  await expect.poll(async () => ((await savedNode(stack, opened, ids["Billing"]!))?.box as Rect).y).toBe(280)
  const dragged = await clear()
  expect(dragged).not.toEqual(built)

  await page.keyboard.press("Escape")
  await page.keyboard.press("ControlOrMeta+z")
  await expect.poll(async () => rounded((await label(page, link, ids)).plate)).toEqual(built)
  await page.keyboard.press("ControlOrMeta+Shift+z")
  await expect.poll(async () => rounded((await label(page, link, ids)).plate)).toEqual(dragged)
  await expect.poll(async () => ((await savedNode(stack, opened, ids["Billing"]!))?.box as Rect).y).toBe(280)

  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  await expect.poll(async () => rounded((await label(page, link, ids)).plate)).toEqual(dragged)

  let offline = true
  await page.route(
    (url) => url.pathname.startsWith("/doom/"),
    (route) => (offline ? route.abort("internetdisconnected") : route.fallback()),
  )
  await dragSlide(page, { x: 200, y: 540 }, { x: 200, y: 720 })
  await expect(page.locator("[data-save-status]")).not.toHaveText(productCopy.saved)
  const away = await clear()
  expect(away).not.toEqual(dragged)
  offline = false
  await expect
    .poll(async () => ((await savedNode(stack, opened, ids["Mobile"]!))?.box as Rect).y, { timeout: 15_000 })
    .toBe(660)
  await expect(page.locator("[data-save-status]")).toHaveText(productCopy.saved)
  await page.reload()
  await page.locator("[data-editor-ready]").waitFor()
  await expect.poll(async () => rounded((await label(page, link, ids)).plate)).toEqual(away)
  await clear()

  const { route } = await painted(page, link)
  const [from, to] = [route[0]!, route.at(-1)!]
  await clickSlide(page, from.x + (to.x - from.x) * 0.1, from.y + (to.y - from.y) * 0.1)
  await expect.poll(() => selectedIds(page)).toEqual([link])
  await page.keyboard.press("Enter")
  await expect(page.locator("[data-text-editor]")).toBeFocused()
  await page.keyboard.press("ControlOrMeta+a")
  await page.keyboard.type("HTTPS")
  await page.keyboard.press("Escape")
  await expect.poll(async () => ((await savedNode(stack, opened, link))?.text as { chars: string }).chars).toBe("HTTPS")
  await clear()
})

test("the six Corpus 2 diagrams export as PDF pages for the poppler check @pdf", async ({ page, context, stack }) => {
  const { connectorLabelPdf, connectorLabelPages } = await import("../../tooling/pdf/pdf-sample.mjs")
  await recordPrints(page)
  const opened = await openEditor(page, context, stack)
  const shown = await savedNode(stack, opened, opened.slide)
  const first = shown?.parent as { readonly id: string; readonly at: string }
  const slides = corpus.map((_, index) => (index === 0 ? opened.slide : `cs:${String(index)}`))
  const made = corpus.map((_, index) => diagramWrites(index, slides[index]!, `d${String(index)}`))
  let key = first.at as doom.OrderKey
  const ordered = slides.slice(1).flatMap((slide) => {
    key = doom.orderKeyBetween(key, null)
    return [
      { node: slide, prop: "type", value: shown?.type },
      { node: slide, prop: "parent", value: { id: first.id, at: key } },
    ]
  })
  await landWrites(stack, opened, [...ordered, ...made.flatMap(({ writes }) => writes)])
  const pages = []
  for (const [index, { grown, own, ids }] of made.entries()) {
    await page.locator(`[data-slide-entry="${String(index + 1)}"]`).click()
    const diagram = corpus[index]!
    const names = diagram.cards.map((card) => card.name!)
    const resolved = doom.resolveSlide(grown.doom, own, doom.measureWith({}))
    const labels = []
    for (const link of diagram.links) {
      const id = ids[`${link.from} to ${link.to}: ${link.says}`]!
      const line = resolved.find((node) => node.id === id.replace(/^d\d+:/, "n:"))!
      if (line.geometry?.kind !== "line") throw new Error("no line")
      const spots = doom.routeSpots(
        line.geometry.points.map((point) => ({ x: point.x + line.box.x, y: point.y + line.box.y })),
        line.geometry.route === "curve",
      )
      await expect.poll(async () => (await painted(page, id)).plate).not.toBeNull()
      const now = await label(page, id, ids, names, spots)
      expect({ id, ...now }).toMatchObject({ id, off: 0, covers: [] })
      labels.push({ name: link.says, plate: now.plate, route: spots })
    }
    const boxes = await Promise.all(names.map((name) => cardBox(page, ids[name]!)))
    pages.push({ name: diagram.name, labels, cards: boxes })
  }
  await openExport(page)
  await dialog(page).getByRole("button", { name: exportCopy.action }).click()
  await expect.poll(async () => (await printTitles(page)).length).toBe(1)
  await writeFile(connectorLabelPdf, await page.pdf({ preferCSSPageSize: true }))
  await writeFile(connectorLabelPages, JSON.stringify(pages))
})
