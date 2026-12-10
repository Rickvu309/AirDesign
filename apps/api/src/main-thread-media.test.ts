import { Worker } from "node:worker_threads"

import { guestMediaPath, imageUploadPath, shareRoutes } from "@airdesign/catalog"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { ask } from "./testing/harness.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"
import { imageUploadLink, mintUploadToken } from "./doom/image-upload.js"

const comments = Buffer.from(`${"<!---->".repeat(25)}<rect/>`)
const threadBound = 2
const slowOnOldCode = 180_000

const workerFile = new URL("./testing/sniff-worker.ts", import.meta.url)
const workerMs = 20_000

let stack: SharingStack
let owner: Person
let worker: Worker | undefined

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("mediathread")
})

afterAll(async () => {
  await worker?.terminate()
  await stack.close()
})

function sniffedInWorker(bytes: Uint8Array): Promise<string | null> {
  const running = (worker ??= new Worker(workerFile))
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      worker = undefined
      void running.terminate()
      resolve(`still deciding after ${String(workerMs)} ms`)
    }, workerMs)
    running.once("message", (type: string | null) => {
      clearTimeout(timer)
      resolve(type)
    })
    running.once("error", (error) => {
      clearTimeout(timer)
      reject(error)
    })
    running.postMessage(bytes)
  })
}

async function threadSeconds<Answer>(work: () => Promise<Answer>): Promise<{ answer: Answer; seconds: number }> {
  const before = process.threadCpuUsage()
  const answer = await work()
  const spent = process.threadCpuUsage(before)
  return { answer, seconds: (spent.user + spent.system) / 1e6 }
}

describe("bytes that open with many comments and never reach an svg tag", () => {
  it(
    "are decided at once at the most comments a sniffed prefix holds",
    async () => {
      const latin = (text: string) => new Uint8Array(Buffer.from(text, "latin1"))
      expect(await sniffedInWorker(latin(`${"<!---->".repeat(146)}x`))).toBeNull()
      expect(await sniffedInWorker(latin(`${"<!---->".repeat(140)}<svg/>`))).toBe("image/svg+xml")
    },
    slowOnOldCode,
  )

  it(
    "are refused by an agent's upload link without holding the thread",
    async () => {
      const deck = await stack.deckOf(owner)
      const token = mintUploadToken()
      expect((await imageUploadLink(stack.deck, deck as never, owner.email, stack.base, token)).ok).toBe(true)
      const { answer, seconds } = await threadSeconds(() =>
        fetch(`${stack.base}${imageUploadPath}?token=${token}`, { method: "POST", body: comments }),
      )
      expect(answer.status).toBe(415)
      expect(seconds).toBeLessThan(threadBound)
    },
    slowOnOldCode,
  )

  it(
    "are not served to a signed-out guest of a linked deck, without holding the thread",
    async () => {
      const deck = await stack.deckOf(owner)
      const sha = await stack.upload(owner, deck, comments)
      expect((await stack.paintImage(owner, deck, "p:1", sha)).ok).toBe(true)
      expect((await stack.post(shareRoutes.link.path, { deck, access: "everyone", role: "can-view" }, owner)).ok).toBe(
        true,
      )
      const { answer, seconds } = await threadSeconds(() => ask(stack.base, "GET", guestMediaPath(deck, sha)))
      expect(answer.status).toBe(404)
      expect(seconds).toBeLessThan(threadBound)
    },
    slowOnOldCode,
  )
})
