import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect } from "vitest"

import { callTool, type DeckHost, type Session } from "../index.js"
import { brandImages } from "./brand-logos.js"
import { memoryDecks } from "./memory-decks.js"
import { photoStandIn } from "./photo-stand-in.js"

const film = (w: number, h: number) =>
  doom.doomFromTree({ theme: testTheme, size: { w, h, product: "motion" }, slides: [{ children: [] }] }).doom

const layer = (name: string, y: number) => ({
  type: "shape" as const,
  name,
  props: { box: { x: 200, y, w: 900, h: 120, rotation: 0, flipH: false, flipV: false } },
})
const shotOfLayers = { props: { timing: { beats: 8 } }, children: [layer("Button", 200), layer("Card", 500)] }

export const layeredFilm = () =>
  doom.doomFromTree({
    theme: testTheme,
    size: { w: 1920, h: 1080, product: "motion" },
    slides: [shotOfLayers, shotOfLayers],
  }).doom

export async function openFilm(extra: Partial<DeckHost> = {}, [w, h] = [1920, 1080]) {
  const decks = memoryDecks(() => film(w!, h!))
  const host: DeckHost = {
    ...decks,
    images: brandImages,
    photo: photoStandIn(),
    traceImage: async () => ({ rgba: new Uint8Array([220, 40, 30, 255]), width: 1, height: 1 }),
    measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }),
    ...extra,
  }
  let calls = 0
  const pictures: string[] = []
  const session: Session = { agent: "aira", mint: () => `minted${String(calls)}` }
  const call = async (args: unknown) => {
    session.once = `call${String((calls += 1))}`
    const answer = await callTool("airdesign_execute", args, session, host)
    pictures.push(...(answer.screenshots ?? []))
    return answer.fields as Record<string, any>
  }
  const deck = (await call({ script: "createDeck()" })).deck as DeckId
  const run = (script: string, runId?: string) => call({ deck, script, ...(runId === undefined ? {} : { runId }) })
  const landed = async (script: string, runId?: string) => {
    const answer = await run(script, runId)
    expect(answer.ok, JSON.stringify(answer)).toBe(true)
    return answer
  }
  const forget = (photo: string) => {
    const fold = decks.decks.get(deck)!
    const node = doom.deckNode(fold)!
    const film = Object.entries(doom.propOf(node, "film") ?? {}).filter(([key]) => key !== `material.${photo}`)
    const without = { ...node, film: Object.fromEntries(film) } as doom.Node
    decks.decks.set(deck, { ...fold, nodes: new Map(fold.nodes).set(node.id, without) })
  }
  return { run, landed, pictures, forget, fold: () => decks.decks.get(deck)! }
}

export const photo = 'const photo = insert({ kind: "photo", name: "Kite", image: "brand:stripe.com", cutOut: true })\n'
