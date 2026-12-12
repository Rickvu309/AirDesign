import { catalog, projectTools } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import { callTool, type Answer, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const names = Object.fromEntries(projectTools(catalog).map((tool) => [tool.op, tool.name])) as Record<string, string>
const chars = "revenue grew in every region ".repeat(276).slice(0, 7_990)
const texts = Math.ceil(doom.limits.deckBytes / 2 / chars.length) + 1

it("refuses before any work a copy that its texts alone would take past the deck's layer limit, and copies a text", async () => {
  const grown = doom.doomFromTree({
    theme: testTheme,
    slides: [
      {
        children: Array.from({ length: texts }, (_, at): doom.TreeNode => ({
          type: "shape",
          name: `t${String(at)}`,
          props: {
            box: { x: at, y: 10, w: 400, h: 60, rotation: 0, flipH: false, flipV: false },
            sizing: { w: "fixed", h: "hug" },
            text: { chars, spans: [], paras: [{}], style: "body", resize: "height", alignV: "top" },
          },
        })),
      },
    ],
  })
  const decks = memoryDecks(() => grown.doom, new Map([["full", grown.doom]]))
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((calls += 1))}` }
  const call = async (script: string) => {
    session.once = `call${String((calls += 1))}`
    return (await callTool(names.execute!, { deck: "full", script }, session, decks)) as Answer
  }
  const slide = await call(`copy({ targets: ["${grown.slides[0]!}"] })`)
  expect(slide.ok).toBe(false)
  expect(JSON.stringify(slide.fields)).toContain("This deck is full, so nothing landed. Continue in a new deck")
  expect((await call(`copy({ targets: ["${grown.ids.t0!}"] })`)).ok).toBe(true)
}, 120_000)
