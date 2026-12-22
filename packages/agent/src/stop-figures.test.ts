import { catalog, projectTools } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { callTool, type Answer, type Session } from "./index.js"
import { listed } from "./problems-answer.js"
import type { Problem } from "./problem-words.js"
import { memoryDecks } from "./testing/memory-decks.js"

const names = Object.fromEntries(projectTools(catalog).map((tool) => [tool.op, tool.name])) as Record<string, string>

function agent() {
  const decks = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] }).doom)
  const session: Session = { agent: "aira", mint: () => "minted" }
  let calls = 0
  return async (op: string, args: unknown): Promise<Answer> => {
    session.once = `call${String((calls += 1))}`
    return callTool(names[op] ?? op, args, session, decks)
  }
}

const canister = (lid: number) =>
  JSON.stringify({
    kind: "block",
    block: "figure",
    camera: { azimuth: 35, elevation: 25 },
    studio: { materials: [{ name: "Steel", finish: "steel" }] },
    parts: [
      { name: "Body", material: "Steel", shape: { kind: "cylinder", radius: 34, height: 60 }, at: [0, 0, 30] },
      { name: "Lid", material: "Steel", shape: { kind: "cylinder", radius: 36, height: 4 }, at: [0, 0, lid] },
    ],
  })

async function figured(call: ReturnType<typeof agent>, lid: number) {
  const made = (await call("execute", { script: "createDeck()" })).fields as { deck: string; slides: string[] }
  const drawn = await call("execute", {
    deck: made.deck,
    script: `insert({ ...${canister(lid)}, parent: "${made.slides[0]!}" })`,
  })
  expect(drawn.ok, JSON.stringify(drawn.fields).slice(0, 400)).toBe(true)
  return { deck: made.deck, runId: (drawn.fields as { runId: string }).runId }
}

describe("figure findings at the end of a run", () => {
  it("lists a figure finding left open when the run stops", { timeout: 60_000 }, async () => {
    const call = agent()
    const { deck, runId } = await figured(call, 70)
    const stopped = await call("stop_run", { deck, runId })
    expect(stopped.fields).toMatchObject({
      ok: true,
      runId,
      problems: [{ code: "figure-floating" }],
    })
    expect(String(stopped.fields.note)).toContain("1 figure finding is still open")
  })

  it("stops quietly when every figure sits right", { timeout: 60_000 }, async () => {
    const call = agent()
    const { deck, runId } = await figured(call, 62)
    const stopped = await call("stop_run", { deck, runId })
    expect(stopped.fields.problems).toBeUndefined()
    expect(stopped.fields.note).toBe("The run has stopped.")
  })

  it("stops quietly on a drawing shown small, which is advice", async () => {
    const call = agent()
    const made = (await call("execute", { script: "createDeck()" })).fields as { deck: string }
    const strip = `const s=insert({kind:"slide"});
insert({parent:s,kind:"text",textStyle:"title",text:"Ground floor",box:{x:120,y:80,w:1680,h:72}});
const paths=[];
for(let i=0;i<16;i++)paths.push({d:"M0 "+(i*125)+"L500 "+(i*125),stroke:"text",strokeWidth:2,fill:"none"});
draw({parent:s,paths,viewBox:[0,0,500,2000],box:{x:120,y:180,w:1176,h:860}});`
    const drawn = await call("execute", { deck: made.deck, script: strip })
    expect(drawn.ok, JSON.stringify(drawn.fields).slice(0, 400)).toBe(true)
    const runId = (drawn.fields as { runId: string }).runId
    const found = (await call("execute", { deck: made.deck, runId, script: "findings()" })).fields.result as {
      readonly advisories?: readonly { readonly code: string }[]
    }
    expect((found.advisories ?? []).map(({ code }) => code)).toContain("drawing-small")
    const stopped = await call("stop_run", { deck: made.deck, runId })
    expect(stopped.fields.problems).toBeUndefined()
    expect(stopped.fields.note).toBe("The run has stopped.")
  })

  it("lists figure findings before every other finding", () => {
    const found = (code: string) => ({ code, node: "n:1", note: code }) as unknown as Problem
    const many = [...Array.from({ length: 12 }, () => found("overflow")), found("figure-poking")]
    expect(listed(many)[0]!.code).toBe("figure-poking")
  })
})
