import type { Server } from "node:http"
import { sweepStaleTurns } from "./aira/aira.js"
import type { Sql } from "./platform/pool.js"
import type { Track } from "./signals/signals.js"

type BackgroundJobs = {
  readonly session: Sql
  readonly now: () => number
  readonly track: Track
  readonly sweepAira: boolean
  readonly forwardFeedback: (() => void) | undefined
}

function everyThirtySeconds(server: Server, tick: () => void): void {
  server.once("listening", () => {
    tick()
    const interval = setInterval(tick, 30_000).unref()
    server.once("close", () => clearInterval(interval))
  })
}

export function startBackgroundJobs(server: Server, options: BackgroundJobs): void {
  if (options.sweepAira) {
    let sweeping = false
    everyThirtySeconds(server, () => {
      if (sweeping) return
      sweeping = true
      void sweepStaleTurns(options.session, options.now(), options.track)
        .catch(() => process.stderr.write("Aira stale turn sweep failed\n"))
        .finally(() => {
          sweeping = false
        })
    })
  }
  if (options.forwardFeedback) everyThirtySeconds(server, options.forwardFeedback)
}
