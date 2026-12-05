import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { catalog, projectTools, type DeckId } from "@airdesign/catalog"
import fc from "fast-check"
import { expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const names = Object.fromEntries(projectTools(catalog).map((tool) => [tool.op, tool.name])) as Record<string, string>
const kinds = ["text", "shape", "frame"] as const
const base: Readonly<Record<(typeof kinds)[number], Readonly<Record<string, unknown>>>> = {
  text: { text: "Hi" },
  shape: {},
  frame: {},
}

const number = fc.oneof(
  fc.double({ noNaN: false }),
  fc.constantFrom(Number.NaN, Infinity, -Infinity, -0, 1e9, -1e9, 1e9 + 1, 359.95, -180, 720.04),
  fc.integer({ min: -5000, max: 5000 }),
)
const leaf = fc.oneof(number, fc.string({ maxLength: 12 }), fc.boolean(), fc.constant(null))
const value = fc.oneof(
  { weight: 4, arbitrary: leaf },
  { weight: 1, arbitrary: fc.array(leaf, { maxLength: 3 }) },
  {
    weight: 1,
    arbitrary: fc.dictionary(fc.constantFrom("x", "y", "w", "h", "kind", "color", "angle"), leaf, { maxKeys: 4 }),
  },
)

function literal(raw: unknown): string {
  if (typeof raw === "number") {
    if (Number.isNaN(raw)) return "NaN"
    if (raw === Infinity) return "Infinity"
    if (raw === -Infinity) return "-Infinity"
    if (Object.is(raw, -0)) return "-0"
    return String(raw)
  }
  if (Array.isArray(raw)) return `[${raw.map(literal).join(", ")}]`
  if (typeof raw === "object" && raw !== null)
    return `{ ${Object.entries(raw)
      .map(([key, each]) => `${JSON.stringify(key)}: ${literal(each)}`)
      .join(", ")} }`
  return JSON.stringify(raw)
}

const ask = fc.constantFrom(...kinds).chain((kind) =>
  fc.record({
    kind: fc.constant(kind),
    rotation: number,
    fields: fc.option(
      fc
        .tuple(fc.constantFrom(...doom.lookFieldsOf("insert", kind)), value)
        .map(([field, each]) => ({ [field]: each })),
      { nil: {} },
    ),
  }),
)

it("lands every agent value inside the canvas domain or refuses it, never failing inside", async () => {
  const session: Session = { agent: "aira", mint: () => "m1" }
  const decks = memoryDecks(
    () => doom.doomFromTree({ theme: testTheme, slides: [{ name: "Title", children: [] }] }).doom,
  )
  let calls = 0
  const call = (op: string, args: unknown) => {
    calls += 1
    session.once = `once${String(calls)}`
    return callTool(names[op] ?? op, args, session, decks)
  }
  const made = await call("execute", { script: "createDeck()" })
  const { deck, slides } = made.fields as { deck: DeckId; slides: string[] }
  await fc.assert(
    fc.asyncProperty(ask, async ({ kind, rotation, fields }) => {
      const sent = { ...base[kind], kind, parent: slides[0], box: { x: 10, y: 10, w: 100, h: 40 }, rotation, ...fields }
      const answer = await call("execute", { deck, script: `insert(${literal(sent)})` })
      const result = answer.fields as Record<string, unknown>
      if (result.ok !== true) {
        expect(result.refusal, JSON.stringify(result)).not.toBe("server")
        if (result.refusal === "field") expect(typeof result.field).toBe("string")
        return
      }
      const fold = decks.decks.get(deck)
      if (fold === undefined) throw new Error("no deck")
      for (const [id, node] of fold.nodes) {
        const stored = doom.readStoredNode(id, JSON.parse(JSON.stringify(node)), doom.revsToJson(fold.revs.get(id)))
        expect(stored?.node, `${id} stores as it reads`).toEqual(node)
      }
      const made = fold.nodes.get(result.result as doom.NodeId)
      const box = made === undefined ? undefined : (made as { box?: { rotation: number } }).box
      const turned = "rotation" in fields ? fields.rotation : rotation
      if (box !== undefined && typeof turned === "number") expect(box.rotation).toBe(doom.wrapRotation(turned))
    }),
    { numRuns: 150 },
  )
}, 60_000)
