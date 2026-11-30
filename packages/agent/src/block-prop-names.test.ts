import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { blocks } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { verbFields } from "./execute-ops.js"
import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const insertOwns = verbFields.insert.filter((field) => !(doom.lookNames as readonly string[]).includes(field))

function agent() {
  const decks = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] }).doom)
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `m${String((calls += 1))}` }
  const execute = async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const { ok, fields } = await callTool(
      "airdesign_execute",
      { script, ...(deck === undefined ? {} : { deck }) },
      session,
      decks,
    )
    return { ok, fields: fields as Record<string, any> }
  }
  return { execute, decks }
}

describe("a block's props never share a name with insert's own fields", () => {
  it("reads insert's own fields from the insert schema", () => {
    expect(insertOwns).toEqual(expect.arrayContaining(["parent", "kind", "block", "after"]))
  })

  it("leaves every block prop to the block, since insert spreads them beside its own fields", () => {
    expect(
      blocks().flatMap(({ name, props }) =>
        Object.keys(props)
          .filter((prop) => insertOwns.includes(prop))
          .map((prop) => `${name}.${prop}`),
      ),
    ).toEqual([])
  })

  it("places an organisation profile and a before and after with named states through insert", async () => {
    const placedProps = async (block: string, props: object) => {
      const by = agent()
      const { deck, slides } = (await by.execute("createDeck()")).fields as { deck: string; slides: string[] }
      const placed = await by.execute(
        `insert({ kind: "block", block: "${block}", parent: "${slides[0]}", ...${JSON.stringify(props)} })`,
        deck,
      )
      expect(placed.ok, JSON.stringify(placed.fields)).toBe(true)
      const fold = by.decks.decks.get(deck as never)!
      return doom.propOf(fold.nodes.get(placed.fields.result as doom.NodeId), "origin")?.props
    }
    expect(await placedProps("profile", { subject: "Northwind", subjectKind: "organisation" })).toMatchObject({
      subjectKind: "organisation",
    })
    expect(await placedProps("before-and-after", { earlier: "Today", later: "Target 2028" })).toMatchObject({
      earlier: "Today",
      later: "Target 2028",
    })
  })
})
