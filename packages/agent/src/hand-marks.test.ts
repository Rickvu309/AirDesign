import { catalog, projectTools } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { foldToJson, testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import { callTool, type Answer, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const tools = Object.fromEntries(projectTools(catalog).map((tool) => [tool.op, tool.name])) as Record<string, string>
const start = () => doom.doomFromTree({ theme: testTheme, slides: [{ name: "One", children: [] }] }).doom

function agent() {
  const decks = memoryDecks(start)
  let minted = 0
  let calls = 0
  const session: Session = { agent: "marks", name: "marks", mint: () => `m${String((minted += 1))}` }
  const call = async (op: string, args: unknown): Promise<Answer> => {
    session.once = `marks-${String((calls += 1))}`
    return callTool(tools[op] ?? op, args, session, decks)
  }
  return { decks, call }
}

const built = `const s = get().slides[0]
insert({ kind: "block", block: "bar", parent: s, box: { x: 100, y: 100 } })
insert({ kind: "block", block: "kpi", parent: s, box: { x: 1000, y: 600 } })
insert({ parent: s, kind: "shape", shape: "rect", fill: "accent1", box: { x: 100, y: 800, w: 200, h: 100 } })`

const inBlock = (fold: doom.Doom, node: doom.Node): boolean =>
  node.type !== "slide" &&
  (doom.propOf(node, "origin") !== undefined ||
    (doom.parentOf(node) != null && inBlock(fold, fold.nodes.get(doom.parentOf(node)!.id)!)))

function withMarks(fold: doom.Doom): doom.Doom {
  const json = JSON.parse(JSON.stringify(foldToJson(fold))) as {
    rev: number
    nodes: Record<string, Record<string, unknown>>
    revs: Record<string, Record<string, number>>
  }
  for (const node of fold.nodes.values()) {
    if ((node.type !== "frame" && node.type !== "shape") || !inBlock(fold, node)) continue
    const hand = { ...(doom.propOf(node, "origin") === undefined ? {} : { block: true }), fills: true, opacity: true }
    json.nodes[node.id] = { ...json.nodes[node.id], hand }
    for (const field of Object.keys(hand)) json.revs[node.id] = { ...json.revs[node.id], [`hand.${field}`]: json.rev }
  }
  const read = doom.readFold(json)
  if (read === undefined) throw new Error("a deck with marks did not open")
  return read
}

const marksOf = (fold: doom.Doom) =>
  Object.fromEntries(
    [...fold.nodes.values()].flatMap((node) => {
      const hand = doom.propOf(node, "hand")
      return hand === undefined ? [] : [[node.id, hand]]
    }),
  )

const unmarked = (fold: doom.Doom) =>
  JSON.stringify(
    foldToJson({
      ...fold,
      nodes: new Map(
        [...fold.nodes].map(([id, node]) => {
          const { hand: _, ...rest } = node as doom.Node & { hand?: unknown }
          return [id, rest as doom.Node]
        }),
      ),
      revs: new Map(
        [...fold.revs].map(([id, revs]) => [
          id,
          new Map([...revs].filter(([key]) => doom.cellOf(key)?.kind !== "mark")),
        ]),
      ),
    }),
  )

const steps = [
  "get()",
  "const s = get().slides[0]; get({ target: s })",
  "const [bar, kpi] = get({ target: get().slides[0] }).children; get({ target: bar }); get({ target: kpi })",
  'const [, kpi] = get({ target: get().slides[0] }).children; update({ target: kpi, props: { value: "99%" } }); get({ target: kpi })',
  'const [bar] = get({ target: get().slides[0] }).children; const [first] = get({ target: bar }).children; update({ target: first, fill: "accent2" }); get({ target: bar })',
  "const [bar] = get({ target: get().slides[0] }).children; copy({ targets: [bar] }); get()",
  "const kids = get({ target: get().slides[0] }).children; remove({ target: kids[2] }); get()",
]

const unkept = (answer: Answer) => JSON.parse(JSON.stringify(answer).replaceAll(/ kept=[a-z,]+/gu, "")) as unknown

it("answers every read and write on a deck that carries marks as on the same deck without them, naming the kept fields", async () => {
  const plain = agent()
  const marked = agent()
  const made = await plain.call("execute", { script: 'createDeck({ name: "Marks", style: "consulting" })' })
  expect(await marked.call("execute", { script: 'createDeck({ name: "Marks", style: "consulting" })' })).toEqual(made)
  const deck = made.fields.deck as doom.NodeId & string
  const placed = await plain.call("execute", { deck, script: built })
  expect(placed.ok, JSON.stringify(placed.fields)).toBe(true)
  expect(await marked.call("execute", { deck, script: built })).toEqual(placed)
  const before = withMarks(marked.decks.decks.get(deck as never)!)
  marked.decks.decks.set(deck as never, before)
  const held = marksOf(before)
  expect(Object.keys(held).length).toBeGreaterThan(5)

  let named = 0
  for (const script of steps) {
    const answer = await plain.call("execute", { deck, script })
    expect(answer.ok, `${script}\n${JSON.stringify(answer.fields)}`).toBe(true)
    const seen = await marked.call("execute", { deck, script })
    named += JSON.stringify(seen).split(" kept=fill").length - JSON.stringify(answer).split(" kept=fill").length
    expect(unkept(seen), script).toEqual(unkept(answer))
  }
  expect(named).toBeGreaterThan(0)

  const after = marked.decks.decks.get(deck as never)!
  expect(unmarked(after)).toBe(unmarked(plain.decks.decks.get(deck as never)!))
  const kept = marksOf(after)
  for (const [id, hand] of Object.entries(held)) expect(kept[id], id).toMatchObject(hand as object)
  expect(Object.keys(kept).length).toBeGreaterThan(0)
})
