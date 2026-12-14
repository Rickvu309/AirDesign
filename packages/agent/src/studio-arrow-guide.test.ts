import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { guide } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const markdown = `${guide("studio-explain")?.markdown ?? ""}\n`
const example = /\n```\n([\s\S]*?)\n```\n/.exec(markdown.split("## Show flow and turning")[1] ?? "")?.[1]
const routed = /\n```\n([\s\S]*?)\n```\n/.exec(markdown.split("## Run a flow through parts")[1] ?? "")?.[1]
const host: DeckHost = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom)
let calls = 0
const next = () => `studio-arrow${String((calls += 1))}`

describe("the explain page's flow arrows", () => {
  it(
    "draws a turn arc and a flow arrow with no problems and keeps both shapes",
    { timeout: scriptLimits.ms },
    async () => {
      expect(example).toBeDefined()
      const session = { agent: "studio-arrow", mint: next }
      const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
      const send = (script: string) =>
        callTool("airdesign_execute", { deck: created.fields.deck, script }, { ...session, once: next() }, host)
      const made = await send(example!)
      expect(made.ok, JSON.stringify(made.fields).slice(0, 600)).toBe(true)
      expect(made.fields.problems).toEqual([])
      const saved = await send(
        `get({target:${JSON.stringify(made.fields.result)}}).origin.props.parts.map(p=>[p.name,p.shape.kind,p.shape.arc ?? p.shape.points?.length ?? null])`,
      )
      expect(saved.fields.result).toEqual([
        ["Shaft", "cylinder", null],
        ["Spin", "arrow", [12, 270]],
        ["Oil", "arrow", 3],
      ])
    },
  )

  it(
    "runs the water arrow through the tank, pipe and pump with no problems and keeps its route as given",
    { timeout: scriptLimits.ms },
    async () => {
      expect(routed).toBeDefined()
      const session = { agent: "studio-arrow", mint: next }
      const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
      const send = (script: string) =>
        callTool("airdesign_execute", { deck: created.fields.deck, script }, { ...session, once: next() }, host)
      const made = await send(routed!)
      expect(made.ok, JSON.stringify(made.fields).slice(0, 600)).toBe(true)
      expect(made.fields.problems).toEqual([])
      const saved = await send(
        `get({target:${JSON.stringify(made.fields.result)}}).origin.props.parts.find(p=>p.name==="Water").shape`,
      )
      expect(saved.fields.result).toEqual({ kind: "arrow", through: [[-30, 0, 40], "Tank", "Pipe", "Pump"] })
    },
  )
})
