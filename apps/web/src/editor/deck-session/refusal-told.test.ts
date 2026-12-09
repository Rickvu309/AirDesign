import * as doom from "@airdesign/doom"
import type { DoomDeck } from "@airdesign/live"
import { expect, it } from "vitest"
import { toldDeck } from "./refusal-told"

it("tells the person when undo or redo finds its layers changed by someone else, and stays quiet with nothing to undo", async () => {
  const { refusalCopy } = await import("@/copy/editor-copy")
  const answers = [
    { ok: false, reason: "changed" },
    { ok: false, reason: "nothing" },
  ] as const
  let at = 0
  const deck = { view: () => doom.emptyDoom, undo: () => answers[at++]!, redo: () => answers[0] } as unknown as DoomDeck
  const said: string[] = []
  const hidden = { show: () => undefined, hide: () => undefined }
  const told = toldDeck(deck, (text) => said.push(text), hidden)
  told.undo()
  told.undo()
  told.redo()
  expect(said).toEqual([refusalCopy.undoChanged, refusalCopy.redoChanged])
})
