import { scriptOf } from "@airdesign/agent/testing/evals"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { account, connected, grant, startAgents, type Agent } from "./testing/agents-drive.js"

let stop = async () => {}

beforeAll(async () => {
  stop = await startAgents()
})

afterAll(async () => {
  await stop()
})

const agentOf = async () => connected({ authorization: `Bearer ${await grant(await account(), "claude")}` })

const text = (slide: string, words: string) => ({
  op: "insert",
  kind: "text",
  parent: slide,
  text: words,
  box: { x: 160, y: 800, w: 600, h: 80 },
})

async function read(agent: Agent, deck: string) {
  return agent.call("execute", { deck, script: "get().slides" })
}

describe("an agent's first calls never reach another account", () => {
  it("makes a deck in a script that reads it for the caller alone", async () => {
    const owner = await agentOf()
    const stranger = await agentOf()
    const madeAndRead = await owner.call("execute", {
      script: 'createDeck({ name: "Mine" });\nvariables({})["layout.margin.side"]',
    })
    expect(madeAndRead.ok, madeAndRead.said).toBe(true)
    const deck = madeAndRead.body.deck as string
    expect((await read(owner, deck)).ok).toBe(true)
    expect((await read(stranger, deck)).body.refusal).toBe("owner")
  })

  it("refuses another account's deck when the call carries a runId it does not have", async () => {
    const owner = await agentOf()
    const stranger = await agentOf()
    const made = await owner.call("execute", { script: 'createDeck({ name: "Theirs" })' })
    const deck = made.body.deck as string
    const slide = (made.body.slides as string[])[0]!
    const landed = await owner.call("execute", { deck, script: scriptOf([text(slide, "one")]) })
    for (const runId of [landed.body.runId as string, "run-made-up-1"]) {
      const intruded = await stranger.call("execute", { deck, runId, script: scriptOf([text(slide, "in")]) })
      expect(intruded.body.refusal).toBe("owner")
    }
    const after = await owner.call("execute", { deck, script: "get().rev" })
    expect(after.body.result).toBe(landed.body.rev)
  })
})
