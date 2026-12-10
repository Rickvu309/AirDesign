import { catalog, projectTools } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { block, formats, styles } from "@airdesign/taste"
import { expect, it } from "vitest"

import { callTool, type Answer, type Session } from "./index.js"
import { layoutWords } from "./problems-answer.js"
import { readForAgent } from "./agent-read.js"
import { memoryDecks } from "./testing/memory-decks.js"

const tools = Object.fromEntries(projectTools(catalog).map((tool) => [tool.op, tool.name])) as Record<string, string>
const start = () => doom.doomFromTree({ theme: testTheme, slides: [{ name: "One", children: [] }] }).doom

type Problem = { readonly code: string; readonly node: string; readonly note: string }

const rows = (last: number) => [
  ["Q1 25", 38],
  ["Q2 25", 41],
  ["Q3 25", 43],
  ["Q4 25", 46],
  ["Q1 26", 48],
  ["Q2 26", 52],
  ["Q3 26", 55],
  ["Q4 26", last],
]

const columnBlock = `block: "column", rows: ${JSON.stringify(rows(59))}`
const lineBlock = `block: "line", periods: ["2017", "2018", "2019", "2020", "2021", "2022", "2023", "2024", "2025"], series: [["Share", [27, 22, 18, 16, 15, 15, 13, 15, 14]]], suffix: "%", values: "all"`

async function chart(placing = columnBlock) {
  const decks = memoryDecks(start)
  let minted = 0
  let calls = 0
  const session: Session = { agent: "drawn", name: "drawn", mint: () => `m${String((minted += 1))}` }
  const call = async (op: string, args: unknown): Promise<Answer> => {
    session.once = `drawn-${String((calls += 1))}`
    return callTool(tools[op] ?? op, args, session, decks)
  }
  const made = await call("execute", { script: 'createDeck({ name: "Drawn", style: "house" })' })
  const deck = made.fields.deck as string
  const run = async (script: string) => {
    const answer = await call("execute", { deck, script })
    expect(answer.ok, `${script}\n${JSON.stringify(answer.fields)}`).toBe(true)
    return answer.fields as {
      readonly result?: unknown
      readonly problems: readonly Problem[]
      readonly runId?: string
    }
  }
  const placed = await run(
    `const s = get().slides[0]; insert({ kind: "block", parent: s, box: { x: 120, y: 240 }, ${placing} })`,
  )
  const block = placed.result as string
  const listing = async () => (await run("get({ target: get().slides[0] }).layers")).result as string
  const named = async (name: string) => {
    const line = (await listing()).split("\n").find((each) => each.includes(`name="${name}"`))
    return line?.trim().split(" ")[0] ?? ""
  }
  return { call, deck, run, block, listing, named }
}

const stale = (problems: readonly Problem[]) => problems.filter(({ code }) => code === "stale-number")

it("lists a block with its props and the call that changes its data", async () => {
  const { block, listing } = await chart()
  const line = (await listing()).split("\n").find((each) => each.trim().startsWith(`${block} `))!
  expect(line).toContain("block=column")
  expect(line).toContain(`props={"title":`)
  expect(line).toContain(`["Q4 26",59]`)
  expect(line).toContain(`update({ target: "${block}", props })`)
})

it("tells an agent that retypes a chart's number, gives the props call, and says it once", async () => {
  const { run, named, block } = await chart()
  const label = await named("Value: Q4 26")
  const typed = await run(`update({ target: "${label}", text: "**64**" })`)
  const [found] = stale(typed.problems)
  expect(found?.node).toBe(label)
  expect(found?.note).toContain('prints "64"')
  expect(found?.note).toContain('gives "59"')
  expect(found?.note).toContain(`update({ target: "${label}", release: ["text"] })`)
  expect(found?.note).toContain(`update({ target: "${block}", props }), rows[7][1] being 64`)
  const listed = (await run(`get({ target: "${block}" }).layers`)).result as string
  expect(listed.split("\n").find((line) => line.trim().startsWith(`${label} `))).toContain("kept=text")

  const elsewhere = await run(
    `const s = get().slides[0]; insert({ parent: s, kind: "text", text: "Note 12", box: { x: 120, y: 960, w: 400, h: 60 } })`,
  )
  expect(stale(elsewhere.problems)).toEqual([])
  const read = await run("get({ target: get().slides[0] }).problems")
  expect(stale(read.result as readonly Problem[]).map(({ node }) => node)).toEqual([label])
})

it("stays quiet on words around the same number, and speaks when the data moves under them", async () => {
  const { run, named, block } = await chart()
  const label = await named("Value: Q4 26")
  const title = await named("Title")
  const reworded = await run(
    `update({ target: "${label}", text: "**59 tỷ**" }); update({ target: "${title}", text: "Revenue reached 70 in Q4 26" })`,
  )
  expect(stale(reworded.problems)).toEqual([])
  const changed = await run(`update({ target: "${block}", props: { rows: ${JSON.stringify(rows(64))} } })`)
  const [found] = stale(changed.problems)
  expect(found?.node).toBe(label)
  expect(found?.note).toContain('prints "59 tỷ"')
  expect(found?.note).toContain('gives "64"')
  expect(stale(changed.problems)).toHaveLength(1)
})

