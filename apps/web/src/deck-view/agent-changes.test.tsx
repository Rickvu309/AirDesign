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
  openSlide,
  deleteLayer,
  openCopy,
  look,
} from "./testing/slide-notes-room"
import * as doom from "@airdesign/doom"
import type { memoryDoomRemote } from "@airdesign/live"
import { act } from "react"
import { expect, it, vi } from "vitest"
import type { Shell } from "./deck-view"

let edits = 0
const wide = (width: number) => ({ x: 0, y: 0, w: width, h: 300, rotation: 0, flipH: false, flipV: false })
async function agentResizes(
  remote: ReturnType<typeof memoryDoomRemote>,
  sizes: readonly { readonly slide: number; readonly width: number }[],
) {
  edits += 1
  await act(async () => {
    const answer = await remote.edit({
      deck: id,
      edit: {
        once: `resize-${String(edits)}`,
        author: { kind: "agent", id: "other", run: `run-${String(edits)}`, name: "Claude" },
        phase: "start",
        writes: sizes.map(({ slide, width }) => ({
          node: doom.childrenOf(grown.doom, grown.slides[slide]!)[0]!.id,
          prop: "box",
          value: wide(width),
        })),
      },
    })
    expect(answer.ok, JSON.stringify(answer)).toBe(true)
  })
}
const before = () => host.querySelector("[data-before]")
const noteBoth = async (shell: Shell) => {
  const show = await openSlide(shell.say!)
  await click(button("Bigger"))
  await show({ ...panel, ...shell }, { deck: id, slide: grown.slides[1]! })
  await pickLayer()
  await click(button("Bigger"))
  await show({ ...panel, ...shell }, { deck: id, slide: grown.slides[0]! })
  await click(button("Send 2 notes"))
  return show
}

it("ticks a sent note once its layer changes, and takes the tick back when the change is undone", async () => {
  const { remote } = await openSlide(async () => true)
  await click(button("Bigger"))
  await click(button("Send 1 note"))
  await click(button("Sent note, Growth"))
  await click(button("Close note"))
  await agentResizes(remote, [{ slide: 1, width: 700 }])
  expect(has("Sent note, Growth")).toBe(true)
  await agentResizes(remote, [{ slide: 0, width: 700 }])
  await vi.waitFor(() => expect(has("Changed, Growth")).toBe(true))
  expect(has("See 1 change")).toBe(true)
  await agentResizes(remote, [{ slide: 0, width: 500 }])
  await vi.waitFor(() => expect(has("Sent note, Growth")).toBe(true))
  expect(has("See 1 change")).toBe(false)
})

it("keeps a ticked note in reach when the agent deleted its layer", async () => {
  const { remote } = await openSlide(async () => true)
  await click(button("Simpler"))
  const { left, top } = button("Note 1, Growth").parentElement!.style
  await click(button("Send 1 note"))
  await deleteLayer(remote)
  await vi.waitFor(() => expect(has("Changed, Growth")).toBe(true))
  expect(button("Changed, Growth").parentElement!.style).toMatchObject({ left, top })
})

it("shows the slide as it was only while the person holds the button", async () => {
  const { remote } = await openSlide(async () => true)
  await click(button("Bigger"))
  await click(button("Send 1 note"))
  await agentResizes(remote, [{ slide: 0, width: 700 }])
  await vi.waitFor(() => expect(has("See 1 change")).toBe(true))
  await click(button("See 1 change"))
  expect(has("See 1 change")).toBe(false)
  const hold = async (type: string, key: string) =>
    act(async () => button("Hold to see before").dispatchEvent(new browser.KeyboardEvent(type, { key, bubbles: true })))
  expect(before()).toBeNull()
  await hold("keydown", " ")
  expect(before()).not.toBeNull()
  const [now, then] = ["[data-view-slide]", ".deck-view-before"].map(
    (each) => host.querySelector<HTMLElement>(`${each} [data-node]`)!.style.width,
  )
  expect(then).toBe("500px")
  expect(now).toBe("700px")
  await hold("keyup", " ")
  expect(before()).toBeNull()
})

it("follows the agent to the note it finished until the person moves away", async () => {
  const { remote } = await noteBoth({ say: async () => true })
  expect(current()).toBe(grown.slides[0])
  await agentResizes(remote, [{ slide: 1, width: 700 }])
  await vi.waitFor(() => expect(current()).toBe(grown.slides[1]))
  expect(host.querySelector("[data-slide-glow] svg")).not.toBeNull()
  await agentResizes(remote, [{ slide: 0, width: 700 }])
  await vi.waitFor(() => expect(current()).toBe(grown.slides[0]))
})

it("stays where the person went while the agent works elsewhere", async () => {
  const { remote } = await noteBoth({ say: async () => true })
  await click(button("Sent note, Growth"))
  await agentResizes(remote, [{ slide: 1, width: 700 }])
  await vi.waitFor(() => expect(has("See 1 change")).toBe(true))
  expect(current()).toBe(grown.slides[0])
  await click(button("See 1 change"))
  expect(current()).toBe(grown.slides[1])
  expect(has("Hold to see before")).toBe(true)
})

