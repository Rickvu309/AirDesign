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
  return {
    execute: (script: string) => call("airdesign_execute", { script, deck: made.fields.deck }),
    saved: () => [...host.decks.values()][0]!,
  }
}

const peep = (x: number, extra = "") =>
  `insert({ kind: "block", block: "peep", parent: get().slides[0], box: { x: ${String(x)}, y: 80, w: 220, h: 700 }${extra} })`

const five = [40, 300, 560, 820, 1080].map((x) => peep(x)).join("\n")

const onSlide = (fold: doom.Doom, index: number) => {
  const slide = doom.slidesOf(fold)[index]!.id
  return [...fold.nodes.values()]
    .flatMap((node) => {
      const origin = doom.propOf(node, "origin")
      if (origin?.block !== "peep" || doom.slideOf(fold, node.id) !== slide) return []
      return [{ props: origin.props as Record<string, string>, x: doom.propOf(node, "box")?.x ?? 0 }]
    })
    .sort((a, b) => a.x - b.x)
    .map((each) => each.props)
}

const placed = (fold: doom.Doom) => onSlide(fold, 0)

describe("peeps on one slide", { timeout: 60_000 }, () => {
  it("gives omitted peeps different poses, hair, faces and clothes, and names each one", async () => {
    const by = await agent()
    const answer = await by.execute(five)
    expect(answer.fields.ok, JSON.stringify(answer.fields)).toBe(true)
    const people = placed(by.saved())
    expect(people).toHaveLength(5)
    expect(people[0]).toMatchObject({ pose: "stand-easing", hair: "short", face: "smile", clothes: "coral" })
    expect(new Set(people.map((each) => each.pose)).size).toBe(5)
    expect(new Set(people.map((each) => each.hair)).size).toBe(5)
    expect(new Set(people.map((each) => each.face)).size).toBe(5)
    expect(new Set(people.map((each) => each.clothes)).size).toBe(4)
    const said = (answer.fields.swapped as readonly string[]).join(" ")
    for (const person of people) {
      expect(said).toContain(`pose ${person.pose!}`)
      expect(said).toContain(`hair ${person.hair!}`)
      expect(said).toContain(`face ${person.face!}`)
      expect(said).toContain(`clothes ${person.clothes!}`)
    }
    const again = await agent()
    await again.execute(five)
    expect(placed(again.saved())).toEqual(people)
  })

  it("keeps an explicit pose and hair, and starts again on the next slide", async () => {
    const by = await agent()
    const answer = await by.execute(
      `${peep(40)}\n${peep(300, ', pose: "stand-shirt", hair: "bun"')}\ninsert({ kind: "slide" })\ninsert({ kind: "block", block: "peep", parent: get().slides[1], box: { x: 40, y: 80, w: 220, h: 700 } })`,
    )
    expect(answer.fields.ok, JSON.stringify(answer.fields)).toBe(true)
    const fold = by.saved()
    const [one, two] = onSlide(fold, 0)
    expect(one).toMatchObject({ pose: "stand-easing", hair: "short" })
    expect(two).toMatchObject({ pose: "stand-shirt", hair: "bun" })
    expect(two!.face).not.toBe(one!.face)
    expect(two!.clothes).not.toBe(one!.clothes)
    const said = (answer.fields.swapped as readonly string[]).join(" ")
    expect(said).not.toContain("pose stand-shirt")
    expect(said).not.toContain("hair bun")
    expect(said).toContain("pose stand-easing")
    expect(onSlide(fold, 1)[0]).toMatchObject({
      pose: "stand-easing",
      hair: "short",
      face: "smile",
      clothes: "coral",
    })
  })
})
