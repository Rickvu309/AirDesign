import { expect } from "@playwright/test"
import { airaCopy, undoCopy } from "../bin/product-copy.mjs"
import { readDoom, openDoomDeck } from "../look/doom-deck.mjs"
import { entry } from "../look/doom-slides.mjs"
import { connectOutsideAgent } from "./aira-panel.mjs"

const brief = { audience: "Board", answer: "Renewals kept revenue on plan", style: "Annual review" }
const longTitle =
  "Even in the regions where acquisition costs rose fastest, existing customers renewed at a higher rate and kept recurring revenue ahead of plan"
const rows = [
  { key: "revenue", job: "results", title: "Revenue met the quarterly plan" },
  { key: "renewals", job: "drivers", title: longTitle },
  { key: "retention", job: "evidence", title: "Retention rose across the portfolio" },
  ...Array.from({ length: 17 }, (_, at) => ({
    key: `topic-${String(at + 1)}`,
    job: "support",
    title: `Supporting evidence from market ${String(at + 1)}`,
  })),
]
const shorterTitle = "Renewals are carrying recurring revenue"
const reason = "The notes leave out the regional breakdown."
const complete = "Revenue and retention are checked. The regional breakdown still needs a source."

function tool(id, name, input) {
  return { name: "scripted-tool.sse", fill: { id, name, input: JSON.stringify(JSON.stringify(input)) } }
}

function text(text) {
  return { name: "scripted-text.sse", fill: { text: JSON.stringify(text) } }
}

function callGate() {
  const entered = Promise.withResolvers()
  const released = Promise.withResolvers()
  return {
    entered: entered.promise,
    release: released.resolve,
    wait: () => {
      entered.resolve()
      return released.promise
    },
  }
}

async function prepare(kit) {
  const opened = await openDoomDeck(kit)
  const nodes = Object.values((await readDoom(kit, opened)).fold.nodes)
  const first = opened.slide
  const remove = nodes
    .filter((node) => node.parent?.id === first)
    .map((node) => `remove({ target: ${JSON.stringify(node.id)} })`)
    .join("\n")
  const outside = await connectOutsideAgent(kit, opened.cookie, "Strategy review fixture")
  const built = await outside("execute", {
    deck: opened.deck,
    script: `
${remove}
variables({ name: "Board review" })
const first = ${JSON.stringify(first)}
const second = insert({ kind: "slide", after: first })
const third = insert({ kind: "slide", after: second })
const addTitle = (slide, text) => insert({ parent: slide, kind: "text", textStyle: "title", text, box: { x: 120, y: 80, w: 1650, h: 150 } })
const revenue = addTitle(first, "Quarterly revenue")
const renewals = addTitle(second, "Account renewals")
addTitle(third, "Retention rose across the portfolio")
for (const [slide, value] of [[first, "$42M"], [second, "72%"], [third, "94%"]]) {
  insert({ parent: slide, kind: "text", textStyle: "bigNumber", text: value, box: { x: 120, y: 335, w: 800, h: 230 } })
}
;({ first, second, third, revenue, renewals })
`,
  })
  expect(built, JSON.stringify(built)).toMatchObject({ ok: true, problems: [] })
  expect((await outside("stop_run", { deck: opened.deck, runId: built.runId })).ok).toBe(true)
  await expect(entry(kit.page, 3)).toBeVisible()
  await entry(kit.page, 1).click()
  return { ...opened, ...built.result }
}

export async function startRunViews(kit) {
  const { page, aira, airaRoutes } = kit
  const opened = await prepare(kit)
  const { deck, first, second, third, revenue, renewals } = opened
  const plan = (id, input) => tool(id, "airdesign_plan", input)
  const check = (key, slide) => plan(`check-${key}`, { check: key, slide })
  const revise = [{ ...rows[0] }, { ...rows[1], title: shorterTitle }, rows[2]]
  const edit = (id, script, summary) => tool(id, "airdesign_execute", { deck, script, summary })
  aira([
    plan("plan", { brief, rows }),
    plan("revise", { brief, rows: revise }),
    edit(
      "write",
      `
update({ target: ${JSON.stringify(revenue)}, text: "Revenue met the quarterly plan" })
update({ target: ${JSON.stringify(renewals)}, box: { x: 1850 } })
`,
      "Update titles",
    ),
    check("revenue", first),
    check("renewals", second),
    edit(
      "fix-position",
      `
update({ target: ${JSON.stringify(renewals)}, box: { x: 120 } })
`,
      "Move title into view",
    ),
    plan("leave", { leave: "renewals", reason }),
    check("retention", third),
    text(complete),
    text("{}"),
  ])

  const revision = callGate()
  const repair = callGate()
  let turn = 0
  await page.route(
    (url) => url.pathname === airaRoutes.turn.path,
    async (route) => {
      turn += 1
      if (turn === 2) await revision.wait()
      if (turn === 6) await repair.wait()
      await route.continue()
    },
  )

  const panel = page.locator("[data-editor-panel]")
  const composer = panel.getByRole("textbox", { name: airaCopy.askAira })
  await composer.fill("Prepare a board review of the quarter.")
  const sent = performance.now()
  await composer.press("Enter")
  await revision.entered
  return { panel, revision, repair, sent, opened }
}

