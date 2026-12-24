import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { guide } from "@airdesign/taste"
import { expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const host: DeckHost = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom)
let calls = 0
const next = () => `study-leaf${String((calls += 1))}`

type Label = readonly [string, { readonly x: number; readonly w: number }]

it(
  "labels the leaf as judged: vein and cuticle on the left, the stoma and gases on the right",
  { timeout: scriptLimits.ms },
  async () => {
    const script = /\n```\n([\s\S]*?)\n```/.exec(guide("study-leaf", "deck")!.markdown)![1]!
    const session = { agent: "study-leaf", mint: next }
    const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
    const send = (code: string) =>
      callTool("airdesign_execute", { deck: created.fields.deck, script: code }, { ...session, once: next() }, host)
    const made = await send(script)
    expect(made.ok, JSON.stringify(made.fields).slice(0, 900)).toBe(true)
    const read = await send(
      `const f=get({target:${JSON.stringify(made.fields.result)}});[f.box.w,f.nodes.filter(n=>n.kind==="text").map(n=>[n.text,n.box])]`,
    )
    const [width, labels] = read.fields.result as [number, Label[]]
    const side = (start: string) => {
      const [, box] = labels.find(([text]) => text.startsWith(start))!
      return box.x + box.w / 2 < width / 2 ? "left" : "right"
    }
    expect(["Waxy cuticle", "Vein", "Lower epidermis", "CO2 in"].map(side)).toEqual(["left", "left", "right", "right"])
  },
)
