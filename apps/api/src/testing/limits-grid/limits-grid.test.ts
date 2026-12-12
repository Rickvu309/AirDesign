import * as doom from "@airdesign/doom"
import { Client as McpClient, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { appendFileSync, writeFileSync } from "node:fs"
import { loadavg } from "node:os"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { doomRoutes } from "@airdesign/catalog"
import { startIds } from "../../doom/doom-start.js"
import { type Person, type SharingStack, sharingStack } from "../sharing-stack.js"
import { corners, plant } from "./grid-corners.js"
import { type Ctx, ops, outcome, run } from "./grid-ops.js"

const out = process.env.LIMITS_GRID
const listed = process.env.LIMITS_GRID_LIST
const crowd = process.env.LIMITS_GRID_CROWD === undefined ? undefined : Number(process.env.LIMITS_GRID_CROWD)
const together = ["open", "get-deck", "present", "guest", "template-make"]
const asked = process.env.LIMITS_GRID_OPS?.split(",")
const corner = corners.find((each) => each.name === process.env.LIMITS_GRID_CORNER) ?? corners[0]!
let stack: SharingStack

const threadMs = (since?: NodeJS.CpuUsage) => {
  const { user, system } = process.threadCpuUsage(since)
  return (user + system) / 1_000
}

function longestStretch(): () => number {
  let longest = 0
  let last = process.threadCpuUsage()
  let on = true
  const tick = () => {
    longest = Math.max(longest, threadMs(last))
    last = process.threadCpuUsage()
    if (on) setImmediate(tick)
  }
  setImmediate(tick)
  return () => {
    on = false
    return longest
  }
}

const mcpOf = async (who: Person) => {
  const mcp = new McpClient({ name: "airdesign-test", version: "0.0.0" })
  await mcp.connect(
    new StreamableHTTPClientTransport(new URL(`${stack.base}/mcp`), {
      requestInit: { headers: { cookie: who.cookie } },
    }),
  )
  return mcp
}

function mostMemory(): () => { readonly rss: number; readonly heap: number } {
  const most = { rss: 0, heap: 0 }
  const sample = () => {
    const now = process.memoryUsage()
    most.rss = Math.max(most.rss, now.rss)
    most.heap = Math.max(most.heap, now.heapUsed)
  }
  sample()
  const every = setInterval(sample, 50)
  return () => {
    clearInterval(every)
    sample()
    return most
  }
}

const slowest = (list: readonly number[]) => Math.round(list.reduce((most, each) => Math.max(most, each), 0))
const mb = (bytes: number) => Math.round(bytes / 1_048_576)

it.runIf(listed !== undefined)("lists the corners of the limits grid", () => {
  writeFileSync(listed!, JSON.stringify(corners.map(({ name, apart }) => ({ name, apart }))))
  expect(corners.length).toBeGreaterThan(0)
})

describe.runIf(out !== undefined)(`the limits grid, corner ${corner.name}`, () => {
  beforeAll(async () => {
    stack = await sharingStack()
  }, 120_000)

  afterAll(async () => {
    await stack.close()
  }, 300_000)

  it.runIf(crowd === undefined)(
    "measures each operation's longest stretch of the API thread while another account works",
    async () => {
      const other = await stack.person("other")
      const theirs = await stack.deckOf(other)
      const otherMcp = await mcpOf(other)
      const owner = await stack.person(`grid${String(process.pid)}`)
      const planted = await plant(stack, owner, corner)
      const mcp = await mcpOf(owner)
      const ctx: Ctx = { stack, corner, planted, owner, mcp }
      const row = { corner: corner.name, texts: planted.texts, planted: planted.note }
      let made = 0
      const threw: string[] = []
      for (const op of ops.filter((each) => asked?.includes(each.name) ?? !corner.apart?.includes(each.name))) {
        const stop = longestStretch()
        const held = mostMemory()
        const before = process.threadCpuUsage()
        const started = performance.now()
        let running = true
        let answer = ""
        let ended = "threw"
        const done = op
          .send(ctx)
          .then((said) => {
            ended = outcome(said)
            answer = JSON.stringify(said)?.slice(0, 300) ?? ""
          })
          .catch((error: unknown) => (answer = `threw ${String(error).slice(0, 300)}`))
          .finally(() => (running = false))
        const waits = { edit: [] as number[], open: [] as number[], get: [] as number[] }
        while (running) {
          made += 1
          const node = `n:${String(made)}`
          let at = performance.now()
          await stack
            .edit(other, theirs, [
              { node, prop: "type", value: "shape" },
              { node, prop: "parent", value: { id: startIds.slide, at: doom.orderKeyBetween(null, null) } },
            ] as never)
            .catch(() => undefined)
          waits.edit.push(performance.now() - at)
          at = performance.now()
          await stack.post(doomRoutes.open.path, { deck: theirs }, other).catch(() => undefined)
          waits.open.push(performance.now() - at)
          at = performance.now()
          await run(otherMcp, theirs, `get({ target: "${startIds.slide}" })`).catch(() => undefined)
          waits.get.push(performance.now() - at)
        }
        await done
        const memory = held()
        appendFileSync(
          out!,
          `${JSON.stringify({
            ...row,
            op: op.name,
            load: Math.round(loadavg()[0]!),
            longest: Math.round(stop()),
            cpu: Math.round(threadMs(before)),
            wall: Math.round(performance.now() - started),
            edit: slowest(waits.edit),
            open: slowest(waits.open),
            get: slowest(waits.get),
            rss: mb(memory.rss),
            heap: mb(memory.heap),
            outcome: ended,
            answer: answer.replace(/\s+/gu, " ").slice(0, 200),
          })}\n`,
        )
        if (ended === "threw") threw.push(`${op.name}: ${answer}`)
      }
      await mcp.close()
      await otherMcp.close()
      expect(planted.texts).toBeGreaterThan(0)
      expect(threw).toEqual([])
    },
    14_400_000,
  )

  it.runIf(crowd !== undefined)(
    "measures accounts each working on a deck at the limit at once",
    async () => {
      const owners: Person[] = []
      for (let at = 0; at < crowd!; at += 1) owners.push(await stack.person(`crowd${String(at)}`))
      const crowded = await Promise.all(
        owners.map(async (owner) => {
          const planted = await plant(stack, owner, corner)
          const mcp = await mcpOf(owner)
          return { stack, corner, planted, owner, mcp } satisfies Ctx
        }),
      )
      const stop = longestStretch()
      const held = mostMemory()
      const started = performance.now()
      const answers = await Promise.all(
        crowded.flatMap((ctx) =>
          ops
            .filter((op) => together.includes(op.name))
            .map((op) =>
              op
                .send(ctx)
                .then((said) => JSON.stringify(said)?.slice(0, 60) ?? "")
                .catch((error: unknown) => `threw ${String(error).slice(0, 60)}`),
            ),
        ),
      )
      const memory = held()
      appendFileSync(
        out!,
        `${JSON.stringify({
          corner: `${corner.name} x${String(crowd)}`,
          texts: crowded[0]!.planted.texts,
          op: together.join("+"),
          load: Math.round(loadavg()[0]!),
          longest: Math.round(stop()),
          wall: Math.round(performance.now() - started),
          rss: mb(memory.rss),
          heap: mb(memory.heap),
          answer: answers
            .filter((said) => said.startsWith("threw"))
            .join(" ")
            .slice(0, 200),
        })}\n`,
      )
      await Promise.all(crowded.map((ctx) => ctx.mcp.close()))
      expect(answers.filter((said) => said.startsWith("threw"))).toEqual([])
    },
    14_400_000,
  )
})
