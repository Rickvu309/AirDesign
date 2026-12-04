import * as doom from "@airdesign/doom"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import type { SlideStrip } from "@/editor/slide-sidebar"
import { minter } from "./testing/grouped-deck"
import { typingPreview } from "./typing-preview"
import { grow, landed, paint, spot } from "./testing/doom-fixtures"
import type { EditorClient } from "./use-deck"
import { useSlideStrip } from "./use-slide-strip"

const agentPaint = [{ kind: "solid", color: { var: "accent2" } }] as const

function stripOn(rendered: doom.Doom, now: doom.Doom, slides: readonly doom.NodeId[]) {
  const pushed: (readonly doom.Write[])[] = []
  const client = {
    view: () => now,
    mint: minter("copy"),
    push: (writes: readonly doom.Write[]) => {
      pushed.push(writes)
      return { ok: true }
    },
  } as unknown as EditorClient
  let strip: SlideStrip | undefined
  function Probe() {
    strip = useSlideStrip({
      view: rendered,
      typing: typingPreview(),
      client,
      slides,
      current: slides[0],
      onCurrent: () => undefined,
      measure: null,
      assetUrl: () => undefined,
    })
    return null
  }
  renderToStaticMarkup(<Probe />)
  return { strip: strip!, pushed }
}

describe("filmstrip actions after an agent edit the render has not shown yet", () => {
  it("duplicates the slide as it is now, with the agent's edit", () => {
    const { view, ids, slides } = grow([{ type: "shape", name: "a", props: { box: spot(0, 0, 10, 10), fills: paint } }])
    const now = landed(view, [{ node: ids.a!, prop: "fills", value: agentPaint }])
    const { strip, pushed } = stripOn(view, now, slides)
    strip.onClone?.(0)
    const copied = pushed.flat().filter((write) => write.prop === "fills" && write.node !== ids.a)
    expect(copied.map((write) => write.value)).toEqual([agentPaint])
  })
})
