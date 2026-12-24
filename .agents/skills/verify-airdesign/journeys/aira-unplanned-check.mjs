import { expect } from "@playwright/test"
import { airaCopy, airaFileCopy } from "../bin/product-copy.mjs"

const asked = "Make a 3-slide support capacity deck for the VP of Customer Operations."
const built = "The 3-slide deck is built."
const overlapping = "Call overtime when the backlog passes 300 tickets"

function tool(id, name, input) {
  return { name: "scripted-tool.sse", fill: { id, name, input: JSON.stringify(JSON.stringify(input)) } }
}

function text(said) {
  return { name: "scripted-text.sse", fill: { text: JSON.stringify(said) } }
}

function slideWith(at, title, lines) {
  const box = (y) => JSON.stringify({ x: 120 + (y === 360 ? 40 : 0), y, w: 1300, h: 100 })
  return [
    `const ${at.name} = insert({ kind: "slide", after: ${at.after} })`,
    `insert({ parent: ${at.name}, kind: "text", textStyle: "title", text: ${JSON.stringify(title)}, box: { x: 120, y: 80, w: 1680, h: 140 } })`,
    ...lines.map(
      ([said, y]) =>
        `insert({ parent: ${at.name}, kind: "text", textStyle: "body", text: ${JSON.stringify(said)}, box: ${box(y)} })`,
    ),
  ]
}

const build = [
  "const first = get({}).slides[0]",
  "const placed = get({ target: first }).nodes",
  'update({ target: placed.find((node) => node.role === "title").id, text: "Protect the 4-hour support SLA in January" })',
  'update({ target: placed.find((node) => node.role !== "title" && node.text !== undefined).id, text: "Staffing recommendation for January" })',
  ...slideWith({ name: "second", after: "first" }, "A flex partner covers 77% of the Jan 11 gap", [
    ["160 hours a week for two weeks, at $19,200 committed", 340],
  ]),
  ...slideWith({ name: "third", after: "second" }, overlapping, [
    ["Two hours above the line triggers 58 hours of overtime", 340],
    ["The migration can pause at the same threshold", 360],
  ]),
  "[first, second, third]",
].join("\n")

export default async function drive(kit) {
  const { signIn, page, aira, airaRoutes, capture, note } = kit
  await signIn()
  await page.goto("/s")
  await page.locator("[data-editor-ready]").waitFor()
  const deck = new URL(page.url()).pathname.slice("/s/".length)
  aira([tool("build", "airdesign_execute", { deck, script: build, summary: "Build the three slides" }), text(built)])

  const side = page.locator("[data-editor-panel]")
  const log = side.getByRole("log")
  const composer = side.getByRole("textbox", { name: airaCopy.askAira })
  const stopButton = side.getByRole("button", { name: "Stop" })
  const requests = []
  await page.route(`**${airaRoutes.turn.path}`, async (route) => {
    requests.push(route.request().postDataJSON())
    await route.continue()
  })

  await composer.fill(asked)
  await composer.press("Enter")
  await expect(stopButton).toHaveCount(0, { timeout: 60_000 })
  const summary = log.locator("[data-aira-summary]")
  await expect(summary).toBeVisible()
  await capture("end-summary")
  await summary.getByRole("button", { name: airaCopy.showReply }).click()
  await expect(summary.getByText(built)).toBeVisible()

  await expect(summary.locator("[data-aira-verdict]")).toHaveText(airaFileCopy.deck.runVerdict(0, 3, 0))
  await expect(summary).toContainText(overlapping)
  await expect(summary.getByText(airaFileCopy.deck.uncheckedSlide)).toHaveCount(2)
  await expect(summary.getByText(airaFileCopy.deck.slideProblems(1))).toHaveCount(1)
  await expect(log.locator("[data-aira-plan-rows]")).toHaveCount(0)
  expect(requests).toHaveLength(2)
  expect(requests.filter((body) => body.review !== undefined)).toHaveLength(0)
  note(
    "Aira built three slides with execute alone and ended its reply. The editor read the three changed slides once, sent no reminder or reviewer turn, and the summary lists all three as not checked.",
  )
}
