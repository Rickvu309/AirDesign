import { storedPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { guide, styles } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const host: DeckHost = {
  ...memoryDecks(
    () => doom.doomFromTree({ theme: styles.find((style) => style.id === "house")!.theme, slides: [] }).doom,
  ),
  images: async (_deck, names) =>
    new Map(names.map((name) => [name, { ok: true, asset: storedPicture("a".repeat(64)), width: 1200, height: 800 }])),
}
let calls = 0
const next = () => `interior${String((calls += 1))}`

async function render(code: string) {
  const session = { agent: "interior", mint: next }
  const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
  const script = `${code}
    const nodes=get({target:get().slides.at(-1)}).nodes;
    ({words:nodes.map(n=>n.text).filter(Boolean).join(" "), pictures:nodes.filter(n=>n.kind==="picture").length})`
  const made = await callTool(
    "airdesign_execute",
    { deck: created.fields.deck, script },
    { ...session, once: next() },
    host,
  )
  expect(made.ok, JSON.stringify(made.fields).slice(0, 900)).toBe(true)
  expect(made.fields.problems).toEqual([])
  const result = made.fields.result as { words: string; pictures: number }
  expect(result.words).not.toMatch(
    /replace every row|this client['’]s rooms|insert here|placeholder|your (?:image|text)|read the guide/i,
  )
  return result
}

const photo = '"https://images.example.com/room.jpg"'
const room =
  '{camera:{eye:[0,-200,140],azimuth:-90,elevation:9},parts:[{name:"Wall",material:"Wall",at:[0,200,140],shape:{kind:"box",size:[500,10,280]}}],studio:{materials:[{name:"Wall",finish:"stone"}]}}'
const examples = [
  ["mood-board", 0, "", "Material study in 3D", 1],
  [
    "mood-board",
    1,
    `mood(Array(8).fill(${photo}),"Reference interiors from the project brief");`,
    "Light through linen",
    8,
  ],
  ["finish-board", 0, "", "WD-01", 2],
  ["small-room", 0, "", "SHOWER ROOM", 1],
  ["room-spreads", 0, `cover(${room},"Willow House","Tây Hồ, Hà Nội","Two bedrooms");`, "Willow House", 1],
  [
    "room-spreads",
    1,
    `spread({paths:[{d:"M0 0H5V4H0Z",stroke:"text",strokeWidth:.12,fill:"background"}],viewBox:[-.2,-.2,5.4,4.4]},${room},"LIVING ROOM","A seat near the window","Clear space beside the sofa");`,
    "Clear space",
    1,
  ],
  ["room-spreads", 2, `compare(${photo},${room});`, "Proposed view", 2],
  ["room-spreads", 3, "", "600", 0],
] as const

describe("interior concept decks", () => {
  it("leads from a deck to the room and plan guides", () => {
    for (const page of ["air-mode", "new-deck"]) expect(guide(page, "deck")?.markdown).toContain("`interior-concept`")
    for (const page of [
      "archetype-room",
      "small-room",
      "plan",
      "studio-furniture",
      "studio-light",
      "mood-board",
      "finish-board",
      "room-spreads",
    ])
      expect(guide("interior-concept", "deck")?.markdown).toContain(`\`${page}\``)
  })

  it("pairs the shower with its glass sample on a small room board", { timeout: 2 * scriptLimits.ms }, async () => {
    const script = guide("small-room", "deck")?.markdown.split("```")[1] ?? ""
    const result = await render(script.replace("const board=false;", "const board=true;"))
    expect(result.pictures).toBe(2)
    expect(result.words).toContain("GL-01")
  })

  it.each(examples)(
    "shows only client copy in %s example %i",
    { timeout: 2 * scriptLimits.ms },
    async (name, index, invoke, words, pictures) => {
      const scripts = [...(guide(name, "deck")?.markdown.matchAll(/\n```(?:js)?\n([\s\S]*?)\n```/g) ?? [])]
      const code = scripts[index]?.[1]
      expect(code).toBeDefined()
      const result = await render(`${code}\n${invoke}`)
      expect(result.words).toContain(words)
      expect(result.pictures).toBe(pictures)
    },
  )
})
