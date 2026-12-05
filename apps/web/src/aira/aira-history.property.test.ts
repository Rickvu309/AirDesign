import type { ModelMessage } from "@airdesign/catalog"
import fc from "fast-check"
import { expect, it } from "vitest"
import { airaChat, type AiraExchange } from "@/aira/aira-loop"
import { chatBytes, readSavedChat, savedChat } from "@/aira/aira-history"

const deck = "historydeck"
const edit = "airdesign_execute"

const sizeOf = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length

const length = fc.oneof(
  { weight: 4, arbitrary: fc.nat(400) },
  { weight: 2, arbitrary: fc.integer({ min: 2_000, max: 40_000 }) },
  { weight: 1, arbitrary: fc.integer({ min: chatBytes / 2, max: chatBytes + 2_000 }) },
)
const words = fc
  .tuple(length, fc.constantFrom("x", "é", "字", "a b"))
  .map(([size, unit]) => unit.repeat(Math.ceil(size / unit.length)))

const turn = fc.record({ asked: words, said: words, results: fc.array(words, { maxLength: 3 }) })

it("saves any chat within its bytes, or as its newest exchange alone, and always keeps that exchange and the first ask", () => {
  fc.assert(
    fc.property(fc.array(turn, { minLength: 1, maxLength: 8 }), fc.array(words, { maxLength: 2 }), (turns, open) => {
      const history: ModelMessage[] = []
      const exchanges: AiraExchange[] = turns.map((each, at) => {
        history.push({ role: "user", content: each.asked })
        each.results.forEach((result, index) => {
          const id = `t${String(at)}_${String(index)}`
          history.push(
            { role: "assistant", content: [{ type: "tool_use", id, name: edit, input: { deck } }] },
            { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: result }] },
          )
        })
        history.push({ role: "assistant", content: [{ type: "text", text: each.said }] })
        return { asked: each.asked, steps: [{ kind: "text", text: each.said }], end: "done", runs: [] }
      })
      const answers = open.map((content, index) => ({
        type: "tool_result" as const,
        tool_use_id: `open${String(index)}`,
        content,
      }))
      const kept = savedChat({ ...airaChat(deck), history, exchanges, answers }, { id: "c1", started: 1, updated: 2 })
      const size = sizeOf(kept)
      if (size > chatBytes) {
        expect(kept.history).toEqual([])
        expect(kept.exchanges).toHaveLength(1)
      }
      expect(kept.exchanges.at(-1)).toEqual(exchanges.at(-1))
      expect(kept.asked).toBe(turns[0]!.asked)
      expect(readSavedChat(JSON.parse(JSON.stringify(kept)), deck)).toBeDefined()
    }),
    { numRuns: 60 },
  )
})
