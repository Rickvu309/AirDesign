import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { availableParallelism } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { photoServer } from "./photo-server.ts"
import { PhotoWorker } from "./photo-worker.ts"

const idleMs = 60_000
const jobMs = 170_000
const mostThreads = 4
const filmChild = new URL(import.meta.url.endsWith(".ts") ? "./film-child.ts" : "./film-child.js", import.meta.url)

const named = JSON.parse(readFileSync(new URL("../models.json", import.meta.url), "utf8")) as readonly {
  file: string
}[]
const models = path.resolve(process.env.PHOTO_MODELS ?? fileURLToPath(new URL("../models", import.meta.url)))
const folder = path.resolve(process.env.PHOTO_FILMS ?? fileURLToPath(new URL("../films", import.meta.url)))
const secret = process.env.PHOTO_SECRET ?? ""
const threads = Number(process.env.PHOTO_THREADS ?? Math.min(mostThreads, availableParallelism()))
const port = Number(process.env.PORT ?? 3100)

const missing = named.map(({ file }) => file).filter((file) => !existsSync(path.join(models, file)))
const refusal =
  secret === ""
    ? "PHOTO_SECRET is not set."
    : missing.length > 0
      ? `${models} lacks ${missing.join(", ")}. Run: pnpm --filter @airdesign/photo models`
      : !Number.isInteger(threads) || threads < 1
        ? "PHOTO_THREADS is not a whole number above 0."
        : undefined

if (refusal === undefined) {
  mkdirSync(folder, { recursive: true })
  for (const left of readdirSync(folder).filter((name) => name.startsWith("film-")))
    rmSync(path.join(folder, left), { recursive: true, force: true })
  const worker = new PhotoWorker({ models, threads, idleMs, jobMs })
  const films = new PhotoWorker({
    models,
    threads,
    idleMs,
    jobMs,
    file: filmChild,
    allowed: ["--allow-child-process", `--allow-fs-read=${folder}`],
  })
  const server = photoServer({
    secret,
    work: (ask, signal) => (ask.op === "recording" || ask.op === "shots" ? films : worker).ask(ask, signal),
    write: (line) => process.stdout.write(`${line}\n`),
    folder,
  })
  server.listen(port, () => process.stdout.write(`photo listens on ${String(port)}, ${String(threads)} threads\n`))
  const leave = () => {
    server.close(() => void Promise.all([worker.stop(), films.stop()]))
    server.closeIdleConnections()
  }
  process.once("SIGTERM", leave)
  process.once("SIGINT", leave)
} else {
  process.stderr.write(`${refusal}\n`)
  process.exitCode = 1
}
