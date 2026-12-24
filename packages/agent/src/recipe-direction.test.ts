import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { guide } from "@airdesign/taste"
import { expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const host: DeckHost = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom)
let calls = 0
const next = () => `recipe-direction${String((calls += 1))}`

type Label = readonly [string, { readonly x: number; readonly w: number }]

const labelsOf = async (recipe: string) => {
  const script = /\n```\n([\s\S]*?)\n```/.exec(guide(recipe, "deck")!.markdown)![1]!
  const session = { agent: "recipe-direction", mint: next }
  const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
  const send = (code: string) =>
    callTool("airdesign_execute", { deck: created.fields.deck, script: code }, { ...session, once: next() }, host)
  const made = await send(script)
  expect(made.ok, JSON.stringify(made.fields).slice(0, 900)).toBe(true)
  const read = await send(
    `const f=get({target:${JSON.stringify(made.fields.result)}});f.nodes.filter(n=>n.kind==="text").map(n=>[n.text,n.box])`,
  )
  return read.fields.result as Label[]
}

const centre = (labels: Label[], start: string) => {
  const found = labels.find(([text]) => text.startsWith(start))
  expect(found, `${start} in ${labels.map(([text]) => text).join(" | ")}`).toBeDefined()
  return found![1].x + found![1].w / 2
}

it.each([
  ["study-neuron", "Dendrites", "Terminal releases"],
  ["study-sound", "Cone pushes", "The wave carries"],
  ["study-transformer", "Primary winding", "Secondary winding"],
  ["study-nephron", "Glomerulus", "Collecting duct"],
  ["study-flower", "Anther produces", "Stigma receives"],
  ["study-eye", "Light enters", "Optic nerve"],
  ["study-water-cycle", "Evaporation", "Precipitation"],
  ["study-subduction", "Dense oceanic crust", "Lighter continental crust"],
  ["study-digestion", "Liver", "Stomach"],
  ["study-brain", "Frontal lobe", "Occipital lobe"],
  ["mechanism-universal-joint", "Input turns", "Output speeds"],
])("%s reads left to right from %s to %s", { timeout: scriptLimits.ms }, async (recipe, left, right) => {
  const labels = await labelsOf(recipe)
  expect(centre(labels, left)).toBeLessThan(centre(labels, right))
})
