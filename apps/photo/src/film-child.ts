import { NotAFilm } from "./record/film.ts"
import { recordingOf, shotsOf } from "./record/record.ts"
import type { FilmAsk, PhotoDone } from "./photo-wire.ts"

async function answer(ask: FilmAsk): Promise<PhotoDone> {
  try {
    return ask.op === "recording"
      ? { recording: await recordingOf(ask.file) }
      : await shotsOf(ask.file, ask.seconds, ask.widest)
  } catch (error) {
    return error instanceof NotAFilm
      ? { refusal: "film" }
      : { failed: error instanceof Error ? error.message : "unknown" }
  }
}

process.on("disconnect", () => process.kill(-process.pid, "SIGKILL"))

process.on("message", (ask: FilmAsk) => {
  void answer(ask).then((done) => {
    process.send?.(done)
    globalThis.gc?.()
  })
})
