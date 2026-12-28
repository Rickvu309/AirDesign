import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { createDoomDeck, memoryDoomRemote, memoryStorage } from "@airdesign/live"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { colorCopy } from "@/copy/color-copy"
import { PickerBody } from "@/design/color-picker"
import { openedAs } from "@/lib/testing/opened-as"
import { toldDeck, type EditorClient } from "../deck-session/index"
import { DesignPanel } from "./design-panel"
import { designShown } from "./design-shown"

let host: HTMLDivElement
let root: Root
let browser: Window & typeof globalThis

beforeEach(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  browser = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" }).window
  Object.defineProperties(browser.HTMLElement.prototype, {
    setPointerCapture: { value: () => undefined },
    releasePointerCapture: { value: () => undefined },
    hasPointerCapture: { value: () => false },
    getBoundingClientRect: {
      value: () => ({ left: 0, top: 0, right: 200, bottom: 200, width: 200, height: 200, x: 0, y: 0 }),
    },
  })
  Object.defineProperty(browser, "matchMedia", {
    value: (query: string) => ({
      matches: query.includes("reduced-motion"),
      addEventListener() {},
      removeEventListener() {},
    }),
  })
  const observer = class {
    observe() {}
    disconnect() {}
  }
  for (const [key, value] of Object.entries({
    window: browser,
    document: browser.document,
    HTMLElement: browser.HTMLElement,
    HTMLInputElement: browser.HTMLInputElement,
    Element: browser.Element,
    Node: browser.Node,
    MutationObserver: browser.MutationObserver,
    ResizeObserver: observer,
    PointerEvent: browser.MouseEvent,
    MouseEvent: browser.MouseEvent,
    KeyboardEvent: browser.KeyboardEvent,
    IS_REACT_ACT_ENVIRONMENT: true,
    requestAnimationFrame: (): number => 0,
    cancelAnimationFrame: (): void => undefined,
  }))
    vi.stubGlobal(key, value)
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  browser.close()
  vi.unstubAllGlobals()
})

const hash = "#"
const sampleHex = `${hash}4472c4` as doom.Hex

async function openDeck(shapeCount = 1) {
  const grown = doom.doomFromTree({
    theme: testTheme,
    slides: [
      {
        children: Array.from({ length: shapeCount }, (_, index) => ({
          type: "shape" as const,
          name: `Box ${String(index)}`,
          props: {
            box: { x: 40 + index * 20, y: 40, w: 120, h: 80, rotation: 0, flipH: false, flipV: false },
            fills: [{ kind: "solid" as const, color: sampleHex }],
            opacity: 1,
          },
        })),
      },
    ],
  })
  const made = await createDoomDeck(memoryDoomRemote(grown.edit), "deck", { storage: memoryStorage() })
  if (!made.ok) throw new Error("failed to open deck")
  const base = toldDeck({ ...made.deck, role: () => "owner" })
  let pushes = 0
  const client: EditorClient = {
    ...base,
    push: (writes, options) => {
      pushes += 1
      return base.push(writes, options)
    },
  }
  const slide = doom.slidesOf(client.view())[0]!.id
  const shapeIds = doom.childrenOf(client.view(), slide).map((node) => node.id)
  return { client, slide, shapeIds, pushes: () => pushes, resetPushes: () => (pushes = 0) }
}

function firePointer(el: Element, type: string, clientX: number, clientY = 100) {
  el.dispatchEvent(new browser.MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX, clientY }))
}

function openOpacityControls(container: HTMLElement): { input: HTMLInputElement; scrub: HTMLElement } {
  let input = container.querySelector('input[aria-label="Opacity"]') as HTMLInputElement | null
  if (input === null) {
    const trigger = container.querySelector('[data-design-section="Appearance"] button') as HTMLButtonElement | null
    trigger?.click()
    input = container.querySelector('input[aria-label="Opacity"]') as HTMLInputElement | null
  }
  if (input === null) throw new Error("Opacity input not found")
  const scrub = input.closest("label")?.querySelector("span") as HTMLElement
  return { input, scrub }
}

