import { afterEach, expect, onTestFinished, test, vi } from "vitest"

import type { PhotoAsk, PhotoDone } from "./photo-wire.ts"
import { PhotoWorker } from "./photo-worker.ts"

const file = new URL("./testing/stand-in-child.ts", import.meta.url)
const stays = new AbortController().signal
const workers: PhotoWorker[] = []

const worker = (
  options: { readonly idleMs?: number; readonly jobMs?: number; readonly allowed?: readonly string[] } = {},
) => {
  const made = new PhotoWorker({ models: "/", threads: 1, idleMs: 60_000, jobMs: 60_000, file, ...options })
  workers.push(made)
  return made
}

const cut = (order: string, subject: "auto" | "glass" = "auto"): PhotoAsk => ({
  op: "cut-out",
  subject,
  image: Buffer.from(order),
})

const said = (done: PhotoDone) =>
  "png" in done
    ? (JSON.parse(Buffer.from(done.png).toString()) as { order: string; model: string; pid: number; env: object })
    : { order: JSON.stringify(done), model: "", pid: 0, env: {} }

const lives = (pid: number) => {
  try {
    return process.kill(pid, 0)
  } catch {
    return false
  }
}

afterEach(async () => {
  await Promise.all(workers.splice(0).map((each) => each.stop()))
})

test("asks are answered in the order they came, by one child", async () => {
  const photo = worker()
  const finished: string[] = []
  const answers = await Promise.all(
    ["a", "b", "c"].map(async (order) => {
      const answer = said(await photo.ask(cut(order), stays))
      finished.push(answer.order)
      return answer
    }),
  )
  expect(finished).toEqual(["a", "b", "c"])
  expect(new Set(answers.map(({ pid }) => pid)).size).toBe(1)
})

test("a child that has been idle is ended, so its memory goes back", async () => {
  const { pid } = said(await worker({ idleMs: 10 }).ask(cut("a"), stays))
  await vi.waitFor(() => expect(lives(pid)).toBe(false))
})

test("a tool that a child started is ended with it", async () => {
  const photo = worker({ allowed: ["--allow-child-process"] })
  const tool = Number(said(await photo.ask(cut("tool"), stays)).order)
  expect(lives(tool)).toBe(true)
  await photo.stop()
  await vi.waitFor(() => expect(lives(tool)).toBe(false), { timeout: 4_000 })
})

test("a tool does not outlive a child that dies by itself", async () => {
  const photo = worker({ allowed: ["--allow-child-process"] })
  const { order, pid } = said(await photo.ask(cut("tool"), stays))
  process.kill(pid, "SIGKILL")
  await vi.waitFor(() => expect(lives(Number(order))).toBe(false), { timeout: 4_000 })
})

test("another model gets a new child, and the first one is gone before it starts", async () => {
  const photo = worker()
  const first = said(await photo.ask(cut("a"), stays))
  const second = said(await photo.ask(cut("b", "glass"), stays))
  expect([first.model, second.model]).toEqual(["birefnet", "lucida"])
  expect(lives(first.pid)).toBe(false)
})

test.each(["die", "fail"])("after a child that should %s, the next ask is answered by a new one", async (order) => {
  const photo = worker()
  const [broken, next] = await Promise.all([photo.ask(cut(order), stays), photo.ask(cut("b"), stays)])
  expect(broken).toHaveProperty("failed")
  expect(said(next).order).toBe("b")
})

test("an ask that takes too long is ended", async () => {
  expect(await worker({ jobMs: 300 }).ask(cut("hang"), stays)).toEqual({ failed: "took too long" })
})

test("spare work runs only while nobody asks, and makes way for a real ask", async () => {
  const photo = worker()
  const spare = (order: string): PhotoAsk => ({ op: "split", image: Buffer.from(order), words: [], spare: true })
  const made = photo.ask(spare("hang"), stays)
  const real = photo.ask(cut("real"), stays)
  expect(await made).toEqual({ failed: "no spare time" })
  expect(await photo.ask(spare("late"), stays)).toEqual({ failed: "no spare time" })
  expect(said(await real).order).toBe("real")
  expect(said(await photo.ask(spare("quiet"), stays)).order).toBe("quiet")
})

test("an asker who leaves frees the place for the next one, waiting or running", async () => {
  const photo = worker()
  const running = new AbortController()
  const waiting = new AbortController()
  const first = photo.ask(cut("hang"), running.signal)
  const second = photo.ask(cut("never"), waiting.signal)
  const third = photo.ask(cut("c"), stays)
  waiting.abort()
  running.abort()
  expect(await Promise.all([first, second])).toEqual([{ failed: "asker left" }, { failed: "asker left" }])
  expect(said(await third).order).toBe("c")
})

test("the child gets none of the service's own environment, and the model runtime is told to send nothing home", async () => {
  vi.stubEnv("PHOTO_SECRET", "kept back")
  onTestFinished(() => void vi.unstubAllEnvs())
  expect(said(await worker().ask(cut("a"), stays)).env).toEqual({ ORT_DISABLE_TELEMETRY: "1" })
})
