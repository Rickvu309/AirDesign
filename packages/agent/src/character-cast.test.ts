import * as doom from "@airdesign/doom"
import { style } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

async function agent() {
  const host = memoryDecks(
    () => doom.doomFromTree({ theme: style("consulting")!.theme, slides: [{ children: [] }] }).doom,
  )
  let calls = 0
  const session: Session = { agent: "mangaka", mint: () => `mangaka-${String(++calls)}` }
  const call = (tool: string, args: Record<string, unknown>) => {
    session.once = `call-${String(++calls)}`
    return callTool(tool, args, session, host)
  }
  const made = await call("airdesign_execute", { script: 'createDeck({ style: "consulting" })' })
  const deck = made.fields.deck
  return {
    execute: (script: string) => call("airdesign_execute", { script, deck }),
    undo: (runId: unknown) => call("airdesign_undo_run", { deck, runId }),
    saved: () => [...host.decks.values()][0]!,
  }
}

const panel = (at: number) =>
  `insert({ kind: "frame", name: "Panel", parent: get().slides[0], box: { x: ${String(at)}, y: 60, w: 300, h: 600 }, clip: true })`

const person = (at: number, props: string) =>
  `insert({ kind: "block", block: "character", parent: ${panel(at)}, box: { x: 20, y: 20, w: 240, h: 540 }, ${props} })`

type Look = Readonly<Record<string, string>>
const looks = (fold: doom.Doom) =>
  [...fold.nodes.values()]
    .flatMap((node) => {
      const origin = doom.propOf(node, "origin")
      return origin?.block === "character" ? [origin.props as { look: Look; partner: Look }] : []
    })
    .map(({ look, partner }) => ({ look, partner }))
const drawingOf = (fold: doom.Doom) =>
  [...fold.nodes.values()]
    .filter((node) => doom.propOf(node, "origin")?.block === "character")
    .map((node) =>
      doom
        .descendantsOf(fold, node.id)
        .map((each) => JSON.stringify(doom.propOf(each, "geometry")))
        .join(),
    )

describe("a cast of characters", { timeout: 60_000 }, () => {
  it("draws a named look again wherever the name is given, in a later call too", async () => {
    const by = await agent()
    const first = await by.execute(person(60, 'look: { name: "Mai", hair: "long", outfit: "dress", hairInk: "tone" }'))
    expect(first.fields.ok, JSON.stringify(first.fields)).toBe(true)
    const again = await by.execute(
      `${person(400, 'look: "Mai", pose: "walk"')}\n${person(740, 'look: "Ken", pose: "hug", partner: "Mai"')}`,
    )
    expect(again.fields.ok, JSON.stringify(again.fields)).toBe(true)
    const mai = { name: "Mai", hair: "long", outfit: "dress", hairInk: "tone" }
    const [one, two, three] = looks(by.saved())
    expect(one!.look).toEqual(mai)
    expect(two!.look).toEqual(mai)
    expect(three!.partner).toEqual(mai)
    expect(three!.look.name).toBe("Ken")
    expect(three!.look.hair).not.toBe("long")
  })

  it("names a new cast member's look and how to change it", async () => {
    const by = await agent()
    const answer = await by.execute(person(60, 'look: "Linh"'))
    expect(answer.fields.ok, JSON.stringify(answer.fields)).toBe(true)
    const said = (answer.fields.swapped as readonly string[]).join(" ")
    expect(said).toMatch(/"Linh" has no look yet/u)
    expect(said).toContain('look: { name: "Linh"')
    expect(said).toMatch(/face: "(?:plain|soft|sharp|bold|long|young|lean|broad|fine)"/u)
    const again = await by.execute(person(400, 'look: "linh"'))
    expect(again.fields.swapped).toBeUndefined()
    const [one, two] = looks(by.saved())
    expect(two!.look).toEqual(one!.look)
  })

  it("redraws every panel of a cast member when one panel changes the look, and undoes it in one run", async () => {
    const by = await agent()
    await by.execute(
      `${person(60, 'look: { name: "Mai", hair: "bob" }')}\n${person(400, 'look: "Mai", pose: "walk"')}\n${person(740, 'look: { name: "Ken", hair: "short" }')}`,
    )
    const before = drawingOf(by.saved())
    const ids = [...by.saved().nodes.values()]
      .filter((node) => doom.propOf(node, "origin")?.block === "character")
      .map((node) => node.id)
    const changed = await by.execute(`update({ target: "${ids[0]!}", props: { look: { name: "Mai", hair: "long" } } })`)
    expect(changed.fields.ok, JSON.stringify(changed.fields)).toBe(true)
    expect((changed.fields.swapped as readonly string[]).join(" ")).toMatch(/"Mai" is redrawn in 1 more panel/u)
    const [one, two, three] = looks(by.saved())
    expect(one!.look).toEqual({ name: "Mai", hair: "long" })
    expect(two!.look).toEqual({ name: "Mai", hair: "long" })
    expect(three!.look).toEqual({ name: "Ken", hair: "short" })
    const after = drawingOf(by.saved())
    expect(after[2]).toBe(before[2])
    expect(after[1]).not.toBe(before[1])
    expect((await by.undo(changed.fields.runId)).fields).toMatchObject({ ok: true })
    expect(drawingOf(by.saved())).toEqual(before)
  })

  it("says when two cast members would draw alike", async () => {
    const by = await agent()
    const answer = await by.execute(
      `${person(60, 'look: { name: "Hero", hair: "short", outfit: "school" }')}\n${person(400, 'look: { name: "Rival", hair: "short", eyes: "sharp" }')}`,
    )
    expect(answer.fields.ok, JSON.stringify(answer.fields)).toBe(true)
    expect((answer.fields.swapped as readonly string[]).join(" ")).toMatch(
      /"Rival" and "Hero" draw alike: the same build, hair, outfit, hairInk and face/u,
    )
  })

  it("says when unnamed people on one slide share a face, and names the fix", async () => {
    const by = await agent()
    const answer = await by.execute(
      `${person(60, 'look: { hair: "long", outfit: "dress" }')}\n${person(400, 'look: { hair: "short", outfit: "gakuran" }')}`,
    )
    expect(answer.fields.ok, JSON.stringify(answer.fields)).toBe(true)
    const swapped = answer.fields.swapped as readonly string[]
    expect(swapped.filter((note) => note.includes("no cast name"))).toEqual([
      'People on this slide have no cast name and share the "plain" face. Give each a name and a face once, look: { name: "Mai", face: "soft", ... }, then look: "Mai" in later panels.',
    ])
  })

  it("says nothing when unnamed people have their own faces or are one person", async () => {
    const by = await agent()
    const apart = await by.execute(
      `${person(60, 'look: { hair: "long", face: "soft" }')}\n${person(400, 'look: { hair: "short", face: "sharp" }')}\n${person(740, 'look: { hair: "long", face: "soft" }')}`,
    )
    expect(apart.fields.swapped).toBeUndefined()
  })

  it("keeps an unnamed look as it is", async () => {
    const by = await agent()
    const answer = await by.execute(`${person(60, 'look: { hair: "long" }')}\n${person(400, 'look: { hair: "long" }')}`)
    expect(answer.fields.swapped).toBeUndefined()
    expect(looks(by.saved()).map(({ look }) => look)).toEqual([{ hair: "long" }, { hair: "long" }])
  })
})
