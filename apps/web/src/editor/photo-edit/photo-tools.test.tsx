import { type PhotoRecipe, storedPicture, type StoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { createDoomDeck, memoryDoomRemote, memoryStorage } from "@airdesign/live"
import { act, useRef, useState, useSyncExternalStore } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { photoCopy } from "@/copy/photo-copy"
import type { SlideGeometry } from "@/editing/slide-geometry"
import type { PhotoAsk } from "./photo-on"

type Bake = {
  readonly from: StoredPicture
  readonly recipe: PhotoRecipe
  readonly signal: AbortSignal
  readonly land: () => Promise<void>
}

const server = vi.hoisted(() => ({
  bytes: new Map<string, Uint8Array>(),
  ask: undefined as PhotoAsk | undefined,
  told: [] as string[],
}))

vi.mock("@/components/ui/toast", () => ({
  toast: { refusal: (text: string) => void server.told.push(text), dismiss: () => undefined },
}))
vi.mock("./photo-on", async (actual) => ({
  ...(await actual<typeof import("./photo-on")>()),
  photoAsk: () => server.ask!,
}))
vi.mock("@airdesign/live", async (actual) => ({
  ...(await actual<typeof import("@airdesign/live")>()),
  readMedia: async (_deck: string, hashes: readonly string[], arrived?: (hash: string, bytes: Uint8Array) => void) => {
    const found = new Map(hashes.flatMap((hash) => (server.bytes.has(hash) ? [[hash, server.bytes.get(hash)!]] : [])))
    for (const [hash, bytes] of found) arrived?.(hash, bytes)
    return found
  },
}))

const { toldDeck } = await import("../deck-session/index")
const { PhotoBar } = await import("./index")
const { photoShown } = await import("./photo-shown")
const { imageOn } = await import("./photo-on")
await import("./photo-tools")

const latin = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0))
const jpeg = Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xd9)
const frame = [0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 1, 0]
const gif = (frames: number) =>
  Uint8Array.of(
    ...latin("GIF89a"),
    ...[1, 0, 1, 0, 0x80, 0, 0],
    ...[0, 0, 0, 255, 255, 255],
    ...Array.from({ length: frames }, () => [0x21, 0xf9, 4, 0, 0, 0, 0, 0, ...frame]).flat(),
    0x3b,
  )
