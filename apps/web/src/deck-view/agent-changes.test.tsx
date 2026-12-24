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
import { testTheme } from "@airdesign/doom/testing"
import type { memoryDoomRemote } from "@airdesign/live"
import { act } from "react"
import { expect, it, vi } from "vitest"
import { changed } from "./agent-changes"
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

const at = (event: Event, timeStamp: number) => Object.defineProperty(event, "timeStamp", { value: timeStamp })

const openChanged = async () => {
  const { remote } = await openSlide(async () => true)
  await click(button("Bigger"))
  await click(button("Send 1 note"))
  await agentResizes(remote, [{ slide: 0, width: 700 }])
  await vi.waitFor(() => expect(has("See 1 change")).toBe(true))
  await click(button("See 1 change"))
}

it.each(["key", "pointer"] as const)(
  "keeps the earlier slide up after a short %s press or a bare click",
  async (by) => {
    await openChanged()
    button("See before").setPointerCapture = () => undefined
    const send = async (event: Event, timeStamp: number) => {
      await act(async () => button("See before").dispatchEvent(at(event, timeStamp)))
      return [before() !== null, button("See before").getAttribute("aria-pressed")]
    }
    const bubbles = { bubbles: true, cancelable: true }
    const key = (type: string, repeat = false) => new browser.KeyboardEvent(type, { ...bubbles, key: "Enter", repeat })
    const bare = () => new browser.MouseEvent("click", bubbles)
    const down = () => (by === "key" ? key("keydown") : new browser.MouseEvent("pointerdown", bubbles))
    const up = async (timeStamp: number) => {
      const seen = await send(by === "key" ? key("keyup") : new browser.MouseEvent("pointerup", bubbles), timeStamp)
      return by === "key" ? seen : send(bare(), timeStamp + 300)
    }
    const blur = () => new browser.FocusEvent("focusout", bubbles)
    const [on, off] = [
      [true, "true"],
      [false, "false"],
    ]
    expect(await send(bare(), 1000)).toEqual(on)
    expect(await send(bare(), 2000)).toEqual(off)
    expect(await send(down(), 3000)).toEqual(on)
    if (by === "key") await send(key("keydown", true), 3050)
    expect(await up(3100)).toEqual(on)
    expect(await send(bare(), 3500)).toEqual(off)
    await send(down(), 5000)
    expect(await up(5600)).toEqual(off)
    await send(down(), 7000)
    expect(await send(blur(), 7100)).toEqual(off)
    expect(await up(7200)).toEqual(off)
    expect(await send(bare(), 9000)).toEqual(on)
    expect(await send(blur(), 9100)).toEqual(off)
  },
)

const agentSetsColor = async (
  remote: ReturnType<typeof memoryDoomRemote>,
  name: "accent1" | "accent2",
  hex: string,
) => {
  edits += 1
  await act(async () => {
    const answer = await remote.edit({
      deck: id,
      edit: {
        once: `color-${String(edits)}`,
        author: { kind: "agent", id: "other", run: `run-${String(edits)}`, name: "Claude" },
        phase: "start",
        writes: [{ node: doom.deckNode(grown.doom)!.id, prop: `theme.colors.${name}`, value: hex }],
      },
    })
    expect(answer.ok, JSON.stringify(answer)).toBe(true)
  })
}

it("ticks only the note whose layer uses the theme color that changed, until the color goes back", async () => {
  const { remote } = await noteBoth({ say: async () => true })
  await agentSetsColor(remote, "accent2", testTheme.colors.accent3)
  await vi.waitFor(() => expect(has("See 1 change")).toBe(true))
  await agentSetsColor(remote, "accent1", testTheme.colors.accent3)
  await vi.waitFor(() => expect(has("See 2 changes")).toBe(true))
  await agentSetsColor(remote, "accent1", testTheme.colors.accent1)
  await vi.waitFor(() => expect(has("See 1 change")).toBe(true))
})

