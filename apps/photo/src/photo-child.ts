import { fillWith, matteWith, openModel, readersOf, type Run, wordsOf } from "./models.ts"
import { photoWork } from "./photo-work.ts"
import type { ChildSetup, PhotoAsk, PhotoDone } from "./photo-wire.ts"

const setup = JSON.parse(process.argv[2] ?? "") as ChildSetup

let opened: Promise<Run> | undefined
const run = () => (opened ??= openModel(setup))
const { model } = setup
const engines = {
  matte: matteWith(model === "lama" || model === "place" || model === "split" ? "birefnet" : model, run),
  fill: fillWith(run),
  read: readersOf(setup),
  words: wordsOf(setup),
}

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
