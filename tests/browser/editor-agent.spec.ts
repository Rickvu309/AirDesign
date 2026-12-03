import { expect, type Page } from "@playwright/test"
import * as doom from "../../packages/doom/src/index.ts"
import { airaCopy } from "../../apps/web/src/copy/aira-copy.ts"
import { productCopy } from "../../apps/web/src/copy/product-copy.ts"
import { test, type Stack } from "./api-stack"
import { openEditor, type Opened } from "./editor-deck"

test.use({ viewport: { width: 1600, height: 1000 }, locale: "en-US", timezoneId: "Asia/Ho_Chi_Minh" })

const asked = "Add a results grid to this slide"

const planRows = [
  { key: "s1", job: "results", title: "Revenue is on plan" },
  { key: "s2", job: "drivers", title: "Renewals drove growth" },
  { key: "s3", job: "outlook", title: "Margins will recover" },
]

function planCall(id: string, input: Record<string, unknown>, tool = "plan") {
  return { name: "plan-call.sse", fill: { id, tool, input: JSON.stringify(JSON.stringify(input)).slice(1, -1) } }
}

const planReply = planCall("plan", {
  brief: { audience: "Board", answer: "Revenue is on plan", style: "Quiet" },
  rows: planRows,
})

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
  await expect(side.locator("[data-aira-plan]")).toHaveCount(0)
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
  await expect(side.locator("[data-aira-plan]")).toHaveCount(0)
  await page.clock.fastForward(30_000)
  await expect(side.getByText("The slide now shows revenue, customers and churn.")).toBeVisible()
  await expect(side.getByRole("button", { name: "Stop" })).toHaveCount(0)
  await expect(canvas.getByText("$4.2M", { exact: true })).toHaveCount(1)
  expect(turns).toBe(3)
  await expect
    .poll(async () => [...(await saved(stack, opened)).runs.values()].map((run) => run.phase))
    .toEqual(["stopped"])
})

test("Aira re-sends a dropped reply and names each interruption with a working action", async ({
  page,
  context,
  stack,
}) => {
  const { airaRoutes, countryHeader } = await import("../../packages/catalog/src/index.ts")
  const opened = await openEditor(page, context, stack)
  const initial = (await saved(stack, opened)).rev
  const side = page.locator("[data-editor-panel]")
  const paths: string[] = []
  page.on("request", (request) => paths.push(new URL(request.url()).pathname))
  const complete = "Lead with the claim. Then show the evidence."

  async function recover(failure: keyof typeof airaCopy.interrupted, action: string = airaCopy.retry) {
    const card = side.locator("[data-aira-failed]")
    await expect(card.getByText(airaCopy.interrupted[failure].title, { exact: true })).toBeVisible()
    await expect(card).toContainText(airaCopy.noEdits)
    await expect(card.getByRole("button")).toHaveCount(1)
    await card.getByRole("button", { name: action }).click()
    await expect(side.getByText(complete, { exact: true })).toHaveCount(1)
    await expect(card).toHaveCount(0)
    await side.getByRole("button", { name: airaCopy.newChat }).click()
    await expect(side.getByText(airaCopy.welcome)).toBeVisible()
  }

  stack.aira({ name: "overloaded.sse" }, { name: "turn.sse" })
  await ask(page, asked)
  await recover("overloaded")

  stack.aira({ name: "dropped.sse" }, { name: "turn.sse" })
  const dropFrom = paths.length
  await ask(page, asked)
  await expect(side.getByRole("button", { name: "Stop" })).toHaveCount(0, { timeout: 10_000 })
  expect(paths.slice(dropFrom).filter((path) => path === airaRoutes.turn.path)).toHaveLength(2)
  await expect(side.getByText(complete, { exact: true })).toHaveCount(1)
  await expect(side.locator("[data-aira-failed]")).toHaveCount(0)
  await side.getByRole("button", { name: airaCopy.newChat }).click()

  stack.aira({ name: "turn.sse", holdAfter: 3 }, { name: "turn.sse" })
  const held = stack.hold()
  const other = fetch(new URL(airaRoutes.turn.path, stack.origin), {
    method: airaRoutes.turn.method,
    headers: { cookie: opened.cookie, "content-type": "application/json", [countryHeader]: "US" },
    body: JSON.stringify({ deck: opened.deck, messages: [{ role: "user", content: "Read the title" }] }),
  }).then(async (reply) => {
    await reply.text()
    return reply.status
  })
  try {
    await Promise.race([
      held,
      other.then((status) => {
        throw new Error(`The other reply ended before the hold with status ${String(status)}`)
      }),
    ])
    await ask(page, asked)
    await expect(side.getByText(airaCopy.interrupted["turn-open"].title, { exact: true })).toBeVisible()
  } finally {
    stack.release()
    expect(await other).toBe(200)
  }
  await recover("turn-open")

  const cut = { name: "cut-tool.sse", fill: { deck: opened.deck } }
  stack.aira(cut, cut, { name: "turn.sse" })
  const from = paths.length
  await ask(page, asked)
  await expect(side.getByText(airaCopy.interrupted["cut-off"].title, { exact: true })).toBeVisible()
  expect(paths.slice(from).filter((path) => path === airaRoutes.turn.path)).toHaveLength(2)
  await expect(side.locator("[data-tool-state]")).toHaveCount(0)
  await recover("cut-off", airaCopy.continueReply)
  expect(paths).not.toContain(stack.mcp)
  expect((await saved(stack, opened)).rev).toBe(initial)

  await stack.exhaust(opened.cookie)
  await ask(page, asked)
  await expect(side.getByText(productCopy.usageLimitTitle, { exact: true })).toBeVisible()
  await expect(side.getByRole("textbox", { name: /^Available again/u })).toBeDisabled()
  await side.getByRole("link", { name: airaCopy.viewUsage }).click()
  await expect(page).toHaveURL(/\/settings\/usage$/u)
  await expect(page.getByText(productCopy.usageTitle, { exact: true }).first()).toBeVisible()
})

