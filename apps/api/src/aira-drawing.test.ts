import { randomBytes } from "node:crypto"

import { airaContinueRequest, countryHeader, requestAtHeader, type ModelMessage } from "@airdesign/catalog"
import { guides } from "@airdesign/taste"
import { allowance, askCeiling } from "@airdesign/usage"
import { Client } from "pg"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { airaMaxTokens, airaModel } from "./aira/aira.js"
import { drawingModel, drawingRest, drawsNow } from "./aira/drawing-model.js"
import { DeckListen, openPool, type Mail } from "./index.js"
import { Replay } from "./testing/aira-replay.js"
import { ask, postgresInfo, serve, signInByCode } from "./testing/harness.js"

const strong = "claude-opus-5-6"
const vietnam = { [countryHeader]: "VN" }
const wednesday = Date.UTC(2026, 10, 11, 12)
const counted = 2_000
const nano = 1_000_000_000
const ordinaryCharge = 412 * 2_000 + 57 * 10_000 + 200 * 2_500 + 100 * 100
const strongCharge = 412 * 4_000 + 57 * 20_000 + 200 * 5_000 + 100 * 200

const said = (content: string): ModelMessage => ({ role: "user", content })
const reads = (name: string, id = "toolu_guide"): ModelMessage => ({
  role: "assistant",
  content: [{ type: "tool_use", id, name: "airdesign_read_skill", input: { name } }],
})
const answers = (id = "toolu_guide"): ModelMessage => ({
  role: "user",
  content: [{ type: "tool_result", tool_use_id: id, content: "The guide." }],
})
const replies: ModelMessage = { role: "assistant", content: [{ type: "text", text: "Done." }] }
const drawing = [said("Draw a fox on the cover"), reads("illustrate"), answers()]

describe("the requests that count as drawing", () => {
  it("knows every illustrate guide the catalog holds, on a deck and on a page", () => {
    const names = guides("deck")
      .map(({ name }) => name)
      .filter((name) => name.startsWith("illustrate"))
    expect(names).toContain("illustrate-hands")
    for (const name of names.flatMap((each) => [each, `page/${each}`, ` ${each}.md `]))
      expect(drawsNow([said("Draw it"), reads(name), answers()]), name).toBe(true)
  })

  it("leaves every other guide on the ordinary model", () => {
    const names = guides("deck")
      .map(({ name }) => name)
      .filter((name) => !name.startsWith("illustrate"))
    expect(names.length).toBeGreaterThan(50)
    for (const name of names) expect(drawsNow([said("Make a deck"), reads(name), answers()]), name).toBe(false)
  })

  it("lasts for the request that read the guide, words added on the way and a cut reply included", () => {
    const added: ModelMessage = {
      role: "user",
      content: [
        { type: "tool_result", tool_use_id: "toolu_guide", content: "The guide." },
        { type: "text", text: "Make it red" },
      ],
    }
    expect(drawsNow([said("Draw a fox"), reads("illustrate"), added])).toBe(true)
    expect(drawsNow([...drawing, replies, said(airaContinueRequest)])).toBe(true)
    expect(
      drawsNow([
        ...drawing,
        replies,
        {
          role: "user",
          content: [
            { type: "text", text: airaContinueRequest },
            { type: "text", text: "Note from the app: s1 is checked." },
          ],
        },
      ]),
    ).toBe(true)
    expect(drawsNow([...drawing, replies, said("Now fix the title")])).toBe(false)
  })
})

