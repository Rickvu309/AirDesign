import { expect, type Page } from "@playwright/test"
import { homeCopy } from "../../apps/web/src/copy/home-copy"
import { productCopy, starOf } from "../../apps/web/src/copy/product-copy"
import { test, forward, signInBrowser } from "./api-stack"
import { landProps } from "./editor-deck"

const plenty = 300

const names = [
  "Harbor coffee, spring launch",
  "q3_pricing_strategy_FINAL_final_v7_really_final_with_comments",
  "Germany market sizing and entry plan, version 3 with comments from the whole board",
  "Bếp Nhà Mây menu",
  "Phòng khám buổi tối, tờ giới thiệu một trang cho bệnh nhân mới",
  "Night trains",
]

type Stack = Parameters<typeof forward>[1]

async function openFiles(page: Page, stack: Stack) {
  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const cookie = await stack.signIn()
  await signInBrowser(page.context(), cookie)
  await forward(page, stack)
  const made = Date.now().toString(36)
  const files: { deck: string; name: string }[] = []
  for (const [index, name] of names.entries()) {
    const deck = `wall-${made}-${String(index)}`
    const product = index % 3 === 1 ? "page" : "deck"
    const opened = await stack.post(doomRoutes.create.path, { deck, product }, cookie)
    expect(opened.status).toBe(200)
    await landProps(stack, { deck, cookie }, "s:1", { name })
    files.push({ deck, name })
  }
  await page.goto("/all")
  await expect(page.locator("article[data-deck]")).toHaveCount(names.length)
  const file = (name: string) =>
    page.locator("article[data-deck]").filter({ has: page.getByRole("heading", { name, exact: true }) })
  return { files, file, cookie, editPath: doomRoutes.edit.path }
}

const collisions = (page: Page) =>
  page.evaluate(() => {
    const boxes = [
      ...document.querySelectorAll("article[data-deck]:not([inert]) :is([data-wall-art], [data-wall-label])"),
    ]
    const placed = boxes.map((box) => box.getBoundingClientRect())
    const hits = placed.flatMap((one, index) =>
      placed
        .slice(index + 1)
        .filter(
          (other) =>
            Math.min(one.right, other.right) - Math.max(one.left, other.left) > 1 &&
            Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top) > 1,
        ),
    )
    return { hits: hits.length, sideways: document.documentElement.scrollWidth - window.innerWidth }
  })

