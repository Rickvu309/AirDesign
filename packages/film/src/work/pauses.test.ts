import { expect, it } from "vitest"
import { pauses } from "./pauses.js"

const silent = {
  SYNC_GPU_COMMANDS_COMPLETE: 1,
  TIMEOUT_EXPIRED: 2,
  fenceSync: () => ({}),
  clientWaitSync: () => 2,
  deleteSync: () => undefined,
  flush: () => undefined,
  finish: () => undefined,
} as unknown as WebGL2RenderingContext

it("still hears a message while the graphics card never says a picture is drawn", async () => {
  let now = 0
  const pause = pauses(silent, { now: () => (now += 600) })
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
