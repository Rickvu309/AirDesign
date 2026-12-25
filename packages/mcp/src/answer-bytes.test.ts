import { readdirSync } from "node:fs"

import { callTool, guide, guides, type Answer, type Session } from "@airdesign/agent"
import { evalDeckId, memoryDecks, suite } from "@airdesign/agent/testing/evals"
import { type Product, products } from "@airdesign/doom"
import { blocks, type Need, styles } from "@airdesign/taste"
import { expect, it } from "vitest"

import { encode } from "./encode.js"

const sizeOf = (answer: Answer) => Buffer.byteLength(JSON.stringify(encode(answer)))

type SkillDetail = { readonly name: string; readonly ok: boolean }

async function largestAnswers(kitPageNames: Iterable<string>): Promise<{
  readonly largest: Readonly<Record<string, number>>
  readonly largestCalls: Readonly<Record<string, unknown>>
  readonly styleSizes: Readonly<Record<string, number>>
  readonly skillIndex: Answer
  readonly skillDetails: readonly SkillDetail[]
}> {
  const largest: Record<string, number> = {}
  const largestCalls: Record<string, unknown> = {}
  const styleSizes: Record<string, number> = {}
  const skillDetails: SkillDetail[] = []
  let calls = 0
  const session: Session = { agent: "eval", guided: true, mint: () => `call${String((calls += 1))}` }
  const call = async (decks: ReturnType<typeof memoryDecks>, name: string, raw: unknown) => {
    const answer = await callTool(name, raw, session, decks)
    const size = sizeOf(answer)
    if (size > (largest[name] ?? 0)) {
      largest[name] = size
      largestCalls[name] = raw
    }
    return answer
  }
  for (const row of suite) {
    for (const attempt of [row.reference, row.wrong.attempt]) {
      const start = row.task.deck()
      const decks = memoryDecks(() => start, new Map([[evalDeckId, start]]))
      const runs = new Set<string>()
      for (const step of attempt) {
        const answer = await call(decks, step.name, step.raw)
        if (typeof answer.fields.runId === "string") runs.add(answer.fields.runId)
      }
      await call(decks, "airdesign_get_app_state", {})
      await call(decks, "airdesign_execute", { deck: evalDeckId, script: "get()" })
      await call(decks, "airdesign_execute", { deck: evalDeckId, script: "get().layers" })
      for (const runId of runs) await call(decks, "airdesign_undo_run", { deck: evalDeckId, runId })
    }
  }
  const decks = memoryDecks(() => suite[0]!.task.deck())
  const skillIndex = await call(decks, "airdesign_read_skill", {})
  for (const { name } of guides("deck")) await call(decks, "airdesign_read_skill", { name })
  const library = blocks()
  const jobs = [...new Set(library.flatMap((block) => block.jobs))]
  for (const name of [...kitPageNames, ...library.map((each) => each.name), ...jobs.map((job) => `jobs/${job}`)]) {
    const detail = await call(decks, "airdesign_read_skill", { name: `kit/${name}` })
    skillDetails.push({ name, ok: detail.ok })
  }
  const searched = memoryDecks(() => suite[0]!.task.deck(), new Map([[evalDeckId, suite[0]!.task.deck()]]))
  const asks = [
    ...library.flatMap(({ name, purpose }) => [name, purpose]),
    ...styles.map(({ id }) => id),
    ...guides("deck").map(({ name }) => name),
    library.map(({ name }) => name).join(" "),
  ]
  for (const query of asks)
    await call(searched, "airdesign_execute", { deck: evalDeckId, script: `find({ query: ${JSON.stringify(query)} })` })
  await call(decks, "airdesign_get_style", {})
  for (const { id: name } of styles) {
    const answer = await call(decks, "airdesign_get_style", { name })
    styleSizes[name] = sizeOf(answer)
  }
  return { largest, largestCalls, styleSizes, skillIndex, skillDetails }
}

const statedBytes = {
  airdesign_execute: 27_000,
  airdesign_get_app_state: 1_000,
  airdesign_get_style: 8_000,
  airdesign_read_skill: 28_000,
  airdesign_stop_run: 1_000,
  airdesign_undo_run: 1_000,
}

