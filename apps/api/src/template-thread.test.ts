import { doomRoutes, templateRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { Client as McpClient, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { newDeckTheme } from "@airdesign/taste"

import { rebuiltBlockSteps } from "./aira/template-blocks.js"
import { startIds } from "./doom/doom-start.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack

beforeAll(async () => {
  stack = await sharingStack()
})

afterAll(async () => {
  await stack.close()
})

const frameBox = { x: 100, y: 200, w: 1720, h: 760, rotation: 0, flipH: false, flipV: false }
const waterfall = Array.from({ length: 998 }, (_, at) => [`v${String(at)}`, at % 2 === 0 ? 4 : -1])

async function planted(owner: Person, frames: number): Promise<string> {
  const deck = await stack.deckOf(owner)
  let after: string | null = null
  const writes = Array.from({ length: frames }, (_, at) => {
    after = doom.orderKeyBetween(after as never, null)
    const node = `q:${String(at)}`
    return [
      { node, prop: "type", value: "frame" },
      { node, prop: "parent", value: { id: startIds.slide, at: after } },
      { node, prop: "box", value: frameBox },
      { node, prop: "origin", value: { block: "waterfall", props: { steps: waterfall } } },
    ]
  }).flat()
  expect(await stack.edit(owner, deck, writes as never)).toMatchObject({ ok: true })
  return deck
}

function oneBuild(): number {
  const made = doom.doomFromTree({ theme: newDeckTheme, size: { w: 1920, h: 1080 }, slides: [{ children: [] }] }).doom
  const node = "q:0"
  const writes = [
    { node, prop: "type", value: "frame" },
    { node, prop: "parent", value: { id: doom.slidesOf(made)[0]!.id, at: doom.orderKeyBetween(null, null) } },
    { node, prop: "box", value: frameBox },
    { node, prop: "origin", value: { block: "waterfall", props: { steps: waterfall } } },
  ]
  const fold = doom.applyEdit(made, {
    once: "plant",
    author: { kind: "person", id: "tab" },
    writes: writes as never,
    rev: doom.rev(made.rev + 1),
  })
  if (doom.isRefusal(fold)) throw new Error(JSON.stringify(fold))
  const steps = rebuiltBlockSteps(fold, () => 0.5)
  let longest = 0
  for (let done = false; !done;) {
    const before = process.threadCpuUsage()
    done = steps.next().done === true
    longest = Math.max(longest, threadMs(before))
  }
  return longest
}

const threadMs = (since?: NodeJS.CpuUsage) => {
  const { user, system } = process.threadCpuUsage(since)
  return (user + system) / 1_000
}

function watched() {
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

async function timed(work: () => Promise<unknown>): Promise<number> {
  const started = performance.now()
  await work()
  return Math.round(performance.now() - started)
}

describe("making a template from a deck of planted heavy blocks", () => {
  it("hands the thread back between block builds, and stops at the same cost however many it plants", async () => {
    const other = await stack.person("other")
    const theirs = await stack.deckOf(other)
    const mcp = new McpClient({ name: "airdesign-test", version: "0.0.0" })
    await mcp.connect(
      new StreamableHTTPClientTransport(new URL(`${stack.base}/mcp`), {
        requestInit: { headers: { cookie: other.cookie } },
      }),
    )
    const seen: { frames: number; longest: number; total: number; waits: number[]; build: number }[] = []
    const make = async (deck: string, owner: Person) =>
      expect(await stack.post(templateRoutes.make.path, { deck, keepImages: false }, owner)).toMatchObject({ ok: true })
    let note = 0
    for (const frames of [8, 16]) {
      const owner = await stack.person("planter")
      const deck = await planted(owner, frames)
      const stop = watched()
      let making = true
      const made = make(deck, owner).finally(() => {
        making = false
      })
      const waits: number[] = []
      while (making) {
        note += 1
        const node = `n:${String(note)}`
        waits.push(await timed(() => stack.post(doomRoutes.open.path, { deck: theirs }, other)))
        waits.push(
          await timed(() =>
            stack.edit(other, theirs, [
              { node, prop: "type", value: "shape" },
              { node, prop: "parent", value: { id: startIds.slide, at: doom.orderKeyBetween(null, null) } },
            ] as never),
          ),
        )
        waits.push(
          await timed(() => mcp.callTool({ name: "airdesign_execute", arguments: { deck: theirs, script: "get()" } })),
        )
      }
      await made
      const longest = stop()
      const alone = await stack.person("planter")
      const again = await planted(alone, frames)
      const before = process.threadCpuUsage()
      await make(again, alone)
      seen.push({ frames, longest, total: threadMs(before), waits, build: oneBuild() })
    }
    await mcp.close()
    console.log(
      seen
        .map(
          ({ frames, longest, total, waits, build }) =>
            `${String(frames)} planted blocks: longest stretch ${longest.toFixed(0)} ms (one build alone ${build.toFixed(0)} ms), making ${total.toFixed(0)} ms of thread CPU, ${String(waits.length)} answers to another account, slowest ${String(Math.max(...waits))} ms, ${String(waits.filter((wait) => wait > 500).length)} over 500 ms`,
        )
        .join("\n"),
    )
    for (const { longest, waits, build } of seen) {
      expect(longest).toBeLessThan(Math.max(3_000, build * 1.5))
      expect(Math.max(...waits)).toBeLessThan(6_000)
    }
    expect(seen[1]!.total).toBeLessThan(seen[0]!.total * 1.5 + 2_000)
  }, 600_000)
})
