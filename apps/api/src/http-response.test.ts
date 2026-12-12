import { once } from "node:events"
import { type ServerResponse, createServer, get } from "node:http"
import type { AddressInfo } from "node:net"
import { connect } from "node:net"
import { expect, it } from "vitest"

import { StreamedJson } from "./doom/streamed-json.js"
import { sendStreamed } from "./http-response.js"

type Seen = { pulled: number; finished: boolean; pressed: number; pulledAtClose: number }

const fresh = (): Seen => ({ pulled: 0, finished: false, pressed: 0, pulledAtClose: -1 })

function pieces(seen: Seen, count: number, size: number, broken = false) {
  return new StreamedJson(async function* () {
    try {
      for (let at = 0; at < count; at += 1) {
        seen.pulled += 1
        if (broken && at === 1) throw new Error("broken piece")
        yield "x".repeat(size)
      }
    } finally {
      seen.finished = true
    }
  })
}

function watched(res: ServerResponse, seen: Seen, pressed: () => void) {
  const write = res.write.bind(res) as (chunk: string) => boolean
  res.write = ((chunk: string) => {
    const ok = write(chunk)
    if (!ok) {
      seen.pressed += 1
      if (seen.pressed === 1) pressed()
    }
    return ok
  }) as never
  res.on("close", () => (seen.pulledAtClose = seen.pulled))
}

async function serving(answer: (res: ServerResponse) => Promise<void>) {
  let answered!: (sent: { readonly done: Promise<void> }) => void
  const sent = new Promise<{ readonly done: Promise<void> }>((resolve) => (answered = resolve))
  const server = createServer((_req, res) => answered({ done: answer(res) }))
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  return { server, port: (server.address() as AddressInfo).port, sent }
}

it("stops at the first backpressure when its reader leaves, pulling no piece after the close and finishing the pieces", async () => {
  const seen = fresh()
  const reader = { leave: () => {} }
  const { server, port, sent } = await serving((res) => {
    watched(res, seen, () => reader.leave())
    return sendStreamed(res, 200, pieces(seen, 1_000, 4_000_000))
  })
  const socket = connect(port, "127.0.0.1")
  await once(socket, "connect")
  socket.pause()
  reader.leave = () => socket.destroy()
  socket.write("GET / HTTP/1.1\r\nhost: here\r\n\r\n")
  await (
    await sent
  ).done
  server.close()
  expect(seen.pressed).toBeGreaterThanOrEqual(1)
  expect(seen.pulled).toBe(seen.pulledAtClose)
  expect(seen.pulled).toBeLessThan(1_000)
  expect(seen.finished).toBe(true)
})

it("waits for each drain and resumes until a reading client has every piece", async () => {
  const seen = fresh()
  const { server, port, sent } = await serving((res) => {
    watched(res, seen, () => {})
    return sendStreamed(res, 200, pieces(seen, 6, 1_000_000))
  })
  let read = 0
  await new Promise<void>((done) =>
    get({ host: "127.0.0.1", port, path: "/" }, (response) => {
      response.on("data", (chunk: Buffer) => (read += chunk.length))
      response.on("end", done)
    }),
  )
  await (
    await sent
  ).done
  server.close()
  expect(read).toBe(6_000_000)
  expect(seen.pressed).toBeGreaterThanOrEqual(1)
  expect(seen.pulled).toBe(6)
  expect(seen.finished).toBe(true)
})

it("closes the answer when a piece fails, so its reader is not left waiting", async () => {
  const seen = fresh()
  const { server, port, sent } = await serving((res) => {
    watched(res, seen, () => {})
    return sendStreamed(res, 200, pieces(seen, 6, 1_000, true))
  })
  const closed = new Promise<void>((done) =>
    get({ host: "127.0.0.1", port, path: "/" }, (response) => {
      response.on("data", () => {})
      response.on("error", () => done())
      response.on("close", done)
    }).on("error", () => done()),
  )
  await expect((await sent).done).rejects.toThrow("broken piece")
  await closed
  server.close()
  expect(seen.pulled).toBe(2)
  expect(seen.finished).toBe(true)
  expect(seen.pulledAtClose).toBe(2)
})

it("stops without writing when its reader leaves while the next piece is still being read", async () => {
  const seen = fresh()
  const { server, port, sent } = await serving((res) => {
    watched(res, seen, () => {})
    const closed = once(res, "close")
    return sendStreamed(
      res,
      200,
      new StreamedJson(async function* () {
        try {
          seen.pulled += 1
          yield "first"
          seen.pulled += 1
          await closed
          yield "second"
          seen.pulled += 1
          yield "third"
        } finally {
          seen.finished = true
        }
      }),
    )
  })
  const socket = connect(port, "127.0.0.1")
  await once(socket, "connect")
  socket.once("data", () => socket.destroy())
  socket.write("GET / HTTP/1.1\r\nhost: here\r\n\r\n")
  await (
    await sent
  ).done
  server.close()
  expect(seen.pulled).toBe(2)
  expect(seen.pulledAtClose).toBe(2)
  expect(seen.finished).toBe(true)
})
