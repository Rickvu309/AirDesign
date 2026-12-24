import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { productFormats } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { agent } from "./testing/kit-copy.js"
import { memoryDecks } from "./testing/memory-decks.js"

const host: DeckHost = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom)
let calls = 0
const next = () => `drawing-small${String((calls += 1))}`

type Said = { readonly code: string; readonly note: string }

async function advisoriesOf(script: string): Promise<readonly Said[]> {
  const session = { agent: "drawing-small", mint: next }
  const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
  const run = (code: string) =>
    callTool("airdesign_execute", { deck: created.fields.deck, script: code }, { ...session, once: next() }, host)
  const answer = await run(script)
  expect(answer.ok, JSON.stringify(answer.fields).slice(0, 600)).toBe(true)
  expect(small(answer.fields.problems as readonly Said[])).toEqual([])
  const found = (await run("findings()")).fields.result as {
    readonly clean: boolean
    readonly advisories?: readonly Said[]
  }
  return found.advisories ?? []
}

const small = (problems: readonly Said[]) => problems.filter(({ code }) => code === "drawing-small")

const plan = (w: number, h: number, box: string) => `const s=insert({kind:"slide"});
insert({parent:s,kind:"text",textStyle:"title",text:"Ground floor",box:{x:120,y:80,w:1680,h:72}});
const paths=[];
for(let i=0;i<16;i++)paths.push({d:"M0 "+(i*${h}/16)+"L${w} "+(i*${h}/16),stroke:"text",strokeWidth:2,fill:"none"});
paths.push({d:"M0 0L${w} 0L${w} ${h}L0 ${h}Z",stroke:"text",strokeWidth:4,fill:"none"});
draw({parent:s,paths,viewBox:[0,0,${w},${h}],box:${box}});`

const room = (box: string, pins: string) => `const s=insert({kind:"slide"});
insert({parent:s,kind:"text",textStyle:"title",text:"The island seats three",box:{x:120,y:80,w:1680,h:72}});
insert({kind:"block",block:"figure",parent:s,box:${box},camera:{azimuth:-35,elevation:30},
parts:[{name:"Floor",material:"Oak",shape:{kind:"box",size:[400,300,4]},at:[0,0,2]},{name:"Island",material:"Oak",shape:{kind:"box",size:[200,80,90]},at:[0,0,49]},{name:"Top",material:"Oak",shape:{kind:"box",size:[210,90,4]},at:[0,0,96]}],
pins:${pins},studio:{materials:[{name:"Oak",finish:"wood"}]}});`

const cutaway = `const s=insert({kind:"slide"});
insert({parent:s,kind:"text",textStyle:"title",text:"One room, two beds",box:{x:120,y:40,w:1680,h:65}});
insert({kind:"block",block:"figure",parent:s,box:{x:120,y:170,w:1680,h:680},camera:{azimuth:-35,elevation:30},
parts:[{name:"Floor",material:"Oak",shape:{kind:"box",size:[300,300,4]},at:[0,0,2]},{name:"Back wall",material:"Oak",shape:{kind:"box",size:[300,10,250]},at:[0,145,129]},{name:"Side wall",material:"Oak",shape:{kind:"box",size:[10,300,250]},at:[-145,0,129]},{name:"Bed",material:"Oak",shape:{kind:"box",size:[90,200,45]},at:[80,40,27]}],
pins:[{on:"Bed",label:"Oak bed"},{on:"Back wall",label:"Sage wall"}],studio:{materials:[{name:"Oak",finish:"wood"}]}});`