const box = { x: 0, y: 0, w: 500, h: 300, rotation: 0, flipH: false, flipV: false }
const greeting = { chars: "Hi", paras: [{}], style: "body", resize: "fixed", alignV: "top" } as const
const rect = { box, geometry: { kind: "preset", name: "rect" } } as const
const hidden = { kind: "solid", color: { var: "accent1" }, visible: false } as const
const own = { end: 2, font: "Inter", color: testTheme.colors.accent4 } as const
const unseen = { ...rect, hidden: true, fills: [{ ...hidden, visible: true }] } as const
const looks = {
  plain: { type: "shape", props: { ...rect, text: { ...greeting, spans: [] } } },
  colored: { type: "shape", props: { ...rect, text: { ...greeting, spans: [{ end: 2, color: { var: "link" } }] } } },
  soft: { type: "shape", props: { ...rect, effects: "soft" } },
  hidden: { type: "shape", props: { ...rect, fills: [hidden] } },
  bullets: { type: "shape", props: { ...rect, text: { ...greeting, paras: [{ list: "bullet" }], spans: [own] } } },
  own: { type: "shape", props: { ...rect, text: { ...greeting, spans: [own] } } },
  empty: { type: "shape", props: { ...rect, text: { ...greeting, chars: "", spans: [] } } },
  gap: {
    type: "shape",
    props: { ...rect, text: { ...greeting, chars: "A\n", paras: [{}, {}], spans: [{ ...own, size: 20 }] } },
  },
  group: { type: "frame", props: { box }, children: [{ type: "shape", props: unseen }] },
  line: { type: "shape", props: { ...rect, strokes: [{ ...hidden, visible: true }] } },
} as const
type Look = keyof typeof looks

const { colors, fonts, effectStyles, textStyles } = testTheme
const big = { ...textStyles.body, size: 90 }
it.each<{ readonly change: string; readonly theme: doom.Theme; readonly ticks: readonly Look[] }>([
  {
    change: "text color",
    theme: { ...testTheme, colors: { ...colors, text: colors.accent3 } },
    ticks: ["plain", "soft", "bullets"],
  },
  { change: "link color", theme: { ...testTheme, colors: { ...colors, link: colors.accent3 } }, ticks: ["colored"] },
  { change: "accent color", theme: { ...testTheme, colors: { ...colors, accent1: colors.accent3 } }, ticks: ["line"] },
  {
    change: "body font",
    theme: { ...testTheme, fonts: { ...fonts, body: "Lora" } },
    ticks: ["plain", "colored", "bullets"],
  },
  {
    change: "body size",
    theme: { ...testTheme, textStyles: { ...textStyles, body: big } },
    ticks: ["plain", "colored", "bullets", "own", "gap"],
  },
  { change: "shadow", theme: { ...testTheme, effectStyles: { ...effectStyles, soft: [] } }, ticks: ["soft"] },
])("ticks the layers a new $change in the theme repaints", ({ theme, ticks }) => {
  const deck = doom.doomFromTree({ theme: testTheme, slides: [{ children: Object.values(looks) }] })
  const root = doom.deckNode(deck.doom)!
  const now = { ...deck.doom, nodes: new Map(deck.doom.nodes).set(root.id, { ...root, theme }) }
  const layers = doom.childrenOf(deck.doom, deck.slides[0]!)
  const ticked = Object.keys(looks).filter((_, index) => changed({ sent: deck.doom, layers: [layers[index]!.id] }, now))
  expect(ticked).toEqual(ticks)
})

it("shows the slide as it was only while the person holds the button", async () => {
  await openChanged()
  expect(has("See 1 change")).toBe(false)
  const hold = async (type: string, key: string, timeStamp: number) =>
    act(async () =>
      button("See before").dispatchEvent(at(new browser.KeyboardEvent(type, { key, bubbles: true }), timeStamp)),
    )
  expect(before()).toBeNull()
  await hold("keydown", " ", 1000)
  expect(before()).not.toBeNull()
  const [now, then] = ["[data-view-slide]", ".deck-view-before"].map(
    (each) => host.querySelector<HTMLElement>(`${each} [data-node]`)!.style.width,
  )
  expect(then).toBe("500px")
  expect(now).toBe("700px")
  await hold("keyup", " ", 2000)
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
  expect(has("See before")).toBe(true)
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
  await vi.waitFor(() => expect(has("See before")).toBe(true))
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
