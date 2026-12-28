import * as doom from "@airdesign/doom"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import type { SlideStrip } from "./slide-list/index"
import { minter } from "./testing/grouped-deck"
import { typingPreview } from "./deck-session/index"
import { grow, landed, paint, spot } from "./testing/doom-fixtures"
import type { EditorClient } from "./deck-session/index"
import { useSlideStrip } from "./slide-list/index"
import { openedAs } from "@/lib/testing/opened-as"

const agentPaint = [{ kind: "solid", color: { var: "accent2" } }] as const

function stripOn(now: doom.Doom, slides: readonly doom.NodeId[]) {
  const pushed: (readonly doom.Write[])[] = []
  const client = {
    view: () => now,
    subscribe: () => () => undefined,
    mint: minter("copy"),
    push: (writes: readonly doom.Write[]) => {
      pushed.push(writes)
      return { ok: true }
    },
  } as unknown as EditorClient
  let strip: SlideStrip | undefined
  function Probe() {
    strip = useSlideStrip({
      typing: typingPreview(),
      client,
      slides,
      current: slides[0],
      onCurrent: () => undefined,
      measure: null,
      thumbAt: () => () => undefined,
    })
    return null
  }
  renderToStaticMarkup(openedAs("deck", <Probe />))
  return { strip: strip!, pushed }
}

describe("filmstrip actions after an agent edit", () => {
  it("duplicates the slide as it is now, with the agent's edit", () => {
    const { view, ids, slides } = grow([{ type: "shape", name: "a", props: { box: spot(0, 0, 10, 10), fills: paint } }])
    const now = landed(view, [{ node: ids.a!, prop: "fills", value: agentPaint }])
    const { strip, pushed } = stripOn(now, slides)
    strip.onClone?.(0)
    const copied = pushed.flat().filter((write) => write.prop === "fills" && write.node !== ids.a)
    expect(copied.map((write) => write.value)).toEqual([agentPaint])
  })
})
