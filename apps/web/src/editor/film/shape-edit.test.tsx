import * as doom from "@airdesign/doom"
import { layersShot } from "@airdesign/film/layers"
import { act } from "react"
import { afterAll, expect, it, vi } from "vitest"
import type { EditorClient } from "../deck-session/index"
import { layersReader } from "@/film-read/read-layers"
import { edited, filmWith, ink, layersWith, shot } from "./testing/film-file"

const jsdom = "jsdom"
const { JSDOM } = await import(jsdom)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><body></body>").window
vi.stubGlobal("window", window)
vi.stubGlobal("document", window.document)
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
const { createRoot } = await import("react-dom/client")
const { toast } = await import("@/components/ui/toast")
const { useHand } = await import("../film-touch/index")
const refusal = vi.spyOn(toast, "refusal").mockReturnValue("")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

const card = "a:2" as doom.NodeId
const own = { moves: [{ id: 1, at: 1, for: 1, to: { x: 200 } }], shapes: { tall: { box: { x: 90, y: 1200 } } } }
const film = edited(layersWith(layersWith(filmWith(shot), "a", 4), "b", 4), [
  { node: card, prop: "motion", value: own },
])
const worded = edited(film, [
  { node: "a:4", prop: "type", value: "shape" },
  { node: "a:4", prop: "parent", value: { id: "a:1", at: doom.orderKeyBetween(null, null) } },
  { node: "a:4", prop: "box", value: { x: 0, y: 0, w: 900, h: 100, rotation: 0, flipH: false, flipV: false } },
  { node: "a:4", prop: "text", value: doom.textFromMarkdown("Paid today", "body") },
  {
    node: "a:4",
    prop: "motion",
    value: { moves: [], shapes: { tall: { breaks: { of: 9, at: [4] } } } },
  },
])
const upright = (view: doom.Doom) => doom.inShape(view, "tall")
const boxOf = (view: doom.Doom) => doom.propOf(view.nodes.get(card), "box")!

function handIn(view: doom.Doom) {
  let now = view
  const client = {
    view: () => now,
    push: (writes: readonly doom.Write[]) => {
      if (writes.length > 0)
        now = edited(
          now,
          writes.map((write) => ({ ...write, base: now.rev })),
        )
      return { ok: true }
    },
  } as unknown as EditorClient
  const layers = layersReader(layersShot, doom.measureWith({}), new Map())
  const inTall = { made: "wide", other: "tall", seen: upright } as const
  let looked: Parameters<typeof useHand>[2] = inTall
  let held!: ReturnType<typeof useHand>
  function Held() {
    held = useHand(client, layers, looked)
    return null
  }
  const root = createRoot(window.document.createElement("div"))
  const look = (other: "tall" | null) => {
    looked = other === null ? { ...inTall, other, seen: (wide) => wide } : inTall
    act(() => root.render(<Held />))
  }
  look("tall")
  refusal.mockClear()
  return {
    look,
    seen: () => held.hand.view(),
    push: (...writes: readonly doom.Write[]) => act(() => void held.hand.push(writes)),
    view: () => now,
    refused: () => refusal.mock.calls.length,
    inAll: () => act(() => held.format!.inAll()),
    asMade: () => act(() => held.format!.asMade()),
    bringBack: () => act(() => held.format!.bringBack()),
    lost: () => held.format!.lost,
    moveOn: () => act(() => held.format!.moveOn()),
    stands: () => held.format!.standing(now),
  }
}

it("moves and resizes a thing in the upright video and leaves the wide one as it was", () => {
  const { seen, push, view } = handIn(film)
  const box = { ...boxOf(seen()), x: 300, y: 900, w: 500 }
  push({ node: card, prop: "box", value: box })
  expect(boxOf(seen())).toMatchObject({ x: 300, y: 900, w: 500 })
  expect(boxOf(view())).toEqual(boxOf(film))
})

it("changes a colour in every format, and takes a thing out of the upright video only", () => {
  const { seen, push, view } = handIn(film)
  const fills = [{ kind: "solid", color: ink }] as unknown as doom.Props["fills"]
  push({ node: card, prop: "fills", value: fills })
  expect(doom.propOf(view().nodes.get(card), "fills")).toEqual(fills)
  push({ node: card, prop: "parent", value: null })
  expect(doom.propOf(seen().nodes.get(card), "hidden")).toBe(true)
  expect(doom.propOf(view().nodes.get(card), "hidden")).toBeUndefined()
})

