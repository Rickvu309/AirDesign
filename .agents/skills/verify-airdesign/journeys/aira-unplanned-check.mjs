import { expect } from "@playwright/test"
import { airaCopy } from "../bin/product-copy.mjs"
import { readDoom } from "../look/doom-deck.mjs"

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

const gateWords = (said) => typeof said === "string" && said.startsWith("Rows ") && said.includes(" are not checked")

export default async function drive(kit) {
  const { signIn, page, aira, airaRoutes, capture, note } = kit
  const { cookie } = await signIn()
  await page.goto("/s")
  await page.locator("[data-editor-ready]").waitFor()
  const deck = new URL(page.url()).pathname.slice("/s/".length)
  aira([tool("build", "airdesign_execute", { deck, script: build, summary: "Build the three slides" }), text(built)])

  const side = page.locator("[data-editor-panel]")
  const log = side.getByRole("log")
  const composer = side.getByRole("textbox", { name: airaCopy.askAira })
  const stopButton = side.getByRole("button", { name: "Stop" })
  const requests = []
  const gate = Promise.withResolvers()
  await page.route(`**${airaRoutes.turn.path}`, async (route) => {
    const body = route.request().postDataJSON()
    requests.push(body)
    if (gateWords(body.messages?.at(-1)?.content)) await gate.promise
    await route.continue()
  })
  const gateText = () => requests.map(({ messages }) => messages?.at(-1)?.content).find(gateWords)

  await composer.fill(asked)
  await composer.press("Enter")
  await expect(log.getByText(built).first()).toBeVisible()
  await expect
    .poll(async () => gateText() !== undefined || (await stopButton.count()) === 0, { timeout: 30_000 })
    .toBe(true)
  const keys = gateText()?.slice("Rows ".length, gateText().indexOf(" are not checked")).split(", ") ?? []
  if (keys.length > 0) {
    await expect(side.locator("[data-aira-plan]")).toBeVisible()
    await capture("checking-changed-slides")
    const plan = (id, input) => tool(id, "airdesign_plan", input)
    aira([
      plan("check-one", { check: keys[0], slide: keys[0] }),
      plan("check-two", { check: keys[1], slide: keys[1] }),
      text(built),
      text(built),
      text("{}"),
    ])
    gate.resolve()
    await expect(log.locator("[data-aira-summary]")).toBeVisible({ timeout: 60_000 })
  }
  await expect(stopButton).toHaveCount(0, { timeout: 60_000 })
  await capture("end-summary")

  const slides = Object.values((await readDoom(kit, { deck, cookie })).fold.nodes)
    .filter((node) => node.type === "slide")
    .map((node) => node.id)
  expect(gateText()).toBe(`Rows ${slides.join(", ")} are not checked. Check them, or leave them with a reason.`)
  const summary = log.locator("[data-aira-summary]")
  await expect(summary).toContainText(airaCopy.slidesChecked(2))
  await expect(summary).toContainText(airaCopy.slidesUnfinished(1))
  await expect(summary).toContainText(overlapping)
  await expect(log.locator("[data-aira-outline]")).toHaveCount(0)
  const reviews = requests.filter((body) => body.review !== undefined)
  expect(reviews).toHaveLength(1)
  expect(reviews[0].review.rows.map(({ key }) => key)).toEqual(slides)
  expect(reviews[0].review.batches.flatMap(({ keys: reviewed }) => reviewed)).toEqual(slides.slice(0, 2))
  note(
    "Aira built three slides with execute alone and ended its reply. The editor named the three changed slides, read each one's title and measured problems, and sent one continuation naming them. Two checks passed with screenshots; the slide with overlapping text was left not finished after the second continuation. The reviewer saw the two checked slides and the summary counts 2 checked, 1 not finished, with no outline card.",
  )
}
