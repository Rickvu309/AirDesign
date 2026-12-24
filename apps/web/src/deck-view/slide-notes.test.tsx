import {
  browser,
  id,
  grown,
  host,
  has,
  button,
  words,
  current,
  click,
  pickLayer,
  write,
  press,
  panel,
  open,
  openSlide,
  deleteLayer,
} from "./testing/slide-notes-room"
import { act } from "react"
import { expect, it, vi } from "vitest"
import type { Shell } from "./deck-view"

it("sends the notes on a layer as one message and marks them sent", async () => {
  const say = vi.fn<NonNullable<Shell["say"]>>(async () => true)
  await openSlide(say)
  await click(button("Simpler"))
  await pickLayer()
  await write("Use our blue")
  await press("Enter")
  expect(has("Note 1, Growth")).toBe(true)
  expect(has("Note 2, Growth")).toBe(true)
  await click(button("Send 2 notes"))
  expect(say).toHaveBeenCalledOnce()
  const [text] = say.mock.calls[0]!
  expect(text).toContain("Growth")
  expect(text).toContain(": Simpler\n2. Slide 1")
  expect(text).toContain(": Use our blue")
  expect(host.querySelector('[data-slide-notes] [aria-label="Sent note, Growth"]')).not.toBeNull()
  expect(host.textContent).toContain("Notes are in the chat")
  expect(has("Send 2 notes")).toBe(false)
})

it("keeps the notes when the chat refuses, and sends them again", async () => {
  const answers = [false, true]
  const say = vi.fn<NonNullable<Shell["say"]>>(async () => answers.shift() ?? true)
  await openSlide(say)
  await click(button("Bigger"))
  await click(button("Send 1 note"))
  expect(has("Note 1, Growth")).toBe(true)
  await click(button("Send 1 note again"))
  expect(say.mock.calls[1]).toEqual(say.mock.calls[0])
  expect(has("Sent note, Growth")).toBe(true)
})

it("lets a person go on writing a note while a newer view is open, and holds the notes until this one is used", async () => {
  const say = vi.fn<NonNullable<Shell["say"]>>(async () => true)
  const show = await openSlide(say)
  await write("Half a tho")
  const writing = words()
  await show({ ...panel, say, resting: true })
  expect(words()).toBe(writing)
  await write("Half a thought")
  await click(button("Send 1 note"))
  expect(say).not.toHaveBeenCalled()
  await show({ ...panel, say, resting: false })
  expect(words().value).toBe("Half a thought")
  await click(button("Send 1 note"))
  expect(say.mock.calls[0]![0]).toContain(": Half a thought")
})

it("shows no notes in a chat that takes no messages from views", async () => {
  await open({ ...panel, tellModel: () => undefined })
  await click(button("Slides view"))
  await pickLayer()
  expect(host.querySelector("[data-view-selected]")).not.toBeNull()
  expect(host.querySelector("[data-slide-notes]")).toBeNull()
})

it("types arrows into a note without leaving the slide, and Escape closes it with its words kept", async () => {
  await openSlide(async () => true)
  await write("Half a tho")
  await press("ArrowRight")
  expect(current()).toBe(grown.slides[0])
  await press("Escape")
  expect(host.querySelector("[data-slide-notes] input")).toBeNull()
  await click(button("Note 1, Growth"))
  expect(words().value).toBe("Half a tho")
  await act(async () =>
    document.body.dispatchEvent(
      new browser.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
    ),
  )
  expect(host.querySelector("[data-slide-notes] input")).toBeNull()
  expect(current()).toBe(grown.slides[0])
})

it("keeps half-written words when the agent moves to another slide or the view leaves fullscreen", async () => {
  const say = async () => true
  const show = await openSlide(say)
  await write("Warmer")
  await show({ ...panel, say }, { deck: id, slide: grown.slides[1]! })
  expect(current()).toBe(grown.slides[1])
  await show({ ...panel, displayMode: "inline", say })
  await show({ ...panel, say })
  expect(has("Send 1 note")).toBe(true)
})