test("Aira checks a slide before marking its plan row done and restores the Run after reload", async ({
  page,
  context,
  stack,
}, testInfo) => {
  const { airaRoutes } = await import("../../packages/catalog/src/index.ts")
  const opened = await openEditor(page, context, stack)
  const initial = (await saved(stack, opened)).rev
  const side = page.locator("[data-editor-panel]")
  const canvas = page.locator("[data-slide-box]")
  const dock = side.locator("[data-aira-plan]")
  const outline = side.locator("[data-aira-outline]")
  const rows = outline.getByRole("listitem")
  const first = rows.filter({ hasText: "Revenue is on plan" })
  const beforeEdit = pauseCall()
  const afterFailure = pauseCall()
  const afterPass = pauseCall()
  const checked = new Map<number, unknown>()
  let turn = 0
  await page.route(
    (url) => url.pathname === airaRoutes.turn.path,
    async (route) => {
      turn += 1
      const gates = new Map([
        [2, beforeEdit],
        [4, afterFailure],
        [6, afterPass],
      ])
      const gate = gates.get(turn)
      if (turn === 4 || turn === 6) {
        const body: { messages: unknown[] } = route.request().postDataJSON()
        checked.set(turn, body.messages.at(-1))
      }
      await gate?.hold()
      await route.fallback()
    },
  )

  const { deck, slide } = opened
  const edit = (id: string, script: string, summary: string) => planCall(id, { deck, script, summary }, "execute")
  const check = (id: string) => planCall(id, { check: "s1", slide })
  stack.aira(
    planReply,
    edit(
      "build",
      `insert({ parent: "${slide}", kind: "text", name: "Takeaway", textStyle: "title", text: "Revenue is on plan", box: { x: 1850, y: 120, w: 600, h: 100 } })`,
      "Add the results title",
    ),
    check("check_first"),
    edit(
      "repair",
      `const id = get({ target: "${slide}" }).nodes.find((node) => node.text === "Revenue is on plan").id; update({ target: id, box: { x: 120, w: 1200 } })`,
      "Move the results title into view",
    ),
    check("check_second"),
    planCall("leave", { leave: "s3", reason: "No forecast in the notes" }),
    { name: "turn.sse" },
    { name: "turn.sse" },
    { name: "turn.sse" },
    { name: "scripted-text.sse", fill: { text: JSON.stringify("{}") } },
  )

  await ask(page, "Build three slides for the board from the results, renewals and outlook.")
  await beforeEdit.received
  await expect(rows).toHaveCount(3)
  await expect(dock.getByRole("progressbar")).toHaveAttribute("value", "0")
  await expect(rows.getByText(airaCopy.rowState.planned)).toHaveCount(3)
  expect((await saved(stack, opened)).rev).toBe(initial)
  await expect(side.getByRole("log").locator("[data-tool-state]")).toHaveCount(0)
  await dock.screenshot({ path: testInfo.outputPath("planned.png") })
  beforeEdit.release()

  await afterFailure.received
  await expect(first).toHaveAttribute("data-plan-state", "checking")
  await expect(dock.getByRole("progressbar")).toHaveAttribute("value", "0")
  expect(checked.get(4)).toMatchObject({
    content: [
      {
        tool_use_id: "toolu_check_first",
        content: [{ type: "text", text: expect.stringContaining("slide's edge") }, { type: "image" }],
      },
    ],
  })
  await dock.screenshot({ path: testInfo.outputPath("checking.png") })
  afterFailure.release()

  await afterPass.received
  expect(checked.get(6)).toMatchObject({
    content: [
      {
        tool_use_id: "toolu_check_second",
        content: [{ type: "text", text: expect.stringContaining('"problems":[]') }, { type: "image" }],
      },
    ],
  })
  await expect(first).toHaveAttribute("data-plan-state", "done")
  await expect(dock.getByRole("progressbar")).toHaveAttribute("value", "1")
  await expect(canvas.getByText("Revenue is on plan", { exact: true })).toBeVisible()
  await dock.screenshot({ path: testInfo.outputPath("done.png") })
  afterPass.release()

  await expect(rows.filter({ hasText: "Margins will recover" })).toHaveAttribute("data-plan-state", "left")
  await expect(side.getByRole("button", { name: "Stop" })).toHaveCount(0)
  const summary = side.locator("[data-aira-summary]")
  await expect(dock).toHaveCount(0)
  await expect(summary).toContainText(airaCopy.slidesChecked(1))
  await expect(summary).toContainText(airaCopy.slidesUnfinished(2))
  await expect(summary).toContainText("No forecast in the notes")
  await expect(summary.locator("[data-aira-slide]")).toHaveCount(1)
  await summary.screenshot({ path: testInfo.outputPath("left.png") })
  await page.reload()
  await expect(first).toHaveAttribute("data-plan-state", "done")
  await expect(rows.filter({ hasText: "Renewals drove growth" })).toHaveAttribute("data-plan-state", "left")
  await expect(summary.getByRole("button", { name: airaCopy.openRunSlide(1) })).toBeVisible()
  await expect(rows.filter({ hasText: "Margins will recover" })).toHaveAttribute("data-plan-state", "left")
  await side.getByRole("log").getByRole("button", { name: productCopy.undo, exact: true }).click()
  await expect(dock).toHaveCount(0)
  await expect(canvas.getByText("Revenue is on plan", { exact: true })).toHaveCount(0)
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
  stack.aira(planReply, {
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
  const outline = side.locator("[data-aira-outline]")
  const dock = side.locator("[data-aira-plan]")
  await expect(outline.getByText(airaCopy.rowState.planned)).toHaveCount(3)
  await side.getByRole("button", { name: "Stop" }).click()
  expect(JSON.parse((await stopped).request().postData() ?? "{}")).toMatchObject({ call: { deck: opened.deck } })
  await expect(side.getByRole("button", { name: "Stop" })).toHaveCount(0)
  await expect(dock).toHaveCount(0)
  await expect(outline.getByText(airaCopy.rowState.planned)).toHaveCount(3)
  await expect(side.locator("[data-aira-summary]")).toContainText(airaCopy.slidesUnfinished(3))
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
