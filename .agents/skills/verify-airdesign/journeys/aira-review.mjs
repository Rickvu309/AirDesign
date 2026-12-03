import { expect } from "@playwright/test"
import { airaCopy } from "../bin/product-copy.mjs"
import { readDoom } from "../look/doom-deck.mjs"
import { entries } from "../look/doom-slides.mjs"
import { connectOutsideAgent } from "./aira-panel.mjs"

const brief = { audience: "Board", answer: "Renewals kept revenue on plan", style: "Consulting" }
const rows = [
  { key: "s1", job: "results", title: "Revenue met the quarterly plan" },
  { key: "s2", job: "drivers", title: "Renewals drove most of the growth" },
]
const fault = "The first title names the topic without stating the result."
const fixedTitle = rows[0].title
const finished = "The two slides are checked and the revenue title states the result."
const early = "The draft is ready."

function tool(id, name, input) {
  return { name: "scripted-tool.sse", fill: { id, name, input: JSON.stringify(JSON.stringify(input)) } }
}

function text(text) {
  return { name: "scripted-text.sse", fill: { text: JSON.stringify(text) } }
}

async function prepare(kit, cookie) {
  const { page } = kit
  await page.goto("/s")
  await page.locator("[data-editor-ready]").waitFor()
  const deck = new URL(page.url()).pathname.slice("/s/".length)
  const opened = { deck, cookie }
  const { fold } = await readDoom(kit, opened)
  const nodes = Object.values(fold.nodes)
  const first = nodes.find((node) => node.type === "slide").id
  const removes = nodes
    .filter((node) => node.parent?.id === first)
    .map((node) => `remove({ target: ${JSON.stringify(node.id)} })`)
    .join("\n")
  const call = await connectOutsideAgent(kit, cookie, "Board update fixture")
  const made = await call("execute", {
    deck,
    script: `
${removes}
const first = ${JSON.stringify(first)}
const second = insert({ kind: "slide", after: first })
const title = insert({ parent: first, kind: "text", textStyle: "title", text: "Quarterly revenue", box: { x: 120, y: 80, w: 1680, h: 140 } })
insert({ parent: first, kind: "text", textStyle: "bigNumber", text: "$42M", box: { x: 120, y: 340, w: 900, h: 240 } })
insert({ parent: first, kind: "text", textStyle: "body", text: "100% of quarterly plan", box: { x: 120, y: 640, w: 1300, h: 100 } })
insert({ parent: second, kind: "text", textStyle: "title", text: "${rows[1].title}", box: { x: 120, y: 80, w: 1680, h: 140 } })
insert({ parent: second, kind: "text", textStyle: "bigNumber", text: "72%", box: { x: 120, y: 340, w: 900, h: 240 } })
insert({ parent: second, kind: "text", textStyle: "body", text: "Share of growth from renewals", box: { x: 120, y: 640, w: 1300, h: 100 } })
;({ first, second, title })
`,
  })
  expect(made, JSON.stringify(made)).toMatchObject({ ok: true, problems: [] })
  expect((await call("stop_run", { deck, runId: made.runId })).ok).toBe(true)
  return { ...opened, ...made.result }
}

