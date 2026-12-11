import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { truthTally, type Tally } from "./signals/truth-tally.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

type Send = (found: Parameters<Tally["broken"]>[0]) => unknown

const hostileRate = {
  valueOf(): number {
    throw new Error("planted sampler fault")
  },
}

const rig: { send: Send; rate: () => unknown } = { send: () => undefined, rate: () => 1 }
const counted = truthTally("folder")
const checked: Tally & { readonly every?: unknown } = {
  broken: (found) => rig.send(found) as void,
  misnamed: counted.misnamed,
  flush: counted.flush,
}
Object.defineProperty(checked, "every", { get: () => rig.rate(), enumerable: true })

let off: SharingStack
let on: SharingStack
const clients: Client[] = []
const unhandled: unknown[] = []
const watching = (reason: unknown) => unhandled.push(reason)

beforeAll(async () => {
  process.on("unhandledRejection", watching)
  off = await sharingStack()
  on = await sharingStack({ truth: checked })
})

afterAll(async () => {
  process.off("unhandledRejection", watching)
  await Promise.all(clients.map((client) => client.close()))
  await Promise.all([off.close(), on.close()])
})

async function agentOf(stack: SharingStack, who: Person) {
  const client = new Client({ name: "airdesign-test", version: "0.0.0" })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${stack.base}/mcp`), {
      requestInit: { headers: { cookie: who.cookie } },
    }),
  )
  clients.push(client)
  return async (script: string, deck?: string) => {
    const answer = await client.callTool({
      name: "airdesign_execute",
      arguments: { script, ...(deck === undefined ? {} : { deck }) },
    })
    return { isError: answer.isError === true, fields: answer.structuredContent as Record<string, unknown> }
  }
}

const drawn = `const s = get().slides[0]
insert({ kind: "block", block: "bar", parent: s, box: { x: 100, y: 100 } })
insert({ kind: "block", block: "stacked-column", parent: s, box: { x: 1000, y: 100 } })`

async function drive(stack: SharingStack) {
  const ask = await agentOf(stack, await stack.person("truth"))
  const deck = (await ask('createDeck({ name: "Truth" })')).fields.deck as string
  const answer = await ask(drawn, deck)
  const run = answer.fields.runId as string | undefined
  const plain = JSON.stringify(answer.fields).replaceAll(deck, "DECK")
  const body = run === undefined ? plain : plain.replaceAll(run, "RUN").replaceAll(`m${run.slice(1)}`, "MINT")
  return { isError: answer.isError, body }
}

const drained = () => {
  const found: unknown[] = []
  counted.flush((each) => found.push(each))
  return found
}

const reset = () => {
  rig.send = counted.broken
  rig.rate = () => 1
  unhandled.length = 0
  drained()
}

const afterTheAnswer = () => new Promise<void>((resolve) => setImmediate(resolve))

const fault = [{ invariant: "numbers-follow-data", kind: "fault", block: "none", count: 1 }]

const once = (planted: () => unknown): Send => {
  let first = true
  return (found) => {
    if (!first) return counted.broken(found)
    first = false
    return planted()
  }
}

describe("a truth check never changes an answer, delays it or fails a call, and a fault in it is counted once", () => {
  it("answers the same with checks off, and counts nothing for honest work", async () => {
    reset()
    const reference = await drive(off)
    expect(reference.isError).toBe(false)
    expect(await drive(on)).toEqual(reference)
    expect(drained()).toEqual([])
  })

  const plants: readonly (readonly [string, () => void, unknown])[] = [
    ["the sampler's rate throws when used", () => (rig.rate = () => hostileRate), fault],
    [
      "the sampler's rate throws when read",
      () =>
        (rig.rate = () => {
          throw new Error("planted rate read fault")
        }),
      fault,
    ],
    [
      "the counter throws once",
      () => {
        rig.rate = () => hostileRate
        rig.send = once(() => {
          throw new Error("planted counter fault")
        })
      },
      fault,
    ],
    [
      "the counter rejects after the answer was sent",
      () => {
        rig.rate = () => hostileRate
        rig.send = once(() => Promise.reject(new Error("planted late rejection")))
      },
      fault,
    ],
    [
      "the counter never answers",
      () => {
        rig.rate = () => hostileRate
        rig.send = () => new Promise<void>(() => undefined)
      },
      [],
    ],
  ]

  it.each(plants)("holds when %s", async (_name, plant, counts) => {
    reset()
    const reference = await drive(off)
    plant()
    expect(await drive(on)).toEqual(reference)
    await afterTheAnswer()
    expect(drained()).toEqual(counts)
    expect(unhandled).toEqual([])
  })
})