describe("POST /aira/turn draws with the stronger model", () => {
  const mails: Mail[] = []
  const lines: string[] = []
  const replay = new Replay()
  let admin = new Client()
  let clock = wednesday
  let base = ""
  let close = async () => {}

  beforeAll(async () => {
    const info = await postgresInfo()
    const session = openPool(info.session, "aira-drawing-session")
    const deck = openPool(info.deck, "aira-drawing-deck")
    const listen = new DeckListen(info.listen)
    admin = new Client({ connectionString: info.admin, application_name: "aira-drawing-admin" })
    await admin.connect()
    const served = await serve({
      publicOrigin: "https://app.example",
      siteOrigin: "https://site.example",
      session,
      deck,
      listen,
      now: () => clock,
      send: async (mail) => {
        mails.push(mail)
      },
      aira: {
        on: true,
        key: "test-key-not-real",
        secret: "test-user-secret-not-real-0123456789abcdef",
        drawing: drawingModel(strong),
        transport: replay.transport,
        count: replay.count,
        log: (line) => {
          lines.push(line)
        },
      },
    })
    base = served.base
    close = async () => {
      await served.close()
      await listen.close()
      await admin.end()
      await session.end()
      await deck.end()
    }
  })

  afterAll(async () => {
    await close()
  })

  beforeEach(() => {
    clock = wednesday
    lines.length = 0
    replay.play({ name: "turn.sse" })
    replay.countAs(counted)
  })

  async function person() {
    const email = `airadraws${randomBytes(6).toString("hex")}@example.com`
    const cookie = await signInByCode(base, mails, email)
    const from = replay.calls.length
    return {
      email,
      send: async (messages: readonly ModelMessage[], headers: Readonly<Record<string, string>> = {}) => {
        const from = { ...vietnam, ...headers }
        const reply = await ask(base, "POST", "/aira/turn", { deck: "airadeck", messages }, cookie, from)
        const end: unknown = JSON.parse(reply.text.trim().split("\n").at(-1) ?? "")
        return { status: reply.status, end }
      },
      models: () => replay.calls.slice(from).map(({ call }) => call.model),
      rows: async () => {
        const { rows } = await admin.query<{ model: string; outcome: string; charged: string; ceiling: string }>(
          "select model, outcome, charged, ceiling from session.aira_turn where email = $1 order by started, id",
          [email],
        )
        return rows
      },
    }
  }

  it("runs, holds, charges and records each step at the model that answered it", async () => {
    const { send, models, rows } = await person()
    await send(drawing.slice(0, 1))
    clock += 1_000
    const drawn = await send(drawing)
    clock += 1_000
    await send([...drawing, replies, said("Now fix the title")])
    expect(models()).toEqual([airaModel, strong, airaModel])
    expect(drawn.end).toMatchObject({ ok: true, usage: { used: (ordinaryCharge + strongCharge) / nano } })
    const ordinary = {
      model: airaModel,
      outcome: "settled",
      charged: String(ordinaryCharge),
      ceiling: String(askCeiling(airaModel, counted, airaMaxTokens)),
    }
    expect(await rows()).toEqual([
      ordinary,
      {
        model: strong,
        outcome: "settled",
        charged: String(strongCharge),
        ceiling: String(askCeiling(strong, counted, airaMaxTokens)),
      },
      ordinary,
    ])
  })

  it("starts the request the browser names on the ordinary model, and reads the messages when the name is unusable", async () => {
    const { send, models } = await person()
    const stoppedThenNew: ModelMessage = {
      role: "user",
      content: [...(answers().content as []), { type: "text", text: "Now make a 12-slide sales deck" }],
    }
    const messages = [...drawing.slice(0, 2), stoppedThenNew]
    await send(messages, { [requestAtHeader]: "2" })
    for (const at of ["0", "1", "9", "-1", "two", ""]) {
      clock += 1_000
      await send(messages, { [requestAtHeader]: at })
    }
    expect(models()).toEqual([airaModel, strong, strong, strong, strong, strong, strong])
  })

  it("sends both models the same system, tools, effort and thinking history", async () => {
    const { send } = await person()
    const thought: ModelMessage = {
      role: "assistant",
      content: [{ type: "thinking", thinking: "", signature: "signed" }, ...(reads("illustrate").content as [])],
    }
    await send([said("Draw a fox"), reads("compose"), answers()])
    await send([said("Draw a fox"), thought, answers()])
    const [before, after] = replay.calls.slice(-2).map(({ call }) => call)
    expect(after?.messages[1]).toEqual(thought)
    expect({ ...after, model: "", messages: [] }).toEqual({ ...before, model: "", messages: [] })
  })

  it.each(["not-found.json", "overloaded.json", "overloaded.sse", "rate-limit.json"])(
    "answers with the ordinary model at its own price when the stronger one fails to start with %s",
    async (name) => {
      const { send, models, rows } = await person()
      replay.play({ name }, { name: "turn.sse" })
      expect((await send(drawing)).end).toMatchObject({ ok: true, usage: { used: ordinaryCharge / nano } })
      expect(models()).toEqual([strong, airaModel])
      expect(await rows()).toMatchObject([{ model: airaModel, outcome: "settled", charged: String(ordinaryCharge) }])
      expect(lines[0]).toContain(`aira drawing model ${strong} rests after`)
      await send(drawing)
      expect(models()).toEqual([strong, airaModel, airaModel])
      clock += drawingRest
      await send(drawing)
      expect(models().at(-1)).toBe(strong)
    },
  )

  it.each(["dropped.sse", "declined.sse"])(
    "asks the browser to try again, now on the ordinary model, when the stronger one ends in %s",
    async (name) => {
      const { send, models, rows } = await person()
      replay.play({ name }, { name: "turn.sse" })
      expect((await send(drawing)).end).toMatchObject({ ok: false, refusal: "dropped" })
      clock += 2_000
      expect((await send(drawing)).end).toMatchObject({ ok: true })
      expect(models()).toEqual([strong, airaModel])
      expect((await rows()).map(({ model }) => model)).toEqual([strong, airaModel])
    },
  )

  it("says the service is overloaded once both models are", async () => {
    const { send, models, rows } = await person()
    replay.play({ name: "overloaded.json" })
    expect((await send(drawing)).end).toMatchObject({ ok: false, refusal: "overloaded", usage: { used: 0 } })
    expect(models()).toEqual([strong, airaModel])
    expect(await rows()).toMatchObject([{ outcome: "released", charged: "0" }])
  })

  it("draws with the ordinary model when only that one fits what is left of the week", async () => {
    const { email, send, models } = await person()
    await send([said("Hello")])
    const left = askCeiling(airaModel, counted, airaMaxTokens)
    await admin.query("update session.aira_ledger set spent = $2 where email = $1", [email, allowance - left])
    expect((await send(drawing)).end).toMatchObject({ ok: true })
    expect(models()).toEqual([airaModel, airaModel])
  })
})
