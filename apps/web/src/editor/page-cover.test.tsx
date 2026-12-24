import * as doom from "@airdesign/doom"
import { createDoomDeck, memoryDoomRemote, memoryStorage } from "@airdesign/live"
import { productFormats, style } from "@airdesign/taste"
import { act, type ComponentProps, type ReactNode } from "react"
import { beforeAll, expect, it, vi } from "vitest"
import { editorCopy } from "@/copy/editor-copy"
import { openedAs } from "@/lib/testing/opened-as"
import type { EditorClient } from "./deck-session/index"
import { DoomCanvas, GridLiveCanvas } from "./shell/index"
import { inJsdom } from "./testing/pointer-harness"

inJsdom()
beforeAll(() => void vi.stubGlobal("cancelAnimationFrame", () => undefined))

const { theme } = style("neutral")!
const story = productFormats.page.find(({ safe }) => safe !== undefined)!

async function opened() {
  const layer = {
    type: "shape" as const,
    props: {
      box: { x: 80, y: 40, w: 400, h: 100, rotation: 0, flipH: false, flipV: false },
      geometry: { kind: "preset" as const, name: "rect" as const },
    },
  }
  const { edit } = doom.doomFromTree({ theme, size: story.size, slides: [{ children: [layer] }] })
  const answer = await createDoomDeck(memoryDoomRemote(edit), "cover", { client: "a", storage: memoryStorage() })
  if (!answer.ok) throw new Error(JSON.stringify(answer))
  const client = answer.deck as unknown as EditorClient
  const slide = doom.slidesOf(client.view())[0]!.id
  const nothing = () => undefined
  const none: ReadonlySet<string> = new Set()
  return {
    deck: "cover",
    assets: { assetUrl: nothing, keepAsset: nothing } as unknown as ComponentProps<typeof DoomCanvas>["assets"],
    client,
    measure: doom.measureWith({}),
    slide,
    editingRuns: { subscribe: () => nothing, runs: () => none },
    selection: { ids: [doom.childrenOf(client.view(), slide)[0]!.id], inside: null },
    onSelection: nothing,
    tool: "move" as const,
    onTool: nothing,
    panel: "design" as const,
    onPanel: nothing,
    scale: 0.4,
    onCommands: nothing,
    actionsOpen: false,
    onActionsOpen: nothing,
    onExport: nothing,
    cropping: null,
    onCropping: nothing,
  }
}

async function shown(canvas: ReactNode) {
  const { createRoot } = await import("react-dom/client")
  const host = document.createElement("div")
  const root = createRoot(host)
  await act(async () => root.render(openedAs("page", canvas)))
  const html = host.innerHTML
  await act(async () => root.unmount())
  return html
}

it("says what the phone app covers on the editor canvas, and never on a Grid view card", async () => {
  const shared = await opened()
  const canvas = await shown(
    <DoomCanvas
      {...shared}
      zoom="fit"
      room={{ w: 500, h: 800 }}
      viewport={null}
      edges={{ head: 0, overlay: 0 }}
      slideNumber={1}
      toolbarHost={null}
      notice={null}
      onZoom={() => undefined}
      onTryAgain={() => undefined}
    />,
  )
  const card = { onBlank: () => undefined, onMode: () => undefined, handoff: { current: null } }
  const grid = await shown(
    <GridLiveCanvas
      {...shared}
      onTryAgain={() => undefined}
      card={card as unknown as ComponentProps<typeof GridLiveCanvas>["card"]}
    />,
  )
  expect(canvas).toContain(editorCopy.coveredByApp)
  expect(grid).toContain("data-selection-outline")
  expect(grid).not.toContain(editorCopy.coveredByApp)
})