test("long file names never run into another file, from a small phone to a wide monitor and in a search", async ({
  page,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await openFiles(page, stack)
  for (const width of [1920, 1280, 840, 390, 320]) {
    await page.setViewportSize({ width, height: 800 })
    for (const query of ["", "n"]) {
      await page.getByRole("searchbox", { name: "Search" }).fill(query)
      await expect
        .poll(() => collisions(page), { message: `${String(width)} px, "${query}"` })
        .toEqual({
          hits: 0,
          sideways: 0,
        })
    }
  }
})

test("a person renames a file from All files, and the name is still there after a reload", async ({ page, stack }) => {
  const { file, editPath } = await openFiles(page, stack)
  const before = file("Night trains")
  await before.getByRole("link").focus()
  await page.keyboard.press("F2")
  const field = page.getByRole("textbox", { name: `${productCopy.rename}: Night trains` })
  await expect(field).toBeFocused()
  await field.fill("")
  await field.press("Enter")
  await expect(page.locator("[data-files-wall]").getByRole("alert")).toBeVisible()
  await field.fill("Day trains")
  const saved = page.waitForResponse((answer) => answer.url().endsWith(editPath))
  await field.press("Enter")
  await expect(file("Day trains").getByRole("link")).toBeFocused()
  expect((await saved).ok()).toBe(true)
  await page.reload()
  await expect(file("Day trains")).toBeVisible()
  await expect(file("Night trains")).toHaveCount(0)
})

test("a rename that cannot reach the server says so, and does not come back later", async ({ page, stack }) => {
  const { file, editPath } = await openFiles(page, stack)
  await page.route(`**${editPath}`, (route) => route.abort())
  await file("Night trains").getByRole("link").focus()
  await page.keyboard.press("F2")
  const field = page.locator("[data-files-wall] input")
  await field.fill("Ghost name")
  await field.press("Enter")
  await expect(page.getByText(homeCopy.renameFailed)).toBeVisible()
  await expect(file("Night trains")).toBeVisible()
  await page.unroute(`**${editPath}`)
  await page.reload()
  await expect(file("Night trains").locator("[data-deck-thumbnail]")).toBeVisible()
  await page.reload()
  await expect(file("Night trains")).toBeVisible()
  await expect(file("Ghost name")).toHaveCount(0)
})

test("a person drags a file to Starred and to Trash, takes it back with Undo, and Escape cancels a drag", async ({
  page,
  stack,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const { file } = await openFiles(page, stack)
  const card = file("Harbor coffee, spring launch")
  const starred = page.locator("[data-file-drop='starred']")
  const trash = page.locator("[data-file-drop='trash']")
  async function carry(to: typeof trash) {
    await card.getByRole("link").hover()
    await page.mouse.down()
    const box = await to.boundingBox()
    if (box === null) throw new Error("there is nowhere to drop the file")
    await page.mouse.move(box.x + 30, box.y + 10, { steps: 5 })
    await expect(to).toHaveAttribute("data-drop-ready")
  }
  await carry(trash)
  await page.keyboard.press("Escape")
  await page.mouse.up()
  await expect(card).toBeVisible()
  await expect(page).toHaveURL(/\/all$/)

  const lies = await card.boundingBox()
  if (lies === null) throw new Error("the file is not on the page")
  await carry(trash)
  await page.mouse.move(lies.x + lies.width / 2, lies.y + 40)
  await page.keyboard.press("Escape")
  await page.mouse.up()
  await expect(page.locator("[data-wall-ghost]")).toHaveCount(0)
  await expect(page).toHaveURL(/\/all$/)

  await carry(starred)
  await page.mouse.up()
  await expect(starred.getByRole("link", { name: "Harbor coffee, spring launch" })).toBeVisible()

  await carry(trash)
  await page.mouse.up()
  await expect(card).toHaveCount(0)
  await expect(page).toHaveURL(/\/all$/)
  await page.getByRole("button", { name: /undo/i }).click()
  await expect(card).toBeVisible()
})

test("Enter in the search opens the first file found, and a search without accents finds Vietnamese names", async ({
  page,
  stack,
}) => {
  const { files, file } = await openFiles(page, stack)
  const search = page.getByRole("searchbox", { name: "Search" })
  await search.fill("zzzz")
  await expect(page.getByRole("heading", { name: /zzzz/ })).toBeVisible()
  await search.fill("bep nha")
  await expect(page.locator("article[data-deck]")).toHaveCount(1)
  await expect(file("Bếp Nhà Mây menu")).toBeVisible()
  await search.press("Enter")
  await expect(page).toHaveURL(new RegExp(`/s/${files[3]?.deck ?? ""}`))
})

test("each file on All files keeps its link, its star and its actions within reach of the keyboard", async ({
  page,
  stack,
}) => {
  const { file } = await openFiles(page, stack)
  const card = file("Night trains")
  await card.getByRole("link").focus()
  await page.keyboard.press("Tab")
  const star = card.getByRole("button", { name: starOf("Night trains") })
  await expect(star).toBeFocused()
  await expect
    .poll(() => card.locator("[data-wall-actions]").evaluate((actions) => Number(getComputedStyle(actions).opacity)))
    .toBe(1)
  await page.keyboard.press("Enter")
  await expect(page.locator("[data-file-drop='starred']").getByRole("link", { name: "Night trains" })).toBeVisible()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(homeCopy.allFiles)
})

async function openPlenty(page: Page, stack: Stack) {
  const { cookie } = await openFiles(page, stack)
  const { deckRoutes } = await import("../../packages/catalog/src/index.ts")
  const { json } = await stack.post(deckRoutes.list.path, {}, cookie)
  const listed = json["decks"] as { deck: string }[]
  const copies = Array.from({ length: plenty - listed.length }, (_, index) => ({
    ...listed[0],
    deck: `copy-${String(index)}`,
    name: `Tram ${String(index)}`,
    edited: new Date(Date.UTC(2026, 0, 1) - index * 60_000).toISOString(),
  }))
  await page.route(`**${deckRoutes.list.path}`, (route) =>
    route.fulfill({ json: { ...json, decks: [...listed, ...copies] } }),
  )
  const device = await page.context().newCDPSession(page)
  await device.send("Performance.enable", { timeDomain: "threadTicks" })
  const layouts = async () =>
    (await device.send("Performance.getMetrics")).metrics.find(({ name }) => name === "LayoutCount")?.value ?? 0
  await page.reload()
  await expect(page.locator("article[data-deck]")).toHaveCount(plenty)
  return { layouts, last: page.locator("article[data-deck]").last() }
}

test("hundreds of files open without a layout for each file, and every title is on the page at once", async ({
  page,
  stack,
}) => {
  const { layouts } = await openPlenty(page, stack)
  await expect(page.locator("[data-deck-thumbnail]").first()).toBeVisible()
  expect(await layouts()).toBeLessThan(plenty / 2)
  await expect(page.locator("[data-files-wall]").getByRole("heading")).toHaveCount(plenty)
  await expect(page.locator("[data-files-wall]").getByRole("link")).toHaveCount(plenty)
  expect(await page.locator("[data-wall-actions]").count()).toBeLessThan(plenty / 2)
})

test("a file far down All files has its star and its actions as soon as a person gets to it", async ({
  page,
  stack,
}) => {
  const { last } = await openPlenty(page, stack)
  await expect(last.locator("[data-wall-actions]")).toHaveCount(0)
  await last.getByRole("link").focus()
  await page.keyboard.press("Tab")
  await expect(last.getByRole("button").first()).toBeFocused()
  await page.keyboard.press("Tab")
  await expect(last.getByRole("button").last()).toBeFocused()
  await expect(last).toBeInViewport()
})