it("leaves a closed note closed when its layer is deleted", async () => {
  const { remote } = await openSlide(async () => true)
  await write("Redo this")
  await click(host.querySelector<HTMLElement>("main")!)
  expect(host.querySelector("[data-slide-notes] input")).toBeNull()
  const placed = button("Note 1, Growth").parentElement!.style.left
  await deleteLayer(remote)
  await vi.waitFor(() => expect(button("Note 1, Growth").parentElement!.style.left).not.toBe(placed))
  expect(host.querySelector("[data-slide-notes] input")).toBeNull()
})

it("opens a sent note's words for editing with Send again", async () => {
  await openSlide(async () => true)
  await click(button("Simpler"))
  await click(button("Send 1 note"))
  await click(button("Sent note, Growth"))
  await click(button("Send again"))
  expect(words().value).toBe("Simpler")
})

it("keeps an unsent note in reach, and says nothing is sent, once its layer is deleted", async () => {
  const say = vi.fn<NonNullable<Shell["say"]>>(async () => true)
  const { remote } = await openSlide(say)
  await click(button("Simpler"))
  await click(button("Send 1 note"))
  await pickLayer()
  await write("Never sent")
  await deleteLayer(remote)
  await vi.waitFor(() => expect(host.querySelector("[data-view-selected]")).toBeNull())
  expect(words().value).toBe("Never sent")
  expect(host.textContent).not.toContain("Notes are in the chat")
  await press("Enter")
  await click(button("Note 1, Growth"))
  expect(words().value).toBe("Never sent")
  await click(button("Send 1 note"))
  expect(say.mock.calls[1]![0]).toContain("Never sent")
})

it("closes a note opened from its pin with a click away, and forgets one whose words were erased", async () => {
  await openSlide(async () => true)
  await write("Hm")
  await write("")
  expect(host.querySelector("[data-noted]")).toBeNull()
  await click(button("Simpler"))
  await click(button("Note 1, Growth"))
  expect(words().value).toBe("Simpler")
  await click(host.querySelector<HTMLElement>("main")!)
  expect(host.querySelector("[data-slide-notes] input")).toBeNull()
})

it("sends once when the look changes while the chat has not answered", async () => {
  let answer: (taken: boolean) => void = () => undefined
  const say = vi.fn<NonNullable<Shell["say"]>>(() => new Promise((resolve) => (answer = resolve)))
  await openSlide(say)
  await click(button("Simpler"))
  await click(button("Send 1 note"))
  await click(button("Grid view"))
  await click(button("Send 1 note"))
  expect(say).toHaveBeenCalledOnce()
  await act(async () => answer(true))
  expect(host.textContent).toContain("Notes are in the chat")
})

it("marks only the words the chat took as sent", async () => {
  let answer: (taken: boolean) => void = () => undefined
  const say = vi.fn<NonNullable<Shell["say"]>>(() => new Promise((resolve) => (answer = resolve)))
  await openSlide(say)
  await click(button("Simpler"))
  await click(button("Send 1 note"))
  await click(button("Note 1, Growth"))
  await click(button("Remove"))
  await pickLayer()
  await click(button("Bigger"))
  await act(async () => answer(true))
  expect(has("Note 1, Growth")).toBe(true)
  expect(has("Send 1 note")).toBe(true)
})

it("gives every pin on one layer its own place", async () => {
  await openSlide(async () => true)
  for (let made = 0; made < 9; made += 1) {
    await click(button("Simpler"))
    await pickLayer()
  }
  const spots = [...host.querySelectorAll<HTMLElement>(".deck-view-pin")].map(({ style }) => ({
    x: Number.parseFloat(style.left),
    y: Number.parseFloat(style.top),
  }))
  expect(spots).toHaveLength(9)
  for (const [at, one] of spots.entries())
    for (const two of spots.slice(at + 1))
      expect(Math.max(Math.abs(one.x - two.x), Math.abs(one.y - two.y))).toBeGreaterThanOrEqual(26)
})

it("keeps notes through the card in the chat, and removes one from its pin", async () => {
  const say = async () => true
  const show = await openSlide(say)
  await click(button("Simpler"))
  await show({ ...panel, displayMode: "inline", say })
  expect(host.querySelector("[data-slide-notes]")).toBeNull()
  await show({ ...panel, say })
  await click(button("Slides view"))
  await click(button("Note 1, Growth"))
  await click(button("Remove"))
  expect(has("Note 1, Growth")).toBe(false)
  expect(has("Send 1 note")).toBe(false)
})