const chunk = (name: string, body: readonly number[]) => [...latin(name), body.length, 0, 0, 0, ...body]
const webp = (frames: number) => {
  const chunks = [
    ...chunk("VP8X", [2, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
    ...Array.from({ length: frames }, () =>
      chunk(
        "ANMF",
        Array.from({ length: 16 }, () => 0),
      ),
    ).flat(),
  ]
  return Uint8Array.of(...latin("RIFF"), chunks.length + 4, 0, 0, 0, ...latin("WEBP"), ...chunks)
}

let named = 0
const stored = (bytes: Uint8Array): StoredPicture => {
  named += 1
  const asset = storedPicture(named.toString(16).padStart(64, "0"))
  server.bytes.set(asset, bytes)
  return asset
}

let host: HTMLDivElement
let root: Root
let browser: Window & typeof globalThis

beforeEach(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  browser = new JSDOM("<!doctype html><html><body><input id='name'></body></html>", { url: "http://localhost/" }).window
  Object.defineProperties(browser.HTMLElement.prototype, {
    setPointerCapture: { value: () => undefined },
    getBoundingClientRect: {
      value: () => ({ left: 0, top: 0, right: 1000, bottom: 600, width: 1000, height: 600, x: 0, y: 0 }),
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
    Element: browser.Element,
    Node: browser.Node,
    MutationObserver: browser.MutationObserver,
    ResizeObserver: observer,
    IS_REACT_ACT_ENVIRONMENT: true,
    requestAnimationFrame: (): number => 0,
    cancelAnimationFrame: (): void => undefined,
    fetch: async () => ({ ok: true, arrayBuffer: async () => jpeg.slice().buffer }),
    Image: class {
      naturalWidth = 600
      naturalHeight = 400
      onload: (() => void) | null = null
      set src(_url: string) {
        queueMicrotask(() => this.onload?.())
      }
      decode = async () => undefined
    },
  }))
    vi.stubGlobal(key, value)
  server.told.length = 0
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  browser.close()
  vi.unstubAllGlobals()
})

const settled = () => act(async () => new Promise<void>((resolve) => setTimeout(resolve, 5)))

async function opened({
  picture = jpeg,
  icon = false,
  role = "owner",
  reads = () => true,
}: {
  readonly picture?: Uint8Array
  readonly icon?: boolean
  readonly role?: "owner" | "can-view"
  readonly reads?: () => boolean
} = {}) {
  const photos = [stored(picture), stored(jpeg)]
  const grown = doom.doomFromTree({
    theme: testTheme,
    slides: [
      {
        children: photos.map((asset, at) => ({
          type: "shape" as const,
          name: at === 0 ? "House" : "Tree",
          props: {
            box: { x: 100, y: 100, w: 600, h: 400, rotation: 0, flipH: false, flipV: false },
            fills: [{ kind: "image" as const, asset, fit: "fill" as const }],
            ...(icon ? { geometry: { kind: "icon" as const, name: "aws/lambda" } } : {}),
          },
        })),
      },
    ],
  })
  const made = await createDoomDeck(memoryDoomRemote(grown.edit), "deck", { storage: memoryStorage() })
  if (!made.ok) throw new Error("the deck did not open")
  const client = toldDeck({ ...made.deck, role: () => role })
  const bakes: Bake[] = []
  const recipes = new Map<StoredPicture, { original: StoredPicture; recipe: PhotoRecipe }>()
  server.ask = {
    recipe: async (asset) =>
      reads()
        ? { ok: true, ...(recipes.get(asset) ?? { original: asset, recipe: {} }) }
        : { ok: false, refusal: "offline" },
    bake: (from, recipe, signal) =>
      new Promise((resolve) => {
        const original = recipes.get(from)?.original ?? from
        bakes.push({
          from,
          recipe,
          signal,
          land: async () => {
            const asset = stored(jpeg)
            recipes.set(asset, { original, recipe })
            await act(async () => resolve({ ok: true, asset, recipe }))
            await settled()
          },
        })
      }),
  }
  const nodes = [grown.ids.House!, grown.ids.Tree!]
  const box = { w: 600, h: 400 }
  const placed = {
    bounds: { left: 100, top: 100, right: 700, bottom: 500 },
    node: { box, radius: [0, 0, 0, 0] },
    matrix: [1, 0, 0, 1, 100, 100],
  }
  const geometry = { byId: new Map(nodes.map((node) => [node, placed])) } as unknown as SlideGeometry
  let pick = (_node: doom.NodeId | undefined) => {}
  function Stage() {
    const slideBox = useRef<HTMLDivElement>(null)
    const [selected, setSelected] = useState<doom.NodeId | undefined>(nodes[0])
    const view = useSyncExternalStore(client.subscribe, client.view)
    pick = setSelected
    return (
      <div data-mobile-deck="">
        <div ref={slideBox} />
        <PhotoBar
          client={client}
          view={view}
          slide={grown.slides[0]!}
          geometry={geometry}
          selected={selected === undefined ? [] : [selected]}
          slideBox={slideBox}
          assetUrl={(asset) => `blob:${asset}`}
          keepUrl={() => undefined}
          quiet={false}
        />
      </div>
    )
  }
  await act(async () => root.render(<Stage />))
  await settled()
  await settled()
  return {
    client,
    nodes,
    bakes: () => bakes,
    pick: async (node: doom.NodeId | undefined) => {
      await act(async () => pick(node))
      await settled()
    },
    shown: (node: doom.NodeId) => imageOn(client.view(), node)?.asset,
  }
}

const labelled = (label: string, role = "button") =>
  [...host.querySelectorAll<HTMLElement>(role === "button" ? "button" : `[role=${role}]`)].find(
    (element) => element.getAttribute("aria-label") === label || element.textContent === label,
  )
const press = async (label: string) => {
  await act(async () => labelled(label)!.click())
  await settled()
}
const key = async (target: EventTarget, name: string, more: KeyboardEventInit = {}) =>
  act(async () => {
    target.dispatchEvent(new browser.KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...more }))
  })
