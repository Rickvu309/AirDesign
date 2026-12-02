import { expect, type Page } from "@playwright/test"
import * as doom from "../../packages/doom/src/index.ts"
import { airaCopy } from "../../apps/web/src/copy/aira-copy.ts"
import { productCopy } from "../../apps/web/src/copy/product-copy.ts"
import { test, type Stack } from "./api-stack"
import { openEditor, type Opened } from "./editor-deck"

test.use({ viewport: { width: 1600, height: 1000 }, locale: "en-US", timezoneId: "Asia/Ho_Chi_Minh" })

const asked = "Add a results grid to this slide"

function todoReply(completed: number) {
  return { name: "todo.sse", fill: { completed: String(completed) } }
}

function pauseCall() {
  let reached = () => {}
  let release = () => {}
  const received = new Promise<void>((resolve) => {
    reached = resolve
  })
  const allowed = new Promise<void>((resolve) => {
    release = resolve
  })
  return {
    received,
    release,
    hold: () => {
      reached()
      return allowed
    },
  }
}

async function saved(stack: Stack, opened: Opened) {
  const { doomRoutes } = await import("../../packages/catalog/src/index.ts")
  const answer = await stack.post(doomRoutes.open.path, { deck: opened.deck }, opened.cookie)
  const fold = doom.readFold(answer.json.fold)
  if (fold === undefined) throw new Error("no fold")
  return fold
}

async function ask(page: Page, text: string) {
  await page.locator("[data-editor-panel]").getByRole("textbox", { name: airaCopy.askAira }).fill(text)
  await page.keyboard.press("Enter")
}

test("the Ask Aira box draws no ring while the person types in it, in the box or in the field", async ({
  page,
  context,
  stack,
}) => {
  await openEditor(page, context, stack)
  const field = page.locator("[data-editor-panel]").getByRole("textbox", { name: airaCopy.askAira })
  await field.fill("Add a chart")
  await expect(field).toBeFocused()
  const outlines = await field.evaluate((node) =>
    [node, node.parentElement!].map((each) => getComputedStyle(each).outlineStyle),
  )
  expect(outlines).toEqual(["none", "none"])
})

