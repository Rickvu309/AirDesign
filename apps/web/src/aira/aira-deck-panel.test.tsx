import { readDeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { airaCopy } from "@/copy/aira-copy"
import { AiraDeckPanel } from "./aira-deck-panel"
import { testTheme } from "@airdesign/doom/testing"
import { openedAs } from "@/lib/testing/opened-as"

const named = readDeckId("deck-1")
if (!named.ok) throw new Error("deck id")
const deck = {
  deck: named.deck,
  view: () => doom.emptyDoom,
  server: () => doom.emptyDoom,
  subscribe: () => () => undefined,
  undoRun: async () => ({ ok: false, reason: "nothing" }) as const,
  redoRun: async () => ({ ok: false, reason: "nothing" }) as const,
  redoable: async () => ({ ok: false, reason: "nothing" }) as const,
  runTimes: async () => ({ times: new Map(), reads: new Map() }),
}
const editingRuns = { subscribe: () => () => undefined, runs: () => new Set<string>() }
const assetUrl = () => undefined
const NoSlide = () => null

describe("the Agent side of the Doom editor", () => {
  it("is today's Aira panel: the empty state and the Ask Aira composer, with no column of its own", () => {
    const markup = renderToStaticMarkup(
      openedAs("deck", <AiraDeckPanel deck={deck} editingRuns={editingRuns} assetUrl={assetUrl} Slide={NoSlide} />),
    )
    expect(markup).toContain("data-aira-panel")
    expect(markup).toContain("data-aira-welcome")
    expect(markup).toContain(airaCopy.askAira)
    expect(markup).not.toContain("<aside")
  })

  it("shows no list of the agents that edited the deck, only Aira's chat", () => {
    const grown = doom.doomFromTree({ theme: testTheme, slides: [{ children: [{ type: "shape" }] }] })
    const [slide] = grown.slides as [doom.NodeId]
    const edited = doom.applyEdit(grown.doom, {
      once: "c1",
      rev: doom.rev(grown.doom.rev + 1),
      author: { kind: "agent", id: "claude", run: "c1", name: "Claude Code" },
      writes: [{ node: grown.doom.children.get(slide)![0]!, prop: "name", value: "C" }],
      phase: "start",
    })
    if (doom.isRefusal(edited)) throw new Error(edited.refused)
    const markup = renderToStaticMarkup(
      openedAs(
        "deck",
        <AiraDeckPanel
          deck={{ ...deck, view: () => edited }}
          editingRuns={editingRuns}
          assetUrl={assetUrl}
          Slide={NoSlide}
        />,
      ),
    )
    expect(markup).not.toContain("Claude Code")
    expect(markup).toContain("data-aira-welcome")
  })
})
