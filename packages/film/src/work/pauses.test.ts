import { expect, it } from "vitest"
import { pauses } from "./pauses.js"

const card = (drawn: () => boolean, read: () => void = () => undefined) =>
  ({
    SYNC_GPU_COMMANDS_COMPLETE: 1,
    TIMEOUT_EXPIRED: 2,
    fenceSync: () => ({}),
    clientWaitSync: () => (drawn() ? 1 : 2),
    deleteSync: () => undefined,
    flush: () => undefined,
    getParameter: () => null,
    bindFramebuffer: () => undefined,
    readPixels: read,
  }) as unknown as WebGL2RenderingContext

it("still hears a message while the graphics card never says a picture is drawn", async () => {
  let now = 0
  const pause = pauses(
    card(() => false),
    { now: () => (now += 600) },
  )
  await pause.untilDrawn()
  const { port1, port2 } = new MessageChannel()
  let heard = false
  port1.onmessage = () => {
    heard = true
  }
  port2.postMessage("seek")
  for (let waits = 0; waits < 5000 && !heard; waits++) await pause.untilDrawn()
  port1.close()
  expect(heard).toBe(true)
})

it("goes on listening to a card that once took longer than a second", async () => {
  let now = 0
  let reads = 0
  let slow = true
  const pause = pauses(
    card(
      () => !slow,
      () => {
        reads++
        slow = false
      },
    ),
    { now: () => (now += 600) },
  )
  await pause.untilDrawn()
  await pause.untilDrawn()
  expect(reads).toBe(1)
})

it("reads a pixel each time to wait for a card that never answers", async () => {
  let now = 0
  let reads = 0
  const pause = pauses(
    card(
      () => false,
      () => reads++,
    ),
    { now: () => (now += 600) },
  )
  for (let waits = 0; waits < 3; waits++) await pause.untilDrawn()
  expect(reads).toBe(3)
})