test("Aira adds a results grid through the MCP address, the canvas paints them as they land, and Undo takes the run back", async ({
  page,
  context,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  const base = (await saved(stack, opened)).rev
  const side = page.locator("[data-editor-panel]")
  const canvas = page.locator("[data-slide-box]")
  const before = await canvas.locator("[data-node]").count()
  await page.evaluate(() => {
    document.body.dataset.sameLoad = "yes"
  })
  stack.aira(
    { name: "add-results-grid.sse", fill: { deck: opened.deck, base: String(base), slide: opened.slide } },
    { name: "added-results-grid.sse" },
  )
  await expect(side.getByText(airaCopy.welcome)).toBeVisible()
  await ask(page, asked)
  await expect(canvas.getByText("$4.2M", { exact: true })).toBeVisible()
  await expect(canvas.getByText("Customers", { exact: true })).toBeVisible()
  expect(await canvas.locator("[data-node]").count()).toBeGreaterThan(before)
  await expect(side.getByText("I will add a results grid to the slide.", { exact: true })).toBeVisible()
  await expect(side.getByText("The slide now shows revenue, customers and churn.", { exact: true })).toBeVisible()
  await expect(side.locator('[data-tool-state="done"]')).toHaveText("Add the results grid")
  await expect(side.locator("[data-aira-tasks]")).toHaveCount(0)
  await expect(side.getByRole("button", { name: "Stop" })).toHaveCount(0)
  await expect
    .poll(async () => [...(await saved(stack, opened)).runs.values()].map((run) => run.phase))
    .toEqual(["stopped"])
  const added = await saved(stack, opened)
  expect(added.children.get(opened.slide as doom.NodeId)?.length).toBeGreaterThan(before)

  await side.getByRole("log").getByRole("button", { name: productCopy.undo, exact: true }).click()
  await expect(canvas.getByText("$4.2M", { exact: true })).toHaveCount(0)
  await expect.poll(async () => await canvas.locator("[data-node]").count()).toBe(before)
  await expect(side.getByText(airaCopy.undone, { exact: true })).toBeVisible()
  await expect
    .poll(async () => (await saved(stack, opened)).children.get(opened.slide as doom.NodeId)?.length)
    .toBe(before)
  expect(await page.evaluate(() => document.body.dataset.sameLoad)).toBe("yes")
})

test("Aira resumes the same request after the turn limit resets", async ({ page, context, stack }) => {
  const { airaRoutes } = await import("../../packages/catalog/src/index.ts")
  const opened = await openEditor(page, context, stack)
  const side = page.locator("[data-editor-panel]")
  const canvas = page.locator("[data-slide-box]")
  stack.aira(
    { name: "add-results-grid.sse", fill: { deck: opened.deck, slide: opened.slide } },
    { name: "added-results-grid.sse" },
  )
  let turns = 0
  await page.route(
    (url) => url.pathname === airaRoutes.turn.path,
    (route) => {
      turns += 1
      return turns === 2
        ? route.fulfill({ status: 429, headers: { "retry-after": "30" }, json: { ok: false, refusal: "rate" } })
        : route.fallback()
    },
  )
  await page.clock.install()
  const limited = page.waitForResponse(
    (response) => new URL(response.url()).pathname === airaRoutes.turn.path && response.status() === 429,
  )
  await ask(page, asked)
  await limited
  await expect(side.locator("[data-aira-activity]")).toBeVisible()
  await expect(side.getByRole("button", { name: "Stop" })).toBeVisible()
  await expect(canvas.getByText("$4.2M", { exact: true })).toHaveCount(1)
  await expect(side.locator("[data-aira-tasks]")).toHaveCount(0)
  await page.clock.fastForward(30_000)
  await expect(side.getByText("The slide now shows revenue, customers and churn.")).toBeVisible()
  await expect(side.getByRole("button", { name: "Stop" })).toHaveCount(0)
  await expect(canvas.getByText("$4.2M", { exact: true })).toHaveCount(1)
  expect(turns).toBe(3)
  await expect
    .poll(async () => [...(await saved(stack, opened)).runs.values()].map((run) => run.phase))
    .toEqual(["stopped"])
})

test("Aira shows the model's plan before the first edit and advances after each task", async ({
  page,
  context,
  stack,
}) => {
  const { airaRoutes } = await import("../../packages/catalog/src/index.ts")
  const opened = await openEditor(page, context, stack)
  const initial = (await saved(stack, opened)).rev
  const side = page.locator("[data-editor-panel]")
  const canvas = page.locator("[data-slide-box]")
  const todo = side.locator("[data-aira-tasks]")
  const current = todo.locator('[aria-current="step"]')
  const list = todo.getByRole("list")
  const disclosure = todo.locator("summary")
  const fill = { deck: opened.deck, slide: opened.slide }
  stack.aira(
    todoReply(0),
    { name: "add-results-grid.sse", fill },
    todoReply(1),
    { name: "add-revenue-takeaway.sse", fill },
    todoReply(2),
    { name: "added-results-grid.sse" },
  )
  const grid = "Add the results grid"
  const takeaway = "Write the revenue takeaway"
  const beforeGrid = pauseCall()
  const beforeTakeaway = pauseCall()
  let turns = 0
  await page.route(
    (url) => url.pathname === airaRoutes.turn.path,
    async (route) => {
      turns += 1
      if (turns === 2) await beforeGrid.hold()
      await route.fallback()
    },
  )
  const edits: string[] = []
  await page.route("**/mcp", async (route) => {
    const call: { params?: { arguments?: { summary?: string } } } | null = route.request().postDataJSON()
    const title = call?.params?.arguments?.summary
    if (title !== undefined) edits.push(title)
    if (title === takeaway) await beforeTakeaway.hold()
    await route.fallback()
  })
  await ask(page, "Build a results slide with a metrics grid and a takeaway about revenue.")
  await beforeGrid.received
  await expect(list.getByRole("listitem")).toHaveCount(2)
  await expect(disclosure).toContainText("(0/2)")
  await expect(current).toContainText(grid)
  await expect(list.getByText(takeaway, { exact: true })).toBeVisible()
  expect((await saved(stack, opened)).rev).toBe(initial)
  expect(edits).toEqual([])
  await expect(side.getByRole("log").locator("[data-tool-state]")).toHaveCount(0)
  await disclosure.press("Enter")
  await expect(list).toBeHidden()
  beforeGrid.release()

  await beforeTakeaway.received
  await expect(disclosure).toContainText("(1/2)")
  await expect(list).toBeHidden()
  await disclosure.press("Enter")
  await expect(current).toContainText(takeaway)
  await expect(canvas.getByText("$4.2M", { exact: true })).toBeVisible()
  await expect(canvas.getByText("Revenue reached $4.2M", { exact: true })).toHaveCount(0)
  expect(edits).toEqual([grid, takeaway])
  beforeTakeaway.release()

  await expect(disclosure).toContainText("(2/2)")
  await expect(current).toHaveCount(0)
  await expect(canvas.getByText("Revenue reached $4.2M", { exact: true })).toBeVisible()
  await expect(side.getByRole("button", { name: "Stop" })).toHaveCount(0)
  await page.reload()
  await expect(disclosure).toContainText("(2/2)")
  await side.getByRole("log").getByRole("button", { name: productCopy.undo, exact: true }).click()
  await expect(todo).toHaveCount(0)
  await expect(canvas.getByText("Revenue reached $4.2M", { exact: true })).toHaveCount(0)
})

test("Stop ends Aira's turn before its edit lands and the deck stays as it was", async ({ page, context, stack }) => {
  const opened = await openEditor(page, context, stack)
  const base = (await saved(stack, opened)).rev
  const side = page.locator("[data-editor-panel]")
  const reply = side.getByRole("log").locator('[data-role="assistant"]')
  const canvas = page.locator("[data-slide-box]")
  const requests: string[] = []
  page.on("request", (request) => requests.push(new URL(request.url()).pathname))
  stack.aira({
    name: "add-results-grid.sse",
    fill: { deck: opened.deck, base: String(base), slide: opened.slide },
    holdAfter: 3,
  })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.clock.install()
  const reached = stack.hold()
  await ask(page, asked)
  await reached
  await expect(side.getByText("I will add", { exact: true })).toBeVisible()
  await expect(reply.getByText(airaCopy.writing, { exact: true })).toBeVisible()
  const icon = reply.locator(".aira-activity-icon")
  await expect(icon).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
  const spark = icon.locator("[data-spark]")
  await expect(spark).toHaveCSS("animation-name", "aira-spark-spin")
  await expect(icon.locator("path").first()).toHaveCSS("animation-name", "none")
  await page.emulateMedia({ reducedMotion: "reduce" })
  await expect(spark).toHaveCSS("animation-name", "none")
  const slow = reply.getByText(airaCopy.slow, { exact: true })
  await expect(slow).toHaveCount(0)
  await page.clock.fastForward(10_000)
  await expect(slow).toBeVisible()
  await side.getByRole("button", { name: "Stop" }).click()
  await expect(side.getByRole("button", { name: "Stop" })).toHaveCount(0)
  await expect(side.getByRole("textbox", { name: airaCopy.askAira })).toBeVisible()
  await expect(slow).toHaveCount(0)
  await expect(reply.getByText(airaCopy.requestStopped, { exact: true })).toBeVisible()
  stack.release()
  await expect(canvas.getByText("$4.2M", { exact: true })).toHaveCount(0)
  expect(requests).not.toContain("/mcp")
  expect((await saved(stack, opened)).rev).toBe(base)
  await page.reload()
  await expect(reply.getByText(airaCopy.requestStopped, { exact: true })).toBeVisible()
  await expect(side.locator("[data-aira-panel] > [role=status]")).toBeEmpty()
})

test("Stop while Aira's edit is on its way spends its call, so the edit arriving after Stop lands nothing", async ({
  page,
  context,
  stack,
}) => {
  const opened = await openEditor(page, context, stack)
  const base = (await saved(stack, opened)).rev
  const side = page.locator("[data-editor-panel]")
  const canvas = page.locator("[data-slide-box]")
  stack.aira(todoReply(0), {
    name: "add-results-grid.sse",
    fill: { deck: opened.deck, base: String(base), slide: opened.slide },
  })
  let sent: string | undefined
  const inFlight = new Promise<void>((reached) => {
    void page.route("**/mcp", (route) => {
      const request = route.request()
      sent = request.postData() ?? ""
      reached()
    })
  })
  const stopped = page.waitForResponse((response) => new URL(response.url()).pathname === "/aira/stop")
  await ask(page, asked)
  await inFlight
  const todo = side.locator("[data-aira-tasks]")
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const task = todo.locator('[aria-current="step"]')
  await expect(task.getByText(airaCopy.taskState.working)).toHaveClass("sr-only")
  await expect(task.locator(".motion-safe\\:animate-spin")).toHaveCSS("animation-name", "spin")
  await expect(side.getByRole("log").locator('[data-step-mark="progress"] > span').first()).toHaveCSS(
    "animation-name",
    "none",
  )
  await side.getByRole("button", { name: "Stop" }).click()
  expect(JSON.parse((await stopped).request().postData() ?? "{}")).toMatchObject({ call: { deck: opened.deck } })
  await expect(side.getByRole("button", { name: "Stop" })).toHaveCount(0)
  await expect(todo.locator("summary")).toContainText("(0/2)")
  await expect(task).toHaveCount(0)
  const spent = (await saved(stack, opened)).rev
  expect(spent).toBe(base + 1)

  if (sent === undefined) throw new Error("no edit call")
  const late = await fetch(`${stack.origin}${stack.mcp}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      cookie: opened.cookie,
    },
    body: sent,
  })
  expect(late.status, await late.text()).toBe(200)
  const after = await saved(stack, opened)
  expect(after.rev).toBe(spent)
  expect(after.runs.size).toBe(0)
  await expect(canvas.getByText("$4.2M", { exact: true })).toHaveCount(0)
  await expect(side.getByRole("log").getByRole("button", { name: productCopy.undo, exact: true })).toHaveCount(0)
})
