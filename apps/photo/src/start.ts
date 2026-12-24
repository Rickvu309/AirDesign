import { existsSync } from "node:fs"
import { availableParallelism } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { photoServer } from "./photo-server.ts"
import { PhotoWorker } from "./photo-worker.ts"
import type { ModelName } from "./photo-wire.ts"

const idleMs = 60_000
const jobMs = 85_000
const mostThreads = 8

const names: readonly ModelName[] = ["birefnet", "ben2", "lucida", "lama"]
const models = path.resolve(process.env.PHOTO_MODELS ?? fileURLToPath(new URL("../models", import.meta.url)))
const secret = process.env.PHOTO_SECRET ?? ""
const threads = Number(process.env.PHOTO_THREADS ?? Math.min(mostThreads, availableParallelism()))
const port = Number(process.env.PORT ?? 3100)

const missing = names.filter((name) => !existsSync(path.join(models, `${name}.onnx`)))
const refusal =
  secret === ""
    ? "PHOTO_SECRET is not set."
    : missing.length > 0
      ? `No model file for ${missing.join(", ")} in ${models}. Run: pnpm --filter @airdesign/photo models`
      : !Number.isInteger(threads) || threads < 1
        ? "PHOTO_THREADS is not a whole number above 0."
        : undefined

if (refusal === undefined) {
  const worker = new PhotoWorker({ models, threads, idleMs, jobMs })
  const server = photoServer({
    secret,
    work: (ask, signal) => worker.ask(ask, signal),
    write: (line) => process.stdout.write(`${line}\n`),
  })
  server.listen(port, () => process.stdout.write(`photo listens on ${String(port)}, ${String(threads)} threads\n`))
  const leave = () => {
    server.close(() => void worker.stop())
    server.closeIdleConnections()
  }
  process.once("SIGTERM", leave)
  process.once("SIGINT", leave)
} else {
  process.stderr.write(`${refusal}\n`)
  process.exitCode = 1
}
