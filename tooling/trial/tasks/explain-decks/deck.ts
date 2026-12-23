import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

import { pictureName } from "../../src/judge.ts"
import { contactSheet, pickDeck, slideFile, takeShots, type Ask, type DeckHead } from "../deck-bench/deck.ts"
import { idOf, slidesScript } from "../exhibit/picture.ts"
import { callTool, type Session } from "../three-slides/deck.ts"

export type DeckPictures = { readonly slides: number; readonly shots: readonly Buffer[]; readonly fault?: string }

export const takeDeck = async (ask: Ask): Promise<DeckPictures> => {
  const state = (await ask("airdesign_get_app_state", {})).structuredContent ?? {}
  const deck = pickDeck((state["decks"] ?? []) as readonly DeckHead[], undefined)
  if (deck === undefined) return { slides: 0, shots: [], fault: "the person has no deck" }
  const read = (await ask("airdesign_execute", { deck, script: slidesScript })).structuredContent?.["result"]
  const slides = ((read as { slides?: readonly unknown[] } | undefined)?.slides ?? [])
    .map(idOf)
    .filter((id) => id !== undefined)
  if (slides.length === 0) return { slides: 0, shots: [], fault: "the deck has no slide" }
  const shots = await takeShots(ask, deck, slides)
  return {
    slides: slides.length,
    shots,
    ...(shots.length === slides.length
      ? {}
      : { fault: `${shots.length} pictures came back for ${slides.length} slides` }),
  }
}

export const keepDeck = async (run: string, shots: readonly Buffer[]): Promise<void> => {
  shots.forEach((shot, at) => writeFileSync(path.join(run, slideFile(at)), shot))
  if (shots.length > 0) writeFileSync(path.join(run, pictureName), await contactSheet(shots))
}

if (import.meta.main) {
  const run = path.join(process.env["TRIAL_WORKSPACE"] ?? process.cwd(), "..")
  const session = JSON.parse(readFileSync(path.join(run, "session.json"), "utf8")) as Session
  let id = 0
  const { slides, shots, fault } = await takeDeck((name, args) => callTool(session, name, args, ++id))
  await keepDeck(run, shots)
  console.log(`${slides} slide(s), ${shots.length} picture(s)`)
  if (fault !== undefined) {
    console.log(fault)
    process.exitCode = 1
  }
}