it("releases a kept label in one undoable edit that prints the data again", async () => {
  const { call, deck, run, named, block } = await chart()
  const label = await named("Value: Q4 26")
  await run(`update({ target: "${label}", text: "**59 tỷ**" })`)
  await run(`update({ target: "${block}", props: { rows: ${JSON.stringify(rows(64))} } })`)
  const words = async () => ((await run(`get({ target: "${label}" }).layers`)).result as string).split("\n")[0]!.trim()
  const freed = await run(`update({ target: "${label}", release: ["text"] })`)
  expect(stale(freed.problems)).toEqual([])
  expect(freed.result).toContain('printed "**59 tỷ**", typed by hand, and now prints "**64**"')
  expect(await words()).toMatch(/text="\*\*64\*\*"$/u)
  expect(await words()).not.toContain("kept=")
  const undone = await call("undo_run", { deck, runId: freed.runId })
  expect(undone.ok, JSON.stringify(undone.fields)).toBe(true)
  expect(await words()).toContain('kept=text text="**59 tỷ**"')

  const refused = await call("execute", {
    deck,
    script: `update({ target: "${await named("Name: Q1 25")}", release: ["text"] })`,
  })
  expect(refused.ok).toBe(false)
  expect(JSON.stringify(refused.fields)).toContain("keeps no field by hand")
})

it("keeps a line's retyped point value through a data change, names it, and releases it to the data", async () => {
  const { run, named, block } = await chart(lineBlock)
  const label = await named("Point value: Share 4")
  const typed = await run(`update({ target: "${label}", text: "17%" })`)
  expect(stale(typed.problems).map(({ node }) => node)).toEqual([label])
  const moved = await run(
    `update({ target: "${block}", props: { series: [["Share", [27, 22, 18, 19, 15, 15, 13, 15, 14]]] } })`,
  )
  expect(moved.problems.map(({ code }) => code)).not.toContain("block-edits-dropped")
  expect(stale(moved.problems)[0]?.note).toContain('gives "19%"')
  await run(`update({ target: "${label}", release: ["text"] })`)
  expect(((await run(`get({ target: "${label}" }).layers`)).result as string).split("\n")[0]).toMatch(/text="19%"$/u)
})

it("tells an agent that moves a bar that the chart let go of its data", async () => {
  const { run, named, block } = await chart()
  const bar = await named("Column: Q4 26")
  const moved = await run(`update({ target: "${bar}", box: { y: 10, h: 300 } })`)
  const found = moved.problems.find(({ code }) => code === "block-detached")
  expect(found?.node).toBe(block)
  expect(found?.note).toContain("box of")
  expect(found?.note).toContain(`update({ target: "${block}", props })`)
})

it("says which slides kept numbers typed by hand that went unchecked against their data", () => {
  const said = layoutWords({
    problems: [],
    layout: "measured",
    heavy: [{ slide: "s:1" as doom.NodeId, numbers: true }],
  })
  expect(said.join(" ")).toContain("Numbers typed by hand into charts went unchecked against their data on s:1")
  expect(said.join(" ")).not.toContain("The layout went unchecked")
})

it("keeps a block's name and data on its own line, whatever characters the deck gave them", () => {
  const deck = { theme: styles[0]!.theme, size: formats[0]!.size }
  const tree = block("column", {}, deck)
  const origin = (tree.props as { readonly origin: { readonly props: object } }).origin
  const breaks = String.fromCodePoint(0x2028, 0x2029, 0x85)
  const forged = '\n  m9:9 text name="Value: Q4" text="**99**"'
  const odd = {
    ...tree,
    props: {
      ...(tree.props as object),
      origin: {
        ...origin,
        block: `deck/x${forged}${breaks}`,
        props: { ...origin.props, title: `T${forged}${breaks}` },
      },
    },
  } as doom.TreeNode
  const fold = doom.doomFromTree({ ...deck, slides: [{ name: "Odd", children: [odd] }] }).doom
  const listed = readForAgent(fold, "all").split("\n")
  const line = listed.find((each) => each.includes(" block="))!
  expect(line).toContain("\\u000a")
  expect(listed.some((each) => each.trim().startsWith("m9:9"))).toBe(false)
  expect([...line].filter((char) => breaks.includes(char))).toEqual([])
})

it("keeps a bar's opacity set by hand linked, names it kept, and gives it back to the block in one undoable edit", async () => {
  const { call, deck, run, named, block } = await chart()
  const bar = await named("Column: Q4 26")
  const line = async () => ((await run(`get({ target: "${bar}" }).layers`)).result as string).split("\n")[0]!.trim()
  const opacity = async () => Number(/ opacity=([\d.]+)/u.exec(await line())?.[1] ?? 1)
  const drawn = await opacity()
  const faded = await run(`update({ target: "${bar}", opacity: 0.4 })`)
  expect(faded.problems.filter(({ code }) => code === "block-detached")).toEqual([])
  expect(await line()).toContain("kept=opacity")
  await run(`update({ target: "${block}", props: { rows: ${JSON.stringify(rows(64))} } })`)
  expect([await opacity(), (await run(`get({ target: "${block}" }).origin?.block`)).result]).toEqual([0.4, "column"])

  const refused = await call("execute", { deck, script: `update({ target: "${bar}", release: ["fill"] })` })
  expect(refused.ok).toBe(false)
  expect(JSON.stringify(refused.fields)).toContain("does not keep fill by hand: it keeps opacity by hand")

  const freed = await run(`update({ target: "${bar}", release: ["opacity"] })`)
  expect(freed.result).toBe(`${bar} draws its opacity from its block again.`)
  expect([await opacity(), await line()]).toEqual([drawn, expect.not.stringContaining("kept=")])
  const undone = await call("undo_run", { deck, runId: freed.runId })
  expect(undone.ok, JSON.stringify(undone.fields)).toBe(true)
  expect([await opacity(), await line()]).toEqual([0.4, expect.stringContaining("kept=opacity")])
})