it("does the last move, size or deletion in every format when asked", async () => {
  const { seen, push, view, inAll, stands } = handIn(film)
  const start = boxOf(seen())
  push({ node: card, prop: "box", value: { ...start, x: start.x + 9 } })
  push({ node: card, prop: "box", value: { ...start, x: start.x + 90, w: start.w * 2 } })
  expect(stands()).toBe(true)
  await inAll()
  const wide = boxOf(film)
  expect(boxOf(seen())).toMatchObject({ x: start.x + 90, w: start.w * 2 })
  expect(boxOf(view())).toMatchObject({ x: wide.x + 160, y: wide.y, w: wide.w * 2, h: wide.h })
  push({ node: card, prop: "parent", value: null })
  await inAll()
  expect(doom.descendantsOf(view(), "a:1" as doom.NodeId)).toEqual([])
})

const words = "a:4" as doom.NodeId

it("offers only the very last change, never one made before it", () => {
  const { seen, push, stands } = handIn(worded)
  push({ node: card, prop: "parent", value: null })
  expect(stands()).toBe(true)
  push({ node: words, prop: "text", value: doom.replaceRange(textIn(seen()), 5, 10, "yesterday") })
  expect(stands()).toBe(false)
  push({ node: words, prop: "box", value: { ...doom.propOf(seen().nodes.get(words), "box")!, y: 40 } })
  expect(stands()).toBe(true)
  const fills = [{ kind: "solid", color: ink }] as unknown as doom.Props["fills"]
  push({ node: words, prop: "fills", value: fills })
  expect(stands()).toBe(false)
})

it("says nothing more once a person moves on, and carries a move that goes on", async () => {
  const { seen, push, stands, moveOn, inAll, view } = handIn(worded)
  const [start, wide] = [boxOf(seen()), boxOf(view())]
  push({ node: card, prop: "box", value: { ...start, x: start.x + 9 } })
  expect(stands()).toBe(true)
  moveOn()
  expect(stands()).toBe(false)
  push({ node: card, prop: "box", value: { ...start, x: start.x + 90 } })
  expect(stands()).toBe(true)
  await inAll()
  expect(boxOf(view())).toMatchObject({ x: wide.x + 160 })
  push({ node: card, prop: "parent", value: null })
  moveOn()
  expect(stands()).toBe(false)
})

it("says nothing about a thing that is back where it was, or was moved in wide since", () => {
  const { seen, push, stands, look } = handIn(film)
  const start = boxOf(seen())
  push({ node: card, prop: "box", value: { ...start, x: start.x + 9 } })
  push({ node: card, prop: "box", value: start })
  expect(stands()).toBe(false)
  push({ node: card, prop: "box", value: { ...start, x: start.x + 9 } })
  look(null)
  push({ node: card, prop: "box", value: { ...boxOf(film), x: 40 } })
  look("tall")
  expect(stands()).toBe(false)
})

const textIn = (view: doom.Doom) => doom.propOf(view.nodes.get(words), "text")!

it("types new words in every format and keeps each one's own line breaks", () => {
  const { seen, push, view, refused } = handIn(worded)
  const text = textIn(seen())
  expect(text.chars).toBe("Paid\ntoday")
  push({ node: words, prop: "text", value: doom.replaceRange(text, 5, 10, "yesterday") })
  expect(textIn(view()).chars).toBe("Paid yesterday")
  expect(textIn(seen()).chars).toBe("Paid\nyesterday")
  expect(refused()).toBe(0)
})

it("keeps the words typed into a thing that had none", () => {
  const { push, view } = handIn(film)
  push({ node: card, prop: "text", value: doom.textFromMarkdown("Hello", "body") })
  expect(doom.propOf(view().nodes.get(card), "text")?.chars).toBe("Hello")
})

const broken = edited(worded, [
  { node: words, prop: "text", value: doom.textFromMarkdown("Paid **today** now", "body"), base: worded.rev },
  { node: words, prop: "motion", value: { moves: [], shapes: { tall: { breaks: { of: 12, at: [4] } } } } },
])
const boldIn = (view: doom.Doom) => {
  const text = textIn(view)
  return doom.textRuns(text).flatMap(({ start, end, look }) => (look.bold ? [text.chars.slice(start, end)] : []))
}

it.each([
  ["a space, and later an end", ["Paid \ntoday now", "Paid \ntoday now!"], "Paid today now!"],
  [
    "two words before the break, with pauses",
    ["Paid in \ntoday now", "Paid in May \ntoday now"],
    "Paid in May today now",
  ],
  ["one more break", ["Paid\ntoday\nnow"], "Paid today now"],
  ["an end on a line of its own", ["Paid\ntoday now\n", "Paid\ntoday now\nor later"], "Paid today now or later"],
])("types %s and leaves every other word's look and the wide lines alone", (_what, drafts, wide) => {
  const { seen, push, view, refused } = handIn(broken)
  let draft = textIn(seen())
  for (const chars of drafts) {
    let from = 0
    while (draft.chars[from] === chars[from] && from < chars.length) from += 1
    let kept = 0
    while (kept < draft.chars.length - from && draft.chars.at(-1 - kept) === chars.at(-1 - kept)) kept += 1
    draft = doom.replaceRange(draft, from, draft.chars.length - kept, chars.slice(from, chars.length - kept))
    push({ node: words, prop: "text", value: draft })
  }
  expect(textIn(view()).chars).toBe(wide)
  expect(boldIn(view())).toEqual(["today"])
  expect(textIn(view()).spans.every(({ size }) => size === undefined)).toBe(true)
  expect(textIn(seen()).chars.split("\n")).toEqual(
    drafts
      .at(-1)!
      .split("\n")
      .map((line) => line.trimEnd()),
  )
  expect(refused()).toBe(0)
})

