import * as doom from "@airdesign/doom"
import { style } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

function agent() {
  const host = memoryDecks(
    () => doom.doomFromTree({ theme: style("consulting")!.theme, slides: [{ children: [] }] }).doom,
  )
  let calls = 0
  const session: Session = { agent: "mangaka", mint: () => `mangaka-${String(++calls)}` }
  const call = (tool: string, args: Record<string, unknown>) => {
    session.once = `call-${String(++calls)}`
    return callTool(tool, args, session, host)
  }
  return {
    execute: (script: string, deck?: unknown) =>
      call("airdesign_execute", { script, ...(deck === undefined ? {} : { deck }) }),
    saved: () => [...host.decks.values()][0]!,
  }
}

const panel = `const page = get().slides[0]
const panel = insert({ kind: "frame", name: "Panel", parent: page, box: { x: 60, y: 60, w: 900, h: 900 }, clip: true })`

const person = (props: string) =>
  `${panel}
insert({ kind: "block", block: "character", parent: panel, box: { x: 40, y: 40, w: 400, h: 820 }, ${props} })`

const originOf = (fold: doom.Doom) =>
  [...fold.nodes.values()].map((node) => doom.propOf(node, "origin")).find((each) => each?.block === "character")

describe("a character with a look the library lacks", () => {
  it("lands with the nearest look, names each swap and its options, and keeps the swapped value", async () => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
    const answer = await by.execute(
      person('look: { build: "adult", outfit: "spacesuit", hair: "mohawk" }, holding: { right: "flashlight" }'),
      deck,
    )
    expect(answer.fields.ok, JSON.stringify(answer.fields)).toBe(true)
    const swapped = answer.fields.swapped as readonly string[]
    expect(swapped.join(" ")).toMatch(/look\.outfit "spacesuit" is drawn as "flightSuit"/u)
    expect(swapped.join(" ")).toMatch(/look\.hair "mohawk" is drawn as "short"/u)
    expect(swapped.join(" ")).toMatch(/holding\.right "flashlight" is drawn as "lantern"/u)
    expect(swapped.join(" ")).toMatch(/school, schoolboy, gakuran, casual, home/u)
    expect(String(answer.fields.note)).toContain('"spacesuit"')
    const props = originOf(by.saved())!.props as { look: Record<string, string>; holding: Record<string, string> }
    expect(props.look).toEqual({ build: "adult", outfit: "flightSuit", hair: "short" })
    expect(props.holding).toEqual({ right: "lantern" })
  })

  it("leaves out a held thing with no near meaning and says how to wear a helmet", async () => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
    const answer = await by.execute(person('look: { outfit: "flight suit" }, holding: { left: "helmet" }'), deck)
    expect(answer.fields.ok, JSON.stringify(answer.fields)).toBe(true)
    const swapped = (answer.fields.swapped as readonly string[]).join(" ")
    expect(swapped).toMatch(/look\.outfit "flight suit" is drawn as "flightSuit"/u)
    expect(swapped).toMatch(/holding\.left "helmet" is left out/u)
    expect(swapped).toMatch(/headwear: "helmet"/u)
    const props = originOf(by.saved())!.props as { holding: Record<string, string> }
    expect(props.holding).toEqual({})
  })

  it("names a swap once however many characters make it", async () => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
    const twice = `${person('look: { outfit: "flight suit" }')}
insert({ kind: "block", block: "character", parent: panel, box: { x: 460, y: 40, w: 400, h: 820 }, look: { outfit: "flight suit" } })`
    const answer = await by.execute(twice, deck)
    expect(answer.fields.swapped).toHaveLength(1)
  })

  it("says nothing when every look value exists", async () => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
    const answer = await by.execute(
      person('look: { outfit: "dress", hair: "bun" }, holding: { right: "umbrella" }'),
      deck,
    )
    expect(answer.fields.ok, JSON.stringify(answer.fields)).toBe(true)
    expect(answer.fields.swapped).toBeUndefined()
  })

  it("swaps on update too, so a fix never resends the page", async () => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
    await by.execute(person('look: { outfit: "school" }'), deck)
    const id = [...by.saved().nodes.values()].find((node) => doom.propOf(node, "origin")?.block === "character")!.id
    const answer = await by.execute(
      `update({ target: "${id}", props: { look: { outfit: "Ao Dai" }, with: "skateboard" } })`,
      deck,
    )
    expect(answer.fields.ok, JSON.stringify(answer.fields)).toBe(true)
    const swapped = (answer.fields.swapped as readonly string[]).join(" ")
    expect(swapped).toMatch(/look\.outfit "Ao Dai" is drawn as "aoDai"/u)
    expect(swapped).toMatch(/with "skateboard" is drawn as "auto"/u)
    expect((originOf(by.saved())!.props as { look: Record<string, string> }).look).toEqual({ outfit: "aoDai" })
  })
})
