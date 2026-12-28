import { expect, it } from "vitest"
import type { AiraEnd, AiraExchange, OtherFile } from "./aira-chat"
import { airaNow, makingShots } from "./aira-remote"

const file = (deck: string, rev = 1): OtherFile => ({ deck, run: `run-${deck}`, rev })
const exchange = (end: AiraEnd, ...others: OtherFile[]): AiraExchange => ({
  asked: "Every size",
  steps: [],
  runs: [],
  end,
  others,
})
const unfinished = (...exchanges: readonly AiraExchange[]) =>
  airaNow(exchanges, false, true).unfinished.map(({ deck }) => deck)

it("names the file a request was in when it was cut, through later requests, until one works on it again", () => {
  const cut = exchange("stopped", file("story"), file("feed"))
  expect(unfinished(cut)).toEqual(["feed"])
  expect(unfinished(cut, exchange("done"))).toEqual(["feed"])
  expect(unfinished(cut, exchange("working", file("feed", 2)))).toEqual([])
  expect(unfinished(cut, exchange("done", file("feed", 2)))).toEqual([])
  expect(unfinished(exchange("done", file("story")))).toEqual([])
  expect(unfinished(exchange("undone", file("story")))).toEqual([])
  expect(unfinished(exchange("stopped", file("feed"), { ...file("story"), closed: true }))).toEqual([])
})

it("has shots to come until a whole reply with shots in it is there", () => {
  const wrote = (script: string) => ({
    role: "assistant" as const,
    content: [{ type: "tool_use" as const, id: "t", name: "airdesign_execute", input: { script } }],
  })
  const making = (end: AiraEnd, ...scripts: readonly string[]) =>
    makingShots({ history: scripts.map(wrote), exchanges: [exchange(end)] })
  expect(making("working")).toBe(true)
  expect(making("working", 'photos({ page: "https://example.com" })')).toBe(true)
  expect(making("working", 'const shot = insert({ kind: "shot", beats: 6 })')).toBe(false)
  expect(making("stopped")).toBe(false)
})
