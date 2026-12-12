import { catalog, projectTools } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import { laidAheadChars } from "./budget.js"
import { callTool, type Answer, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const names = Object.fromEntries(projectTools(catalog).map((tool) => [tool.op, tool.name])) as Record<string, string>
const box = (at: number) => ({ x: at, y: 10, w: 400, h: 60, rotation: 0, flipH: false, flipV: false })
const chars = "revenue grew in every region ".repeat(276).slice(0, 7_990)
const texts = Math.ceil(laidAheadChars / chars.length) + 1

it("refuses before laying out a move that would lay out more characters than one call lays out, and moves a joined text", async () => {
  const grown = doom.doomFromTree({
    theme: testTheme,
    slides: [
      {
        children: [
          ...Array.from({ length: texts }, (_, at): doom.TreeNode => ({
            type: "shape",
            name: `t${String(at)}`,
            props: {
              box: box(at),
              sizing: { w: "fixed", h: "hug" },
              text: { chars, spans: [], paras: [{}], style: "body", resize: "height", alignV: "top" },
            },
          })),
          { type: "shape", name: "hub", props: { box: box(900) } },
          ...Array.from({ length: texts }, (_, at): doom.TreeNode => ({
            type: "shape",
            props: (ids: Readonly<Record<string, doom.NodeId>>) => ({
              geometry: {
                kind: "line" as const,
                start: { node: ids.hub!, site: "c" as const },
                end: { node: ids[`t${String(at)}`]!, site: "t" as const },
                route: "elbow" as const,
                arrows: ["none", "arrow"] as const,
              },
            }),
          })),
        ],
      },
    ],
  })
  const decks = memoryDecks(() => grown.doom, new Map([["joined", grown.doom]]))
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((calls += 1))}` }
  const call = async (script: string) => {
    session.once = `call${String((calls += 1))}`
    return (await callTool(names.execute!, { deck: "joined", script }, session, decks)) as Answer
  }
  const hub = await call(`move({ target: "${grown.ids.hub!}", box: { x: 600, y: 300 } })`)
  expect(hub.ok).toBe(false)
  expect(JSON.stringify(hub.fields)).toContain(
    `more than the ${laidAheadChars.toLocaleString("en-US")} one call lays out, so nothing landed`,
  )
  expect((await call(`move({ target: "${grown.ids.t0!}", box: { x: 40, y: 40 } })`)).ok).toBe(true)
}, 120_000)
