import { fillWith, matteWith, openModel, type Run } from "./models.ts"
import { photoWork } from "./photo-work.ts"
import type { ChildSetup, PhotoAsk, PhotoDone } from "./photo-wire.ts"

const setup = JSON.parse(process.argv[2] ?? "") as ChildSetup

async function timed<Done>(what: string, work: Promise<Done>): Promise<Done> {
  const from = performance.now()
  const done = await work
  process.stderr.write(`${setup.model} ${what} in ${String(Math.round(performance.now() - from))} ms\n`)
  return done
}

async function open(): Promise<Run> {
  const run = await timed("opened", openModel(setup))
  return (feeds) => timed("ran", run(feeds))
}

let opened: Promise<Run> | undefined
const run = () => (opened ??= open())
const engines = { matte: matteWith(setup.model === "lama" ? "birefnet" : setup.model, run), fill: fillWith(run) }

async function answer(ask: PhotoAsk): Promise<void> {
  const done = await photoWork(ask, engines).catch((error: unknown): PhotoDone => ({
    failed: error instanceof Error ? error.message : "unknown",
  }))
  process.send?.(done)
}

process.on("disconnect", () => process.exit(0))

process.on("message", (ask: PhotoAsk) => {
  void answer(ask).then(() => globalThis.gc?.())
})
