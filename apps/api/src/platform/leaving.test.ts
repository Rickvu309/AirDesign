import { createServer, request, type IncomingMessage, type Server, type ServerResponse } from "node:http"
import type { AddressInfo } from "node:net"
import { afterEach, describe, expect, it } from "vitest"

import { Leaving } from "./leaving.js"

type Serve = (req: IncomingMessage, res: ServerResponse) => Promise<void>

describe("a server that is leaving", () => {
  let server: Server | undefined

  afterEach(() => {
    server?.closeAllConnections()
    server?.close()
  })

  async function serving(serve: Serve) {
    const leaving = new Leaving()
    const arrivals: (() => void)[] = []
    const arrived = new Promise<void>((resolve) => arrivals.push(resolve))
    const opened = createServer((req, res) => {
      leaving.track(req, res, serve(req, res))
      arrivals[0]?.()
    })
    server = opened
    await new Promise<void>((resolve) => opened.listen(0, "127.0.0.1", resolve))
    const { port } = opened.address() as AddressInfo
    return { leaving, arrived, port }
  }

  function asking(port: number, body?: string) {
    const req = request({ hostname: "127.0.0.1", port, method: body === undefined ? "GET" : "POST" })
    req.on("error", () => undefined)
    const answered = new Promise<IncomingMessage>((resolve) => req.on("response", (res) => resolve(res.resume())))
    if (body === undefined) req.end()
    else {
      req.setHeader("content-length", "100000")
      req.write(body)
    }
    return { req, answered }
  }

  it("waits for a request in progress and asks its connection to close", async () => {
    let answer = () => undefined as void
    const held = new Promise<void>((resolve) => {
      answer = resolve
    })
    const { leaving, arrived, port } = await serving(async (_req, res) => {
      await held
      res.end("done")
    })
    const { answered } = asking(port)
    await arrived
    leaving.begin()
    const finished = leaving.finished(60_000)
    expect(leaving.signal.aborted).toBe(true)
    await expect.poll(() => leaving.running).toBe(1)
    answer()
    await finished
    expect(leaving.running).toBe(0)
    expect((await answered).headers.connection).toBe("close")
  })

  it("gives up on work that outlasts the bound", async () => {
    const { leaving, arrived, port } = await serving(() => new Promise(() => undefined))
    asking(port)
    await arrived
    await expect.poll(() => leaving.running).toBe(1)
    leaving.begin()
    await leaving.finished(20)
    expect(leaving.running).toBe(1)
  })

  it("keeps waiting for a handler whose client has gone, and never for a request that has not fully arrived", async () => {
    let finish = () => undefined as void
    const { leaving, arrived, port } = await serving(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    const half = asking(port, "half")
    await arrived
    expect(leaving.running).toBe(0)
    await leaving.finished(60_000)
    half.req.destroy()

    const { req } = asking(port)
    await expect.poll(() => leaving.running).toBe(1)
    req.destroy()
    let over = false
    const finished = leaving.finished(60_000).then(() => {
      over = true
    })
    await new Promise((resolve) => setImmediate(resolve))
    expect(over).toBe(false)
    finish()
    await finished
    expect(leaving.running).toBe(0)
  })
})