describe("design panel live-draft scrubbing", () => {
  it("previews opacity live via designShown and commits one edit and one undo step on release", async () => {
    const deck = await openDeck(1)
    const id = deck.shapeIds[0]!
    const drafts: number[] = []
    const unsub = designShown(deck.client).subscribe(() => {
      const writes = designShown(deck.client).get()
      const op = writes.find((w) => w.prop === "opacity")?.value
      if (typeof op === "number") drafts.push(op)
    })
    await act(async () => {
      root.render(
        openedAs(
          "deck",
          <DesignPanel
            deck="deck"
            client={deck.client}
            slide={deck.slide}
            slideNumber={1}
            selection={{ ids: [id], inside: null }}
            onSelection={() => undefined}
            words={null}
            onCrop={() => undefined}
            onLinkWords={() => undefined}
          />,
        ),
      )
    })
    let input!: HTMLInputElement
    let scrub!: HTMLElement
    await act(async () => {
      const found = openOpacityControls(host)
      input = found.input
      scrub = found.scrub
    })
    deck.resetPushes()
    await act(async () => {
      firePointer(scrub, "pointerdown", 200)
      for (let i = 1; i <= 50; i++) firePointer(scrub, "pointermove", 200 - i * 2)
    })
    expect(deck.pushes()).toBe(0)
    expect(drafts.length).toBe(50)
    expect(drafts.at(-1)).toBe(0.5)
    expect(input.value).toBe("50")
    expect(doom.propOf(deck.client.view().nodes.get(id), "opacity")).toBe(1)

    await act(async () => {
      firePointer(scrub, "pointerup", 100)
    })
    unsub()
    expect(deck.pushes()).toBe(1)
    expect(designShown(deck.client).get()).toEqual([])
    expect(doom.propOf(deck.client.view().nodes.get(id), "opacity")).toBe(0.5)

    await act(async () => {
      deck.client.undo()
    })
    expect(doom.propOf(deck.client.view().nodes.get(id), "opacity")).toBe(1)

    await act(async () => {
      deck.client.redo()
    })
    expect(doom.propOf(deck.client.view().nodes.get(id), "opacity")).toBe(0.5)
  })

  it("cancels an active scrub cleanly on Escape without committing", async () => {
    const deck = await openDeck(1)
    const id = deck.shapeIds[0]!
    await act(async () => {
      root.render(
        openedAs(
          "deck",
          <DesignPanel
            deck="deck"
            client={deck.client}
            slide={deck.slide}
            slideNumber={1}
            selection={{ ids: [id], inside: null }}
            onSelection={() => undefined}
            words={null}
            onCrop={() => undefined}
            onLinkWords={() => undefined}
          />,
        ),
      )
    })
    let input!: HTMLInputElement
    let scrub!: HTMLElement
    await act(async () => {
      const found = openOpacityControls(host)
      input = found.input
      scrub = found.scrub
    })
    deck.resetPushes()
    await act(async () => {
      firePointer(scrub, "pointerdown", 200)
      firePointer(scrub, "pointermove", 160)
    })
    expect(input.value).toBe("80")
    expect(designShown(deck.client).get().length).toBe(1)

    await act(async () => {
      window.dispatchEvent(new browser.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }))
    })
    expect(designShown(deck.client).get()).toEqual([])
    expect(input.value).toBe("100")

    await act(async () => {
      firePointer(scrub, "pointerup", 160)
    })
    expect(deck.pushes()).toBe(0)
    expect(doom.propOf(deck.client.view().nodes.get(id), "opacity")).toBe(1)
  })

  it("coalesces held NumberField arrow repeats into one undo step while keeping discrete taps separate", async () => {
    const deck = await openDeck(1)
    const id = deck.shapeIds[0]!
    await act(async () => {
      root.render(
        openedAs(
          "deck",
          <DesignPanel
            deck="deck"
            client={deck.client}
            slide={deck.slide}
            slideNumber={1}
            selection={{ ids: [id], inside: null }}
            onSelection={() => undefined}
            words={null}
            onCrop={() => undefined}
            onLinkWords={() => undefined}
          />,
        ),
      )
    })
    let input!: HTMLInputElement
    await act(async () => {
      input = openOpacityControls(host).input
    })
    for (let i = 0; i < 10; i++) {
      await act(async () => {
        input.dispatchEvent(
          new browser.KeyboardEvent("keydown", { key: "ArrowDown", repeat: i > 0, bubbles: true, cancelable: true }),
        )
      })
    }
    await act(async () => {
      input.dispatchEvent(new browser.KeyboardEvent("keyup", { key: "ArrowDown", bubbles: true, cancelable: true }))
    })
    expect(doom.propOf(deck.client.view().nodes.get(id), "opacity")).toBe(0.9)
    await act(async () => {
      deck.client.undo()
    })
    expect(doom.propOf(deck.client.view().nodes.get(id), "opacity")).toBe(1)

    await act(async () => {
      input.dispatchEvent(
        new browser.KeyboardEvent("keydown", { key: "ArrowDown", repeat: false, bubbles: true, cancelable: true }),
      )
      input.dispatchEvent(new browser.KeyboardEvent("keyup", { key: "ArrowDown", bubbles: true, cancelable: true }))
    })
    await act(async () => {
      input.dispatchEvent(
        new browser.KeyboardEvent("keydown", { key: "ArrowDown", repeat: false, bubbles: true, cancelable: true }),
      )
      input.dispatchEvent(new browser.KeyboardEvent("keyup", { key: "ArrowDown", bubbles: true, cancelable: true }))
    })
    expect(doom.propOf(deck.client.view().nodes.get(id), "opacity")).toBe(0.98)
    await act(async () => {
      deck.client.undo()
    })
    expect(doom.propOf(deck.client.view().nodes.get(id), "opacity")).toBe(0.99)
  })

  it("commits on pointerup when the host mirrors onDraft back into control.value", async () => {
    const { useState } = await import("react")
    const { NumberField } = await import("@/design/controls/number")
    const committed: number[] = []
    let cancels = 0
    function ControlledField() {
      const [shown, setShown] = useState(10)
      return (
        <NumberField
          control={{
            trait: "box",
            field: "azimuth",
            label: "Angle",
            kind: "angle",
            look: { name: { show: "inside" }, options: {}, form: "list" },
            desc: { kind: "number", unit: "count", min: -1000, max: 1000 },
            value: shown,
            mixed: false,
            inherited: false,
            reset: null,
          }}
          palette={{ templateColors: [], deck: [] }}
          unit="°"
          kind="angle"
          onDraft={(next) => setShown(next)}
          onChange={(next) => {
            committed.push(next as number)
            setShown(next as number)
          }}
          onCancelDraft={() => {
            cancels += 1
          }}
        />
      )
    }
    await act(async () => {
      root.render(<ControlledField />)
    })
    const scrub = host.querySelector('[data-control="angle"] span') as HTMLElement
    await act(async () => {
      firePointer(scrub, "pointerdown", 100)
      firePointer(scrub, "pointermove", 120)
    })
    expect(committed).toEqual([])
    await act(async () => {
      firePointer(scrub, "pointerup", 120)
    })
    expect(committed).toEqual([20])
    expect(cancels).toBe(0)
  })
})

