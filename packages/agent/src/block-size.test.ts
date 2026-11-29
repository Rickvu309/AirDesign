import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { blocks, formats, styles } from "@airdesign/taste"
import { beforeAll, describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const estimate = doom.measureWith({})

function agent(size: doom.Props["size"]) {
  const decks = memoryDecks(
    () => doom.doomFromTree({ theme: testTheme, size, slides: [{ name: "Title", children: [] }] }).doom,
  )
  const host: DeckHost = { ...decks, measure: async () => ({ measure: estimate, missing: new Map() }) }
  let minted = 0
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((minted += 1))}` }
  const execute = async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const { ok, fields } = await callTool(
      "airdesign_execute",
      { script, ...(deck === undefined ? {} : { deck }) },
      session,
      host,
    )
    return { ok, fields: fields as Record<string, any> }
  }
  return {
    execute,
    made: async () => {
      const { ok, fields } = await execute("createDeck()")
      expect(ok, JSON.stringify(fields)).toBe(true)
      return fields as { deck: string; slides: string[] }
    },
  }
}

describe("a block's size", () => {
  for (const { name: format, size } of formats)
    for (const { id: style } of styles)
      describe(`${style} / ${format}`, () => {
        const by = agent(size)
        let created: Awaited<ReturnType<typeof by.execute>>
        beforeAll(async () => {
          created = await by.execute(`createDeck(${JSON.stringify({ format, style })})`)
        })
        it("creates a deck for the block fixtures", () => {
          expect(created.ok, JSON.stringify(created.fields)).toBe(true)
        })
        it.each([...blocks()])(
          "draws $name without problems at its minimum, default and one-and-a-half size",
          async ({ name: block, minimum }) => {
            const { deck, slides } = created.fields as { deck: string; slides: string[] }
            const answer = await by.execute(
              `
              const v = variables({})
              const at = { x: v["layout.margin.side"], y: 0 }
              const own = insert({ kind: "block", block: "${block}", parent: "${slides[0]}", box: at })
              const { w, h } = get({ target: own }).box
              const large = { ...at, w: Math.min(w * 1.5, v["layout.region.body.w"]), h: h * 1.5 }
              remove({ target: own })
              ;[{ ...at, ...${JSON.stringify(minimum)} }, { ...at, w, h }, large].map((box) => {
                const placed = insert({ kind: "block", block: "${block}", parent: "${slides[0]}", box })
                const { problems } = get({ target: placed })
                remove({ target: placed })
                return problems
              })
            `,
              deck,
            )
            expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
            expect(answer.fields.result, `${block} in ${style}`).toEqual([[], [], []])
          },
        )
      })

  it("refuses to place or resize a block below the minimum of its layout, naming it and the narrower layout", async () => {
    const by = agent(formats[0]!.size)
    const { deck, slides } = await by.made()
    const { minimum, forms } = blocks().find(({ name }) => name === "driver-equation")!
    const regular = forms[0]!.minimum.w
    const place = (box: object) =>
      by.execute(
        `insert({ kind: "block", block: "driver-equation", parent: "${slides[0]}", box: ${JSON.stringify(box)} })`,
        deck,
      )
    const refusal = (least: number) => ({
      field: "box.w",
      note: expect.stringContaining(`at least ${String(least)} px wide`),
    })
    expect((await place({ x: 120, y: 120, w: minimum.w - 1 })).fields).toMatchObject(refusal(minimum.w))
    const placed = await place({ x: 120, y: 120 })
    const resize = (w: number) =>
      by.execute(`update({ target: "${placed.fields.result}", box: { w: ${String(w)} } })`, deck)
    const shrunk = await resize(regular - 1)
    expect(shrunk.fields).toMatchObject(refusal(regular))
    expect(shrunk.fields.note).toContain(`down to ${String(minimum.w)} px wide`)
    expect((await resize(regular)).ok).toBe(true)
    expect((await place({ x: 120, y: 600, w: minimum.w })).ok).toBe(true)
  })
})