const pointer = async (target: HTMLElement, type: string, x: number) =>
  act(async () => {
    target.dispatchEvent(
      new browser.MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: 200 }),
    )
  })
const bar = () => host.querySelector("[data-photo-bar]")
const strokes = () => host.querySelectorAll("[data-photo-brush] path").length
const brush = () => host.querySelector<HTMLElement>("[data-photo-brush]")!
const slider = (name: string) => labelled(name, "slider")!
const undoKey = { ctrlKey: true, metaKey: false }

async function stroke() {
  await pointer(brush(), "pointerdown", 300)
  await pointer(brush(), "pointermove", 500)
  await pointer(brush(), "pointerup", 500)
}

describe("which pictures get the photo bar", () => {
  it("shows it on a still photo", async () => {
    await opened()
    expect(bar()).not.toBeNull()
  })

  it.each([
    ["a one-frame GIF", gif(1), true],
    ["a moving GIF", gif(2), false],
    ["a one-frame WebP", webp(1), true],
    ["a moving WebP", webp(3), false],
    ["a drawing", latin('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), false],
  ] as const)("judges %s by what is stored", async (_name, picture, shows) => {
    await opened({ picture })
    expect(bar() !== null).toBe(shows)
  })

  it("shows none on an icon, or to someone who can only view", async () => {
    await opened({ icon: true })
    expect(bar()).toBeNull()
    await act(async () => root.render(null))
    await opened({ role: "can-view" })
    expect(bar()).toBeNull()
  })
})

describe("the photo tools", () => {
  it("keeps the marks drawn on one photo when erasing on another ends", async () => {
    const { nodes, bakes, pick } = await opened()
    await press(photoCopy.erase)
    await stroke()
    await key(brush(), "Enter")
    await settled()
    expect(bakes()).toHaveLength(1)
    await pick(nodes[1])
    await press(photoCopy.erase)
    await stroke()
    expect(strokes()).toBe(1)
    await bakes()[0]!.land()
    expect(strokes()).toBe(1)
  })

  it.each([
    [photoCopy.straighten, "End"],
    [photoCopy.light, "ArrowRight"],
  ])("takes back a %s set by key before it is sent, and keeps redo", async (tool, name) => {
    const { client, nodes, bakes, shown } = await opened()
    await act(async () => {
      client.push([{ node: nodes[1]!, prop: "name", value: "Oak" }])
      client.undo()
    })
    await press(tool)
    if (tool === photoCopy.light) {
      const lighting = bakes().at(-1)!
      await act(async () => client.undo())
      expect(lighting.signal.aborted).toBe(true)
      await lighting.land()
    }
    const asked = bakes().length
    const saved = slider(tool).getAttribute("aria-valuenow")
    const before = shown(nodes[0]!)
    await key(slider(tool), name)
    expect(slider(tool).getAttribute("aria-valuenow")).not.toBe(saved)
    await act(async () => client.undo())
    expect(slider(tool).getAttribute("aria-valuenow")).toBe(saved)
    await act(async () => new Promise<void>((resolve) => setTimeout(resolve, 600)))
    expect(
      bakes()
        .slice(asked)
        .filter(({ recipe }) => recipe.straighten !== undefined || typeof recipe.light === "object"),
    ).toEqual([])
    expect(shown(nodes[0]!)).toBe(before)
    await act(async () => client.redo())
    expect(doom.propOf(client.view().nodes.get(nodes[1]!), "name")).toBe("Oak")
  })

  it("forgets a slider left in the middle of a drag, on this photo and the next", async () => {
    const { nodes, pick } = await opened()
    await press(photoCopy.straighten)
    await pointer(slider(photoCopy.straighten), "pointerdown", 500)
    await pointer(slider(photoCopy.straighten), "pointermove", 430)
    expect(slider(photoCopy.straighten).getAttribute("aria-valuenow")).toBe("5")
    await key(document.body, "Escape")
    await press(photoCopy.straighten)
    expect(slider(photoCopy.straighten).getAttribute("aria-valuenow")).toBe("0")
    await pick(nodes[1])
    await press(photoCopy.straighten)
    expect(slider(photoCopy.straighten).getAttribute("aria-valuenow")).toBe("0")
  })

  it("keeps the light on the slide from letting go until the new photo is there", async () => {
    const { client, bakes, nodes, shown } = await opened()
    await press(photoCopy.light)
    await bakes()[0]!.land()
    const lit = shown(nodes[0]!)
    const light = () => slider(photoCopy.light)
    await pointer(light(), "pointerdown", 300)
    await settled()
    expect(photoShown(client).get().writes).not.toEqual([])
    await pointer(light(), "pointerup", 300)
    await settled()
    expect(shown(nodes[0]!)).toBe(lit)
    expect(photoShown(client).get().writes).not.toEqual([])
    await key(document.body, "Escape")
    await settled()
    expect(photoShown(client).get().writes).not.toEqual([])
    await bakes().at(-1)!.land()
    expect(shown(nodes[0]!)).not.toBe(lit)
    expect(photoShown(client).get().writes).toEqual([])
  })

  it("holds erase and straighten until the photo's edits are known, and reads them again once online", async () => {
    let online = false
    await opened({ reads: () => online })
    await press(photoCopy.erase)
    expect(host.querySelector("[data-photo-brush]")).toBeNull()
    expect(server.told).toEqual([photoCopy.reading])
    await press(photoCopy.straighten)
    await key(slider(photoCopy.straighten), "End")
    expect(slider(photoCopy.straighten).getAttribute("aria-disabled")).toBe("true")
    expect(slider(photoCopy.straighten).getAttribute("aria-valuenow")).toBe("0")
    online = true
    await act(async () => browser.dispatchEvent(new browser.Event("online")))
    await settled()
    expect(slider(photoCopy.straighten).getAttribute("aria-disabled")).toBeNull()
    await key(document.body, "Escape")
    await press(photoCopy.erase)
    expect(host.querySelector("[data-photo-brush]")).not.toBeNull()
  })

  it("leaves Escape and undo alone while someone types in a field", async () => {
    await opened()
    await press(photoCopy.erase)
    await stroke()
    const field = document.querySelector("#name")!
    await key(field, "z", undoKey)
    await key(field, "Escape")
    expect(strokes()).toBe(1)
    await key(document.body, "z", undoKey)
    expect(strokes()).toBe(0)
    await key(document.body, "Escape")
    expect(host.querySelector("[data-photo-brush]")).toBeNull()
  })

  it("lifts the brush after Clear, undo and a finished erase", async () => {
    const { bakes } = await opened()
    await press(photoCopy.erase)
    const moves = async () => {
      await key(brush(), "ArrowRight")
      return strokes()
    }
    await key(brush(), " ")
    expect(await moves()).toBe(1)
    await press(photoCopy.clear)
    expect(await moves()).toBe(0)
    await key(brush(), " ")
    expect(strokes()).toBe(1)
    await key(document.body, "z", undoKey)
    expect(await moves()).toBe(0)
    await key(brush(), " ")
    expect(strokes()).toBe(1)
    await act(async () =>
      [...host.querySelectorAll("button")].findLast((each) => each.textContent === photoCopy.erase)!.click(),
    )
    await settled()
    await bakes()[0]!.land()
    expect(strokes()).toBe(0)
    await key(brush(), " ")
    expect(strokes()).toBe(1)
  })
})