describe("drawing-small", () => {
  it("names a long plan drawn as a strip down a wide slide, with a quarter turn as the fix", async () => {
    const found = small(await advisoriesOf(plan(500, 2000, "{x:120,y:180,w:1176,h:860}")))
    expect(found).toHaveLength(1)
    expect(found[0]!.note).toMatch(/of the slide's body/)
    expect(found[0]!.note).toMatch(/quarter turn/)
  })

  it("names a square plan held short by a caption and asks to fill the empty sides", async () => {
    const caption =
      'insert({parent:s,kind:"text",textStyle:"caption",text:"Concept layout. Verify on site.",box:{x:120,y:740,w:1680,h:40}});'
    const found = small(await advisoriesOf(plan(1000, 1000, "{x:120,y:200,w:1680,h:500}") + caption))
    expect(found).toHaveLength(1)
    expect(found[0]!.note).toMatch(/stays empty\. Fill that space/)
  })

  it(
    "names a labelled cutaway left at the body's height under a short title, and its box clears it",
    { timeout: scriptLimits.ms },
    async () => {
      const found = small(await advisoriesOf(cutaway))
      expect(found).toHaveLength(1)
      const box = found[0]!.note.match(/box: (\{ x: 120, y: \d+, w: 1680, h: \d+ \})/)?.[1]
      expect(box, found[0]!.note).toBeDefined()
      expect(small(await advisoriesOf(cutaway.replace("{x:120,y:170,w:1680,h:680}", box!)))).toEqual([])
    },
  )

  it("never asks a plan only a little taller than wide, held beside its schedule, to turn", async () => {
    const schedule =
      'insert({parent:s,kind:"text",textStyle:"body2",text:"Home office 9.6 m2",box:{x:1296,y:200,w:504,h:600}});'
    const found = small(await advisoriesOf(plan(1000, 1450, "{x:120,y:180,w:1152,h:700}") + schedule))
    expect(found).toEqual([])
  })

  it("stays quiet when the same plan runs across the slide", async () => {
    expect(small(await advisoriesOf(plan(2000, 500, "{x:120,y:180,w:1680,h:860}")))).toEqual([])
  })

  it(
    "names a labelled room squeezed into half the body and gives the block a box to grow into",
    { timeout: scriptLimits.ms },
    async () => {
      const pins =
        '[{on:"Island",label:"Walnut island"},{on:"Top",label:"Quartz top"},{on:"Floor",label:"Terrazzo floor"}]'
      const found = small(await advisoriesOf(room("{x:120,y:280,w:816,h:520}", pins)))
      expect(found).toHaveLength(1)
      const box = found[0]!.note.match(/box: (\{ x: 120, y: \d+, w: 1680, h: \d+ \})/)?.[1]
      expect(box, found[0]!.note).toBeDefined()
      expect(small(await advisoriesOf(room(box!, pins)))).toEqual([])
    },
  )

  it("stays quiet on a room that fills the body", { timeout: scriptLimits.ms }, async () => {
    expect(small(await advisoriesOf(room("{x:120,y:176,w:1680,h:860}", "[]")))).toEqual([])
  })

  describe("on a poster page", { timeout: scriptLimits.ms }, () => {
    const onPoster = async (script: string) => {
      const { call, made } = agent(productFormats.page.find(({ name }) => name === "poster")!.size)
      const { deck } = await made()
      const placed = await call("execute", { deck, script })
      expect(placed.ok, JSON.stringify(placed.fields).slice(0, 600)).toBe(true)
      const { result } = (await call("execute", { deck, script: "findings()" })).fields
      return (result as { readonly advisories?: readonly Said[] }).advisories ?? []
    }
    const jar = (box: string) => `insert({ parent: get().slides[0], kind: "block", block: "figure", box: ${box},
parts: [{ name: "Jar", material: "Oak", shape: { kind: "box", size: [60, 60, 110] }, at: [0, 0, 55] }],
studio: { materials: [{ name: "Oak", finish: "wood" }] } });`

    it("leaves a product that covers a quarter of the page alone", async () => {
      expect(small(await onPoster(jar("{ x: 400, y: 700, w: 1200, h: 1500 }")))).toEqual([])
    })

    it("names one lost in the page, and says page", async () => {
      const found = small(await onPoster(jar("{ x: 700, y: 1100, w: 560, h: 560 }")))
      expect(found).toHaveLength(1)
      expect(found[0]!.note).toMatch(/of the page's body.* a page built on a drawing gives it at least 20%/u)
      expect(found[0]!.note).not.toMatch(/slide/u)
    })

    it("turns a drawing that lies across a tall page to run down it", async () => {
      const lying = plan(1600, 200, "{x:160,y:1300,w:1680,h:210}")
      const [found] = small(await onPoster(lying))
      expect(found!.note).toMatch(/runs across free space that is taller than wide.* quarter turn so it runs down/u)
    })
  })
})
