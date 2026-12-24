import dns from "node:dns"
import { mkdtempSync, rmSync } from "node:fs"
import { createServer, type Server } from "node:http"
import net, { type AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import path from "node:path"

import { afterAll, beforeAll, expect, it, vi } from "vitest"

import { startApi, type Started } from "./start-api.js"
import { postgresInfo } from "./testing/harness.js"

const nodeDefault = net.getDefaultAutoSelectFamilyAttemptTimeout()
const busyFor = 400
let started: Started | undefined
let storage: Server
let folder = ""

beforeAll(async () => {
  storage = createServer((_, res) => res.end("font bytes"))
  await new Promise<void>((resolve) => storage.listen(0, "127.0.0.1", resolve))
  const info = await postgresInfo()
  folder = mkdtempSync(path.join(tmpdir(), "slow-connection-files-"))
  const answer = startApi(
    {
      SESSION_DATABASE_URL: info.session,
      DECK_DATABASE_URL: info.deck,
      LISTEN_DATABASE_URL: info.listen,
      FILES_FOLDER: folder,
      FONT_LIBRARY: "off",
      AIRA_ANTHROPIC_KEY: "test-key-not-real",
      AIRA_USER_SECRET: "test-user-secret-not-real-0123456789abcdef",
    },
    () => undefined,
  )
  if ("refusal" in answer) throw new Error(answer.refusal)
  started = answer
})

afterAll(async () => {
  vi.restoreAllMocks()
  await started?.stop()
  net.setDefaultAutoSelectFamilyAttemptTimeout(nodeDefault)
  await new Promise<void>((resolve) => storage.close(() => resolve()))
  rmSync(folder, { recursive: true, force: true })
})

function holdThread(): void {
  const until = performance.now() + busyFor
  while (performance.now() < until);
}

it("reaches a host with several addresses when the thread is held just after it dials", async () => {
  const lookup = vi.spyOn(dns, "lookup")
  lookup.mockImplementation(((_host: string, _options: unknown, found: (...answer: unknown[]) => void) => {
    setImmediate(() => {
      found(null, [
        { address: "127.0.0.1", family: 4 },
        { address: "::1", family: 6 },
      ])
      process.nextTick(holdThread)
    })
  }) as unknown as typeof dns.lookup)
  const { port } = storage.address() as AddressInfo
  const answer = await fetch(`http://localhost:${String(port)}/`)
  expect(await answer.text()).toBe("font bytes")
  expect(lookup).toHaveBeenCalledOnce()
})