export default async function drive(kit) {
  const { signIn, page, aira, airaRoutes, capture, note } = kit
  const { cookie } = await signIn()
  const opened = await prepare(kit, cookie)
  const { deck, first, second, title } = opened
  await entries(page).first().click()
  const plan = (id, input) => tool(id, "airdesign_plan", input)
  aira([
    plan("plan", { brief, rows }),
    text(early),
    plan("check-first", { check: "s1", slide: first }),
    plan("check-second", { check: "s2", slide: second }),
    text("Both slides passed their checks."),
    text(JSON.stringify({ s1: [fault] })),
    tool("repair", "airdesign_execute", {
      deck,
      script: `update({ target: ${JSON.stringify(title)}, text: ${JSON.stringify(fixedTitle)} })`,
      summary: "State the revenue result",
    }),
    plan("recheck", { check: "s1", slide: first }),
    text(finished),
  ])

  const side = page.locator("[data-editor-panel]")
  const log = side.getByRole("log")
  const composer = side.getByRole("textbox", { name: airaCopy.askAira })
  const step = log.locator("[data-aira-review]")
  const requests = []
  const review = Promise.withResolvers()
  const repair = Promise.withResolvers()
  await page.route(`**${airaRoutes.turn.path}`, async (route) => {
    const body = route.request().postDataJSON()
    requests.push(body)
    if (body.review !== undefined) await review.promise
    if (body.messages?.at(-1)?.content?.includes?.(fault)) await repair.promise
    await route.continue()
  })

  await composer.fill("Check and finish the two slides in my board update.")
  await composer.press("Enter")
  await expect(step).toBeVisible()
  await expect(step).toHaveText(airaCopy.reviewingSlides(2))
  await expect(log.getByText(early, { exact: false })).toHaveCount(0)
  await expect(side.getByRole("button", { name: "Stop" })).toBeVisible()
  await expect.poll(() => requests.filter((body) => body.review !== undefined).length).toBe(1)
  const payload = requests.find((body) => body.review !== undefined)
  expect(payload).toEqual({
    deck,
    ask: expect.any(String),
    review: {
      brief,
      rows: rows.map(({ key, title }) => ({ key, title })),
      batches: rows.map(({ key }) => ({
        keys: [key],
        image: { type: "image", source: { type: "base64", media_type: "image/jpeg", data: expect.any(String) } },
      })),
    },
  })
  expect(requests.map((body) => body.messages?.at(-1)?.content)).toContain(
    "Rows s1, s2 are not checked. Check them, or leave them with a reason.",
  )
  const pictures = await page.evaluate(async (batches) => {
    return Promise.all(
      batches.map(async ({ image }) => {
        const picture = new Image()
        picture.src = `data:image/jpeg;base64,${image.source.data}`
        await picture.decode()
        const canvas = new OffscreenCanvas(picture.width, picture.height)
        const ctx = canvas.getContext("2d")
        ctx.drawImage(picture, 0, 0)
        return ctx
          .getImageData(0, 0, canvas.width, canvas.height)
          .data.some((channel, i) => i % 4 === 0 && channel < 128)
      }),
    )
  }, payload.review.batches)
  expect(pictures).toEqual([true, true])
  await capture("reviewing")
  note(
    "A tool-less reply triggered one continuation naming both unchecked rows. The two checks went through MCP and review sent two painted JPEGs without chat history.",
  )

  review.resolve()
  await expect(step).toHaveText(airaCopy.reviewFixes(1))
  await expect(side.locator('[data-plan-state="checking"]')).toContainText(fixedTitle)
  await expect(log.getByText(fault, { exact: false })).toHaveCount(0)
  await capture("review-finding")
  repair.resolve()
  await log.locator("[data-aira-summary]").getByRole("button", { name: airaCopy.showReply }).click()
  await expect(log.getByText(finished, { exact: true })).toBeVisible()
  await expect(side.locator('[data-plan-state="done"]')).toHaveCount(2)
  await expect(side.getByRole("button", { name: "Stop" })).toHaveCount(0)
  await entries(page).first().click()
  await expect(page.locator("[data-slide-box]").getByText(fixedTitle, { exact: true })).toBeVisible()
  expect((await readDoom(kit, opened)).fold.nodes[title].text.chars).toBe(fixedTitle)
  expect(requests.filter((each) => each.review !== undefined)).toHaveLength(1)
  expect(
    requests.some(({ messages }) => {
      const answer = messages?.at(-1)?.content?.find?.((block) => block.tool_use_id === "recheck")
      return Array.isArray(answer?.content) && answer.content.some((block) => block.type === "image")
    }),
  ).toBe(true)
  await capture("review-complete")
  note(
    "Review showed one compact finding count. Aira repaired the title, sent a fresh screenshot for the affected row, and ended with both rows checked. The updated title is saved in Postgres.",
  )
}
