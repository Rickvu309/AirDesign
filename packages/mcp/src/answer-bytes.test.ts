import { readdirSync } from "node:fs"

import { callTool, guides, type Answer, type Session } from "@airdesign/agent"
import { evalDeckId, memoryDecks, suite } from "@airdesign/agent/testing/evals"
import { blocks, type Need, needs, styles } from "@airdesign/taste"
import { expect, it } from "vitest"

import { encode } from "./encode.js"

const sizeOf = (answer: Answer) => Buffer.byteLength(JSON.stringify(encode(answer)))

type SkillDetail = { readonly name: string; readonly ok: boolean }

async function largestAnswers(): Promise<{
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
  const session: Session = { agent: "eval", mint: () => `call${String((calls += 1))}` }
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
  for (const { name } of guides()) await call(decks, "airdesign_read_skill", { name })
  const library = blocks()
  const jobs = [...new Set(library.flatMap((block) => block.jobs))]
  for (const name of [
    ...Object.keys(needs),
    ...library.map((each) => each.name),
    ...jobs.map((job) => `jobs/${job}`),
  ]) {
    const detail = await call(decks, "airdesign_read_skill", { name: `kit/${name}` })
    skillDetails.push({ name, ok: detail.ok })
  }
  await call(decks, "airdesign_get_style", {})
  for (const { id: name } of styles) {
    const answer = await call(decks, "airdesign_get_style", { name })
    styleSizes[name] = sizeOf(answer)
  }
  return { largest, largestCalls, styleSizes, skillIndex, skillDetails }
}

const statedBytes = {
  airdesign_execute: 20_000,
  airdesign_get_app_state: 1_000,
  airdesign_get_style: 8_000,
  airdesign_read_skill: 24_000,
  airdesign_stop_run: 1_000,
  airdesign_undo_run: 1_000,
}

const warnedShare = 0.9

const answerSources = [
  new URL("../../agent/src/execute/", import.meta.url),
  new URL("../../agent/src/look/", import.meta.url),
  new URL("../../taste/files/", import.meta.url),
  new URL("../../taste/src/", import.meta.url),
]

const plannedBlocks = { prove: 55, explain: 40, compare: 28, plan: 25, show: 28, state: 24 } satisfies Record<
  Need,
  number
>
const withExtras = (planned: number) => Math.ceil(planned * 1.2)
const projectedShare = 0.7
const isEntry = (line: string) => /^- `[^/`]+` \((plot|grid|graph|sequence)\)/.test(line)

type KitPage = { readonly answer: Answer; readonly lines: readonly string[] }

async function kitPages(): Promise<{ readonly map: KitPage; readonly pages: readonly KitPage[] }> {
  const decks = memoryDecks(() => suite[0]!.task.deck())
  const session: Session = { agent: "eval", mint: () => "kit-index" }
  const read = async (name: string): Promise<KitPage> => {
    const answer = await callTool("airdesign_read_skill", { name }, session, decks)
    if (typeof answer.fields.text !== "string") throw new Error(`${name} must answer with its guide.`)
    return { answer, lines: answer.fields.text.split("\n") }
  }
  const map = await read("kit")
  const pages = await Promise.all(Object.keys(plannedBlocks).map((need) => read(`kit/${need}`)))
  return { map, pages }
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

const [measured, kit, executeSizes] = await Promise.all([largestAnswers(), kitPages(), executeFieldBytes()])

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
    expect(size, tool).toBeLessThanOrEqual(stated)
  }
})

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

it("fits each need's planned blocks and a fifth more at the longest entry in 70% of a kit answer", () => {
  const { map, pages } = kit
  const entries = pages.flatMap(({ lines }) => lines.filter(isEntry))
  expect(map.lines.filter(isEntry)).toEqual([])
  expect(sizeOf(map.answer)).toBeLessThanOrEqual(statedBytes.airdesign_read_skill * projectedShare)
  expect(entries).toHaveLength(blocks().length)
  const longest = entries.reduce((most, line) => (Buffer.byteLength(line) > Buffer.byteLength(most) ? line : most))
  const sizes = Object.entries(plannedBlocks).map(([need, planned], at) => {
    const { answer, lines } = pages[at]!
    const projected = [...lines.filter((line) => !isEntry(line)), ...Array<string>(withExtras(planned)).fill(longest)]
    const size = sizeOf({ ...answer, fields: { ...answer.fields, text: projected.join("\n") } })
    expect(size, need).toBeLessThanOrEqual(statedBytes.airdesign_read_skill * projectedShare)
    return `${need} ${String(size)}`
  })
  console.log(
    `kit map ${String(sizeOf(map.answer))} bytes; need pages with ${String(Buffer.byteLength(longest))}-byte entries: ${sizes.join(", ")}`,
  )
})

it("keeps the mean execute answer of the eval references 15% under its 340.82 bytes before answers were trimmed", () => {
  expect(executeSizes).toHaveLength(54)
  expect(executeSizes.reduce((sum, size) => sum + size, 0) / executeSizes.length).toBeLessThanOrEqual(340.82 * 0.85)
})
