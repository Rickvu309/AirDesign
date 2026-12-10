import { afterEach, expect, it, vi } from "vitest"

import { Closing } from "./aira/aira-closing.js"
import type { DeckListen, Sql } from "./index.js"

afterEach(() => {
  vi.restoreAllMocks()
})

it("writes one line for each stop step the database refuses and keeps the turn going", async () => {
  const lines: string[] = []
  vi.spyOn(process.stderr, "write").mockImplementation((line) => {
    lines.push(String(line))
    return true
  })
  const down = new Error("database down")
  const db = {
    query: async (sql: string) => {
      if (sql.includes("returning id")) return { rows: [{ id: "ask-1", stopped: false }] }
      throw down
    },
  } as unknown as Sql
  const listen = {
    wait: (signal: AbortSignal) =>
      new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true })),
    ready: async () => {
      throw down
    },
  } as unknown as DeckListen
  const left = new AbortController()
  const followed = await new Closing({ db, listen }).follow("person@example.com", "ask", left.signal)
  await vi.waitFor(() => expect(lines).toEqual(["api aira stop watch failed\n"]))
  left.abort()
  await vi.waitFor(() => expect(lines).toEqual(["api aira stop watch failed\n", "api aira stop mark failed\n"]))
  expect(followed.signal.aborted).toBe(true)
})
