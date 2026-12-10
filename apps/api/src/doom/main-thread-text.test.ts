import * as doom from "@airdesign/doom"
import { foldToJson } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { agentOn, box, deck } from "./testing/heavy-slides.js"

const bound = 2_000

const raw = (chars: string) => ({
  type: "shape" as const,
  props: {
    box: box(100, 100, 1700, 800),
    text: {
      chars,
      spans: [],
      paras: [{}],
      style: "body" as const,
      resize: "height" as const,
      alignV: "top" as const,
    },
  },
})

const timed = async <T>(work: () => Promise<T>) => {
  const before = process.threadCpuUsage()
  const result = await work()
  const { user, system } = process.threadCpuUsage(before)
  return { result, ms: (user + system) / 1000 }
}

type Stored = {
  readonly nodes: Record<string, Record<string, unknown> & { text?: { chars: string } }>
  readonly revs: Record<string, Record<string, number>>
}

function unmarkedWith(fold: doom.Doom, from: string, to: string): doom.Doom {
  const json = JSON.parse(JSON.stringify(foldToJson(fold))) as Stored
  for (const [node, props] of Object.entries(json.nodes)) {
    delete props.hand
    json.revs[node] = Object.fromEntries(
      Object.entries(json.revs[node] ?? {}).filter(([key]) => !key.startsWith("hand.")),
    )
    if (props.text !== undefined && props.text.chars.replace(/\u00a0/gu, " ") === from)
      props.text = { ...props.text, chars: to }
  }
  const read = doom.readFold(json)
  if (read === undefined) throw new Error("the planted deck did not open")
  return read
}

describe("text a person or agent writes cannot hold the main thread", () => {
  it("answers findings on a slide whose text repeats an opened bracket and a placeholder word", async () => {
    const { run } = await agentOn(() => deck([raw("[TBD ".repeat(1_600))]))
    expect((await timed(() => run("findings()"))).ms).toBeLessThan(bound)
  }, 120_000)

  it("answers an edit that writes 40 texts of long runs of spaces", async () => {
    const { run } = await agentOn(() => deck([]))
    const script = `const s = get().slides[0]; const t = "a" + " ".repeat(7_990) + "b"; for (let at = 0; at < 40; at += 1) insert({ kind: "text", parent: s, text: t, box: { x: 100, y: 100, w: 1700, h: 800 } })`
    expect((await timed(() => run(script))).ms).toBeLessThan(bound)
  }, 120_000)

  it("answers an update of an unmarked block whose saved text holds chains of numbers", async () => {
    const chains = (ones: number) => Array(3).fill(Array(ones).fill("1").join(".")).join(" ")
    const drawn = `${chains(15)}, y`
    const { run, decks } = await agentOn(() => deck([]))
    const block = (
      await run(`insert({ kind: "block", block: "callout-box", parent: get().slides[0], note: "${drawn}" })`)
    ).result as string
    const [id, fold] = [...decks][0]!
    decks.set(id, unmarkedWith(fold, drawn, `${chains(20)} \u00b7 x`))
    expect((await timed(() => run(`update({ target: "${block}", props: { label: "Note" } })`))).ms).toBeLessThan(bound)
  }, 120_000)
})