it("carries a new look with the words that are typed", () => {
  const { seen, push, view, refused } = handIn(worded)
  const text = textIn(seen())
  const bold = { ...text, spans: [{ ...text.spans[0]!, bold: true, end: 4 }, text.spans[0]!] }
  push({ node: words, prop: "text", value: bold })
  expect(boldIn(view())).toEqual(["Paid"])
  push({ node: words, prop: "text", value: doom.replaceRange(textIn(seen()), 10, 10, "!") })
  expect(textIn(view()).chars).toBe("Paid today!")
  expect(boldIn(view())).toEqual(["Paid"])
  expect(refused()).toBe(0)
})

it("offers the last change in every format once, and keeps the edge that stood still", async () => {
  const { seen, push, view, inAll, stands } = handIn(film)
  const start = boxOf(seen())
  push({ node: card, prop: "box", value: { ...start, x: start.x + start.w / 2, w: start.w / 2 } })
  await inAll()
  expect(stands()).toBe(false)
  const [wide, now] = [boxOf(film), boxOf(view())]
  expect(now).toMatchObject({ x: wide.x + wide.w / 2, y: wide.y, w: wide.w / 2, h: wide.h })
})

it("hides a thing in the upright video only", () => {
  const { seen, push, view } = handIn(film)
  push({ node: card, prop: "hidden", value: true })
  expect(doom.propOf(seen().nodes.get(card), "hidden")).toBe(true)
  expect(doom.propOf(view().nodes.get(card), "hidden")).toBeUndefined()
})

it("says no to a size that would reach the other formats", () => {
  const { push, view, refused } = handIn(film)
  for (const mode of ["hug", "fill"])
    push({ node: card, prop: "sizing", value: { w: mode, h: "fixed" } } as unknown as doom.Write)
  expect(refused()).toBe(2)
  expect(view()).toBe(film)
})

it("says no to a change that only one format can't hold", () => {
  const { seen, push, view, refused } = handIn(film)
  const parent = { id: "b:1" as doom.NodeId, at: doom.orderKeyBetween(null, null) }
  push({ node: card, prop: "parent", value: parent }, { node: card, prop: "box", value: { ...boxOf(seen()), x: 0 } })
  expect(refused()).toBe(1)
  expect(view()).toBe(film)
})

const boxIn = (x: number, y: number, w: number, h: number) => ({
  ...{ x, y, w, h },
  ...{ rotation: 0, flipH: false, flipV: false },
})
const sheet = "a:5" as doom.NodeId
const crossed = edited(film, [
  { node: card, prop: "fills", value: [{ kind: "solid", color: ink }] },
  { node: card, prop: "motion", value: { moves: [], shapes: { tall: { box: { x: 90, y: 1200 } } } } },
  { node: card, prop: "box", value: boxIn(100, 100, 200, 100) },
  { node: sheet, prop: "type", value: "shape" },
  {
    node: sheet,
    prop: "parent",
    value: { id: "a:1", at: doom.orderKeyBetween(doom.orderKeyBetween(null, null), null) },
  },
  { node: sheet, prop: "box", value: boxIn(100, 400, 900, 500) },
  { node: sheet, prop: "fills", value: [{ kind: "solid", color: ink }] },
  { node: sheet, prop: "motion", value: { moves: [], shapes: { tall: { box: { x: 90, y: 100, w: 300, h: 100 } } } } },
])

it("puts nothing where another format would hide it, and says which one", async () => {
  const { seen, push, view, inAll, stands, lost, moveOn } = handIn(crossed)
  const start = boxOf(seen())
  push({ node: card, prop: "box", value: { ...start, x: start.x + 90, y: start.y + 240 } })
  await inAll()
  expect(lost()).toEqual({ shape: "wide", into: ["wide"], from: "tall", why: "hidden" })
  expect(boxOf(view())).toEqual(boxOf(crossed))
  moveOn()
  expect(lost()).toBeNull()
  expect(stands()).toBe(false)
})

it("brings a thing back to the place it had in that format", () => {
  const { seen, push, bringBack, stands } = handIn(film)
  const start = boxOf(seen())
  push({ node: card, prop: "parent", value: null })
  bringBack()
  expect(doom.propOf(seen().nodes.get(card), "hidden")).not.toBe(true)
  expect(boxOf(seen())).toEqual(start)
  expect(stands()).toBe(false)
})
