import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { guide } from "@airdesign/taste"
import { expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const studio = guide("studio", "deck")?.markdown ?? ""
const host: DeckHost = {
  ...memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom),
  screenshots: async (_deck, _fold, slides) => new Map(slides.map((slide) => [slide, "QUFB"])),
}
let calls = 0
const next = () => `studio-shipping${String((calls += 1))}`

async function newDeck() {
  const session = { agent: "studio-shipping", mint: next }
  const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
  expect(created.ok, JSON.stringify(created.fields)).toBe(true)
  return (script: string) =>
    callTool("airdesign_execute", { deck: created.fields.deck, script }, { ...session, once: next() }, host)
}

it("teaches the shipping loop before the field sample, inside half the skill cap", () => {
  expect(Buffer.byteLength(studio)).toBeLessThanOrEqual(12_000)
  const at = studio.indexOf("## Reach a figure worth shipping")
  expect(at).toBeGreaterThanOrEqual(0)
  expect(at).toBeLessThan(studio.indexOf("## Draw a detailed component"))
  const section = studio.slice(at, studio.indexOf("## Draw a detailed component"))
  for (const line of ["`study`", "`products`", "sweep", "`problems`", "screenshot", "before its finish"]) {
    expect(section, line).toContain(line)
  }
  expect(section).not.toContain("—")
  expect(section).not.toContain("·")
})

it(
  "cuts the shell and gives the decisive part its teeth from the shipping loop",
  { timeout: scriptLimits.ms },
  async () => {
    const section = studio.split("## Reach a figure worth shipping")[1]?.split("\n## ")[0] ?? ""
    const script = /\n```\n([\s\S]*?)\n```\n/.exec(section)?.[1]
    expect(script).toBeDefined()
    const send = await newDeck()
    const made = await send(`
        const slide=insert({kind:"slide"});
        insert({kind:"block",block:"figure",parent:slide,studio:{materials:[{name:"Steel",finish:"steel"}]},parts:[
          {name:"Shell",material:"Steel",shape:{kind:"cylinder",radius:18,height:24,segments:48}},
          {name:"Tooth",material:"Steel",at:[0,31.5,0],shape:{kind:"cylinder",radius:4,height:8,segments:24}}
        ]});
      `)
    expect(made.ok, JSON.stringify(made.fields).slice(0, 600)).toBe(true)
    const edited = await send(`const target = ${JSON.stringify(made.fields.result)};\n${script!}`)
    expect(edited.ok, JSON.stringify(edited.fields).slice(0, 800)).toBe(true)
    expect(edited.fields.result).toEqual([])
    const saved = await send(`
        const p=get({target:${JSON.stringify(made.fields.result)}}).origin.props;
        const shell=p.parts.find(part=>part.name==="Shell").shape;
        const tooth=p.parts.find(part=>part.name==="Tooth").shape;
        [shell.sweep, tooth.kind, tooth.teeth, p.camera, p.pins]
      `)
    expect(saved.fields.result).toEqual([
      220,
      "gear",
      16,
      { azimuth: 24, elevation: 16 },
      [{ on: "Tooth", label: "Meshing teeth" }],
    ])
  },
)