const capReasons: Readonly<Record<string, string>> = {
  airdesign_execute:
    "service cards draw a tile, an icon and name, role and technology lines, and a numbered walkthrough draws a step marker with its action and protocol (largest: dynamic-view-banking-sign-in get(), 26,143 bytes); a cleanup unit folds those lines into one text layer in the shared service tile and returns the cap to 24,000",
  airdesign_read_skill:
    "execute teaches every operation in one page, so each new operation adds a line to it and one pull request must not cut another's words to fit (22,858 bytes when the cap rose from 24,000); topic and kit pages keep their share of pageBytes",
}

const pageBytes = 24_000

const warnedShare = 0.9

const answerSources = [new URL("../../taste/files/", import.meta.url), new URL("../../taste/src/", import.meta.url)]

const plannedNeeds = { prove: 55, explain: 40, compare: 38, plan: 35, show: 28, state: 24 } satisfies Record<
  Need,
  number
>
const plannedBlocks = new Map(Object.entries({ ...plannedNeeds, "architecture-diagrams": 15 }))
const withExtras = (planned: number) => Math.ceil(planned * 1.2)
const projectedShare = 0.7
const entry = /^- `([^/`]+)` \((plot|grid|graph|sequence)\)/
const familyLink = /^- .+ \((\d+) blocks?\)\. Read `kit\/([a-z0-9-]+)`\.$/

type KitPage = { readonly answer: Answer; readonly lines: readonly string[] }

async function kitPages() {
  const decks = memoryDecks(() => suite[0]!.task.deck())
  const session: Session = { agent: "eval", mint: () => "kit-index" }
  const read = async (name: string): Promise<KitPage> => {
    const answer = await callTool("airdesign_read_skill", { name }, session, decks)
    if (typeof answer.fields.text !== "string") throw new Error(`${name} must answer with its guide.`)
    return { answer, lines: answer.fields.text.split("\n") }
  }
  const readPage = async (name: string): Promise<[string, KitPage]> => [name, await read(`kit/${name}`)]
  const [map, needs] = await Promise.all([read("kit"), Promise.all(Object.keys(plannedNeeds).map(readPage))])
  const familyCounts = new Map<string, number>()
  for (const [, { lines }] of needs) {
    for (const line of lines) {
      const [, count, name] = familyLink.exec(line) ?? []
      if (name === undefined) continue
      familyCounts.set(name, Number(count) + (familyCounts.get(name) ?? 0))
    }
  }
  const families = await Promise.all([...familyCounts.keys()].map(readPage))
  return { map, pages: new Map([...needs, ...families]), familyCounts }
}

async function executeFieldBytes(): Promise<readonly number[]> {
  const sizes: number[] = []
  for (const row of suite) {
    let calls = 0
    const session: Session = { agent: "eval", mint: () => `call${String((calls += 1))}` }
    const start = row.task.deck()
    const decks = memoryDecks(() => start, new Map([[evalDeckId, start]]))
    for (const step of row.reference) {
      const answer = await callTool(step.name, step.raw, session, decks)
      if (step.name === "airdesign_execute") sizes.push(Buffer.byteLength(JSON.stringify(answer.fields)))
    }
  }
  return sizes
}

const kit = await kitPages()
const [measured, executeSizes] = await Promise.all([largestAnswers(kit.pages.keys()), executeFieldBytes()])

it("keeps the largest answer of each tool on the eval decks under its stated size", () => {
  expect(JSON.stringify(encode(measured.skillIndex))).not.toContain("principles/")
  for (const { name, ok } of measured.skillDetails) expect(ok, name).toBe(true)
  expect(Object.keys(measured.largest).sort()).toEqual(Object.keys(statedBytes))
  for (const [tool, stated] of Object.entries(statedBytes)) {
    const size = measured.largest[tool]!
    if (size > stated * warnedShare) {
      const input = JSON.stringify(measured.largestCalls[tool]).slice(0, 80)
      console.warn(
        `${tool} ${input} answers ${String(size)} bytes, ${String(Math.round((100 * size) / stated))}% of its ${String(stated)}-byte cap.`,
      )
    }
    expect(
      size,
      `${tool} over its ${String(stated)}-byte cap${tool in capReasons ? `: ${capReasons[tool]}` : ""}`,
    ).toBeLessThanOrEqual(stated)
  }
})

const carriedCap = 74_000

const playbooks = {
  deck: "new-deck",
  page: "new-page",
} as const satisfies Readonly<Record<Product, string>>

it.each(products)(
  "keeps the guides an agent gets at once on a %s, in one answer, under their stated size",
  async (product) => {
    const decks = memoryDecks(() => suite[0]!.task.deck())
    const outside: Session = { agent: "outside", mint: () => "carried" }
    const carried = ["air-mode", playbooks[product], "execute", "look"]
    for (const name of carried) {
      const answer = await callTool("airdesign_read_skill", { name: `${product}/${name}` }, outside, decks)
      for (const each of carried) expect(answer.fields.text, name).toContain(guide(each, product)!.markdown)
      expect(
        sizeOf(answer),
        `${name}: the four guides together must fit execute and look each at the ${String(statedBytes.airdesign_read_skill)}-byte read_skill cap`,
      ).toBeLessThanOrEqual(carriedCap)
    }
  },
)

it.each(products)(
  "keeps every guide on a %s under the read_skill cap, and studio and recipes at most half full",
  async (product) => {
    const decks = memoryDecks(() => suite[0]!.task.deck())
    const half = /^(studio|products?|mechanisms?)(-|$)/
    const pages = guides(product)
    expect(pages.filter(({ name }) => half.test(name)).length).toBeGreaterThan(1)
    for (const { name } of pages) {
      const raw = { name: `${product}/${name}` }
      const answer = await callTool(
        "airdesign_read_skill",
        raw,
        { agent: "eval", guided: true, mint: () => "one" },
        decks,
      )
      expect(sizeOf(answer), name).toBeLessThanOrEqual(
        half.test(name) ? pageBytes / 2 : statedBytes.airdesign_read_skill,
      )
    }
  },
)

it("keeps every style answer at least 20% under its cap", () => {
  const cap = statedBytes.airdesign_get_style
  console.log(
    `style answers: ${Object.entries(measured.styleSizes)
      .map(([name, size]) => `${name} ${String(size)}`)
      .join(", ")}`,
  )
  for (const [name, size] of Object.entries(measured.styleSizes)) expect(size, name).toBeLessThanOrEqual(cap * 0.8)
})

it("builds its answers from the guide and taste folders, so a change there runs it in the gate", () => {
  for (const folder of answerSources) expect(readdirSync(folder), folder.pathname).not.toEqual([])
})

it("fits each need and family's planned blocks and a fifth more at the longest entry in 70% of a kit answer", () => {
  const { map, pages, familyCounts } = kit
  const entries = [...pages.values()].flatMap(({ lines }) => lines.filter((line) => entry.test(line)))
  const limit = pageBytes * projectedShare
  expect(map.lines.filter((line) => entry.test(line))).toEqual([])
  expect(sizeOf(map.answer)).toBeLessThanOrEqual(limit)
  expect(entries.map((line) => entry.exec(line)?.[1]).sort()).toEqual(
    blocks()
      .filter(({ offered }) => offered)
      .map(({ name }) => name)
      .sort(),
  )
  for (const name of plannedBlocks.keys()) expect(pages.has(name), name).toBe(true)
  const longest = entries.reduce((most, line) => (Buffer.byteLength(line) > Buffer.byteLength(most) ? line : most))
  const sizes = [...pages].map(([name, { answer, lines }]) => {
    const headings = lines.filter((line) => !entry.test(line))
    const count = lines.length - headings.length
    const listed = familyCounts.get(name)
    if (listed !== undefined) expect(count, name).toBe(listed)
    const planned = Math.max(count, plannedBlocks.get(name) ?? 0)
    const projected = [...headings, ...Array<string>(withExtras(planned)).fill(longest)]
    const size = sizeOf({ ...answer, fields: { ...answer.fields, text: projected.join("\n") } })
    expect(size, name).toBeLessThanOrEqual(limit)
    return `${name} (${String(planned)}) ${String(size)}`
  })
  console.log(
    `kit map ${String(sizeOf(map.answer))} bytes; kit pages with ${String(Buffer.byteLength(longest))}-byte entries: ${sizes.join(", ")}`,
  )
})

it("keeps the mean execute answer of the eval references 15% under its 340.82 bytes before answers were trimmed", () => {
  const steps = suite.flatMap(({ reference }) => reference).filter(({ name }) => name === "airdesign_execute")
  expect(executeSizes).toHaveLength(steps.length)
  expect(executeSizes.reduce((sum, size) => sum + size, 0) / executeSizes.length).toBeLessThanOrEqual(340.82 * 0.85)
})