describe("CustomColor live-draft preview, cancel, and arrow coalescing", () => {
  const palette = { templateColors: [], deck: [] }

  it("streams live draft colors while dragging SV area, commits once on release, and cancels on Escape", async () => {
    const drafts: doom.Color[] = []
    const picks: { readonly color: doom.Color; readonly step?: string }[] = []
    let cancels = 0
    await act(async () => {
      root.render(
        openedAs(
          "deck",
          <PickerBody
            title="Fill"
            picking
            value={sampleHex}
            palette={palette}
            onDraft={(color) => drafts.push(color)}
            onCancelDraft={() => {
              cancels += 1
            }}
            onPick={(color, options) =>
              picks.push({ color, ...(options?.step === undefined ? {} : { step: options.step }) })
            }
          />,
        ),
      )
    })
    const sv = host.querySelector(`[aria-label="${colorCopy.area}"]`) as HTMLElement
    await act(async () => {
      firePointer(sv, "pointerdown", 20, 20)
      firePointer(sv, "pointermove", 80, 60)
      firePointer(sv, "pointermove", 140, 120)
    })
    expect(drafts.length).toBe(3)
    expect(picks.length).toBe(0)

    await act(async () => {
      firePointer(sv, "pointerup", 140, 120)
    })
    expect(picks.length).toBe(1)

    drafts.length = 0
    picks.length = 0
    await act(async () => {
      firePointer(sv, "pointerdown", 10, 10)
      firePointer(sv, "pointermove", 180, 180)
      window.dispatchEvent(new browser.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }))
      firePointer(sv, "pointerup", 180, 180)
    })
    expect(drafts.length).toBe(2)
    expect(cancels).toBeGreaterThanOrEqual(1)
    expect(picks.length).toBe(0)
  })

  it("coalesces held SV area arrow repeats with one step key while keeping discrete taps distinct", async () => {
    const steps: (string | undefined)[] = []
    await act(async () => {
      root.render(
        openedAs(
          "deck",
          <PickerBody
            title="Fill"
            picking
            value={sampleHex}
            palette={palette}
            onPick={(_color, options) => steps.push(options?.step)}
          />,
        ),
      )
    })
    const sv = host.querySelector(`[aria-label="${colorCopy.area}"]`) as HTMLElement
    for (let i = 0; i < 5; i++) {
      await act(async () => {
        sv.dispatchEvent(
          new browser.KeyboardEvent("keydown", { key: "ArrowRight", repeat: i > 0, bubbles: true, cancelable: true }),
        )
      })
    }
    await act(async () => {
      sv.dispatchEvent(new browser.KeyboardEvent("keyup", { key: "ArrowRight", bubbles: true, cancelable: true }))
    })
    expect(steps).toHaveLength(5)
    expect(steps[0]).toBeDefined()
    expect(new Set(steps).size).toBe(1)

    await act(async () => {
      sv.dispatchEvent(
        new browser.KeyboardEvent("keydown", { key: "ArrowRight", repeat: false, bubbles: true, cancelable: true }),
      )
    })
    expect(steps).toHaveLength(6)
    expect(steps[5]).not.toBe(steps[0])
  })
})