async function finishView({ page, airaRoutes }, panel, repair) {
  const reviewed = page.waitForResponse(
    (reply) =>
      new URL(reply.url()).pathname === airaRoutes.turn.path && reply.request().postDataJSON()?.review !== undefined,
  )
  repair.release()
  expect((await reviewed).ok()).toBe(true)
  await expect(panel.getByRole("button", { name: "Stop" })).toHaveCount(0)
  await expect(panel.getByText(complete, { exact: true })).toHaveCount(0)
  await panel.locator("[data-aira-summary]").getByRole("button", { name: airaCopy.showReply }).click()
  await expect(panel.getByText(complete, { exact: true })).toBeVisible()
}

export async function lookAtRun(kit, stage) {
  const { panel, revision, repair } = await startRunViews(kit)
  if (stage === "outline") return
  revision.release()
  await repair.entered
  if (stage === "progress") return
  await finishView(kit, panel, repair)
}

export default async function drive(kit) {
  const { page, capture, note } = kit
  const { panel, revision, repair, sent, opened } = await startRunViews(kit)
  const planRows = panel.getByRole("region", { name: airaCopy.plan })
  const dock = panel.locator("[data-aira-plan]")
  const progress = dock.getByRole("progressbar")
  const summary = panel.getByRole("region", { name: airaCopy.runSummary })
  await expect(planRows).toBeVisible()
  const firstResultMs = Math.round(performance.now() - sent)
  await expect(planRows.getByRole("listitem")).toHaveCount(6)
  await expect(planRows.getByTitle(longTitle, { exact: true })).toBeVisible()
  await expect(planRows.getByText(airaCopy.planBrief(brief.audience, brief.style))).toBeVisible()
  await expect(dock).toContainText(airaCopy.buildingSlides(1, 20))
  await expect(progress).toHaveAttribute("value", "0")
  await capture("outline")
  await planRows.getByRole("button", { name: airaCopy.showAllRows(20) }).click()
  await expect(planRows.getByRole("listitem")).toHaveCount(20)
  await capture("outline-expanded")
  await planRows.getByRole("button", { name: airaCopy.showFewerRows }).click()
  const desktop = page.viewportSize()
  await page.setViewportSize({ width: 1470, height: 565 })
  await planRows.getByRole("button", { name: airaCopy.showAllRows(20) }).click()
  await expect(planRows.getByRole("button", { name: airaCopy.showFewerRows })).toBeInViewport()
  await capture("outline-short-window")
  await planRows.getByRole("button", { name: airaCopy.showFewerRows }).click()
  if (desktop !== null) await page.setViewportSize(desktop)
  note(
    `The plan appeared ${String(firstResultMs)} ms after send with a 20-row scripted plan. This is one scripted observation.`,
  )

  revision.release()
  await repair.entered
  await expect(planRows).toHaveCount(1)
  await expect(planRows).toContainText(shorterTitle)
  await expect(planRows).not.toContainText(longTitle)
  await expect(planRows.locator('[data-plan-state="done"]')).toHaveCount(1)
  await expect(planRows.locator('[data-plan-state="checking"]')).toHaveCount(1)
  await expect(dock).toContainText(airaCopy.checkingSlide(2))
  await expect(progress).toHaveAttribute("value", "1")
  await expect(progress).toHaveAttribute("max", "3")
  await expect(planRows.locator('[data-plan-state="checking"]')).toHaveAttribute("aria-current", "step")
  await expect(planRows.locator("[data-doom-slide]")).toHaveCount(2)
  await capture("progress")
  await entry(page, 1).click()
  await planRows.getByRole("button", { name: airaCopy.openRunSlide(2) }).click()
  await expect(entry(page, 2)).toHaveAttribute("aria-current", "true")
  await expect(page.locator("[data-slide-box]").getByText("72%", { exact: true })).toBeVisible()

  await finishView(kit, panel, repair)
  await expect(dock).toHaveCount(0)
  await expect(summary.locator("[data-aira-verdict]")).toHaveText(airaCopy.runVerdict(2, 3, 2))
  await expect(summary).toContainText(reason)
  await expect(panel.locator("[data-aira-failed]")).toHaveCount(0)
  await expect(summary.locator("[data-aira-slide]")).toHaveCount(2)
  await expect(summary.getByRole("button", { name: airaCopy.openRunSlide(3) })).toHaveCount(0)
  await expect(summary.getByRole("button", { name: undoCopy.undo })).toBeEnabled()
  await capture("summary")
  const saved = (await readDoom(kit, opened)).fold
  expect(saved.nodes[opened.revenue].text.chars).toBe("Revenue met the quarterly plan")
  expect(saved.nodes[opened.renewals].box.x).toBe(120)
  expect(
    Object.values(saved.runs).some(
      (run) => run.changedSlides?.includes(opened.first) && run.changedSlides?.includes(opened.second),
    ),
  ).toBe(true)

  await page.reload()
  await summary.getByRole("button", { name: airaCopy.openRunSlide(1) }).click()
  await expect(entry(page, 1)).toHaveAttribute("aria-current", "true")
  await summary.getByRole("button", { name: undoCopy.undo }).click()
  await expect(summary).toHaveCount(0)
  await expect(page.locator("[data-slide-box]").getByText("Quarterly revenue", { exact: true })).toBeVisible()
  await expect
    .poll(async () => (await readDoom(kit, opened)).fold.nodes[opened.revenue].text.chars)
    .toBe("Quarterly revenue")
  note(
    "The strip selected slide 2. The summary showed two edited slides and excluded the untouched checked slide. Reload kept both thumbnails and Undo returned the saved title.",
  )
}
