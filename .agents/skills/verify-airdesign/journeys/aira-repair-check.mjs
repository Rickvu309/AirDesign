import { expect } from "@playwright/test"
import { airaCopy, airaFileCopy } from "../bin/product-copy.mjs"
import { readDoom } from "../look/doom-deck.mjs"
import { slideIds } from "../look/doom-slides.mjs"

const asked = "Make a one-slide revenue summary for the board."
const title = "Revenue met the quarterly plan"
const finished = "The revenue slide is built and checked."
const brief = { audience: "Board", answer: "Revenue met plan", style: "Quiet" }

function tool(id, name, input) {
  return { name: "scripted-tool.sse", fill: { id, name, input: JSON.stringify(JSON.stringify(input)) } }
}

function text(said) {
  return { name: "scripted-text.sse", fill: { text: JSON.stringify(said) } }
}

const checkResult = (body, id) =>
  body.messages?.at(-1)?.content?.find?.((block) => block.type === "tool_result" && block.tool_use_id === id)

export default async function drive(kit) {
  const { signIn, page, aira, airaRoutes, capture, note } = kit
  const { cookie } = await signIn()
  await page.goto("/s")
  await page.locator("[data-editor-ready]").waitFor()
  const deck = new URL(page.url()).pathname.slice("/s/".length)
  const [slide] = await slideIds(kit, { deck, cookie })
  const target = JSON.stringify(slide)
  const named = `get({ target: ${target} }).nodes.find((node) => node.text === ${JSON.stringify(title)}).id`
  const plan = (id, input) => tool(id, "airdesign_plan", input)
  const edit = (id, script, summary) => tool(id, "airdesign_execute", { deck, script, summary })
  aira([
    plan("plan", { brief, rows: [{ key: "revenue", job: "results", title }] }),
    edit(
      "build",
      `for (const child of get({ target: ${target} }).children) remove({ target: child })
insert({ parent: ${target}, kind: "text", textStyle: "title", text: ${JSON.stringify(title)}, box: { x: 1850, y: 80, w: 1200, h: 150 } })`,
      "Add the revenue title",
    ),
    plan("check_first", { check: "revenue", slide }),
    edit("repair", `update({ target: ${named}, box: { x: 120 } })`, "Move the title into view"),
    plan("check_again", { check: "revenue", slide }),
    text(finished),
  ])

  const side = page.locator("[data-editor-panel]")
  const log = side.getByRole("log")
  const composer = side.getByRole("textbox", { name: airaCopy.askAira })
  const requests = []
  await page.route(`**${airaRoutes.turn.path}`, async (route) => {
    requests.push(route.request().postDataJSON())
    await route.continue()
  })

  await composer.fill(asked)
  await composer.press("Enter")
  await expect(side.getByRole("button", { name: "Stop" })).toHaveCount(0, { timeout: 60_000 })
  const summary = log.locator("[data-aira-summary]")
  await expect(summary).toBeVisible()
  await capture("repaired-summary")

  const reading = (id) => {
    const result = requests.map((body) => checkResult(body, id)).find(Boolean)
    const said = result?.content?.find?.((block) => block.type === "text")?.text ?? "{}"
    return { ...JSON.parse(said), image: result?.content?.some?.((block) => block.type === "image") === true }
  }
  const failed = reading("check_first")
  expect(failed).toMatchObject({ key: "revenue", state: "checking", looked: true, image: true })
  expect(failed.problems.length).toBeGreaterThan(0)
  expect(reading("check_again")).toMatchObject({
    key: "revenue",
    state: "done",
    problems: [],
    looked: true,
    image: true,
  })
  await expect(summary.locator("[data-aira-verdict]")).toHaveText(airaFileCopy.deck.runVerdict(1, 1, 1))
  expect(requests).toHaveLength(6)
  expect(requests.filter((body) => body.review !== undefined)).toHaveLength(0)

  const saved = Object.values((await readDoom(kit, { deck, cookie })).fold.nodes).find(
    (node) => node.text?.chars === title,
  )
  expect(saved?.box.x).toBe(120)
  note(
    "Aira planned one slide, built it with its title off the edge, checked it and got the measured problem with a screenshot, moved the title back, checked again and passed. The run ended on Aira's own reply with no reviewer or reminder turn, and the saved title sits at x 120.",
  )
}