it("counts a note as sent when its pin was opened before the chat answered", async () => {
  let answer: (taken: boolean) => void = () => undefined
  const { remote } = await openSlide(() => new Promise((resolve) => (answer = resolve)))
  await click(button("Bigger"))
  await click(button("Send 1 note"))
  await click(button("Note 1, Growth"))
  await act(async () => answer(true))
  expect(has("Sent note, Growth")).toBe(true)
  expect(has("Send 1 note")).toBe(false)
  await agentResizes(remote, [{ slide: 0, width: 700 }])
  await vi.waitFor(() => expect(has("Hold to see before")).toBe(true))
  await agentResizes(remote, [{ slide: 1, width: 700 }])
  expect(current()).toBe(grown.slides[0])
})

it("stays with a note the person is writing while the agent finishes another", async () => {
  let answer: (taken: boolean) => void = () => undefined
  const { remote } = await noteBoth({ say: () => new Promise((resolve) => (answer = resolve)) })
  await pickLayer()
  await write("And warmer")
  await act(async () => answer(true))
  await agentResizes(remote, [{ slide: 1, width: 700 }])
  await agentResizes(remote, [{ slide: 0, width: 700 }])
  await vi.waitFor(() => expect(has("Changed, Growth")).toBe(true))
  expect(current()).toBe(grown.slides[0])
  expect(words().value).toBe("And warmer")
})

it("leaves a note waiting when the agent only renames its layer", async () => {
  const { remote } = await openSlide(async () => true)
  await click(button("Bigger"))
  await click(button("Send 1 note"))
  const [layer] = doom.childrenOf(grown.doom, grown.slides[0]!)
  await act(async () => {
    await remote.edit({
      deck: id,
      edit: {
        once: "rename",
        author: { kind: "person", id: "other" },
        writes: [{ node: layer!.id, prop: "name", value: "Growth bar" }],
      },
    })
  })
  await pickLayer()
  await vi.waitFor(() => expect(host.querySelector('[role="group"][aria-label="Growth bar"]')).not.toBeNull())
  expect(has("Sent note, Growth")).toBe(true)
})

it("hands the newest notes on when an older view without any is still open", async () => {
  const say = async () => true
  const { remote } = await openSlide(say)
  const first = host
  const closeIdle = await openCopy(remote, say)
  look(first)
  await click(button("Bigger"))
  await click(button("Send 1 note"))
  const closeSecond = await openCopy(remote, say)
  await click(button("Slides view"))
  await vi.waitFor(() => expect(has("Sent note, Growth")).toBe(true))
  await pickLayer()
  await write("Warmer")
  await press("Enter")
  const closeThird = await openCopy(remote, say)
  await vi.waitFor(() => expect(has("Send 1 note")).toBe(true))
  for (const close of [closeThird, closeSecond, closeIdle]) await close()
  look(first)
})

it("hands the notes and the earlier slide to the newer view the chat opens", async () => {
  const say = async () => true
  const { remote } = await openSlide(say)
  await click(button("Bigger"))
  await click(button("Send 1 note"))
  await agentResizes(remote, [{ slide: 0, width: 700 }])
  await vi.waitFor(() => expect(has("Changed, Growth")).toBe(true))
  const older = host
  const close = await openCopy(remote, say)
  await vi.waitFor(() => expect(has("See 1 change")).toBe(true))
  await click(button("See 1 change"))
  expect(has("Changed, Growth")).toBe(true)
  expect(host.querySelector<HTMLElement>(".deck-view-before [data-node]")!.style.width).toBe("500px")
  await close()
  look(older)
})

it("counts a note sent again as sent when its pin was opened before the chat answered", async () => {
  const answers: ((taken: boolean) => void)[] = []
  const { remote } = await openSlide(() => new Promise((resolve) => answers.push(resolve)))
  await click(button("Bigger"))
  await click(button("Send 1 note"))
  await act(async () => answers[0]!(true))
  await agentResizes(remote, [{ slide: 0, width: 700 }])
  await vi.waitFor(() => expect(has("See 1 change")).toBe(true))
  await click(button("See 1 change"))
  await click(button("Send again"))
  await click(button("Close note"))
  await click(button("Send 1 note"))
  await click(button("Note 1, Growth"))
  await act(async () => answers[1]!(true))
  expect(has("Sent note, Growth")).toBe(true)
  expect(has("Send 1 note")).toBe(false)
})

const turnTo = async (key: string) =>
  act(async () =>
    document.body.dispatchEvent(new browser.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })),
  )

it("leaves an opened note closed after the person turns to another slide and back", async () => {
  await noteBoth({ say: async () => true })
  await click(button("Sent note, Growth"))
  expect(has("Send again")).toBe(true)
  await turnTo("ArrowRight")
  expect(current()).toBe(grown.slides[1])
  await turnTo("ArrowLeft")
  expect(current()).toBe(grown.slides[0])
  expect(has("Send again")).toBe(false)
})
