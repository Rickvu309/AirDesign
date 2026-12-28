import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { openFilm } from "./testing/open-film.js"

const at = (x: number, y: number, w: number, h: number) => `box: ${JSON.stringify({ x, y, w, h })}`
const shape = 'kind: "shape", shape: "rect"'
const stage = `const shot = insert({ kind: "shot", name: "Tasks", beats: 16 })
  const list = insert({ parent: shot, kind: "frame", name: "List", ${at(400, 200, 800, 600)} })
  const [a, b, c] = [40, 160, 280].map((y) => insert({ parent: list, ${shape}, box: { x: 40, y, w: 720, h: 100 } }))
  const send = insert({ parent: shot, ${shape}, name: "Send", ${at(1400, 800, 200, 60)} })
  const hand = insert({ parent: shot, ${shape}, name: "Hand", ${at(1700, 950, 40, 40)} })
`

async function acted(script: string) {
  const { landed, fold } = await openFilm()
  const { result } = await landed(`${stage}${script}`)
  const moves = (id: string) => doom.propOf(fold().nodes.get(id as doom.NodeId), "motion")?.moves ?? []
  return { result, moves, fold, landed }
}

it("presses beside the words, dips under the hand, and lets the answer wait for it", async () => {
  const { result, moves } = await acted(`
    const pressed = act({ do: "press", target: send, pointer: hand, at: 2 })
    animate({ target: list, after: pressed, from: { opacity: 0 } })
    ;({ pressed, list, send, hand, problems: get().problems })`)
  const { pressed, list, send, hand, problems } = result
  const [comes, dips] = moves(hand)
  expect(problems).toEqual([])
  expect(comes).toMatchObject({ at: 2, feel: "soft", pivot: [0, 0], to: { on: send, x: 84 } })
  expect(dips).toMatchObject({ with: { layer: hand, move: 1 }, press: true, back: true })
  expect(moves(send)).toMatchObject([{ with: { layer: hand, move: 1 }, to: { scale: 0.955 }, back: true }])
  expect(moves(send)[0]!.plus).toBe(dips!.plus)
  expect(pressed).toMatchObject({ layer: send, move: 1 })
  expect(pressed.moves).toHaveLength(3)
  expect(moves(list)[0]!.after).toEqual({ layer: send, move: 1 })
})

it("takes a whole act out again, and numbers the next one freshly", async () => {
  const { result, moves, fold } = await acted(`
    const first = act({ do: "press", target: send, pointer: hand })
    remove({ targets: first.moves })
    act({ do: "tap", target: send, pointer: hand, at: 3 })
    ;({ send, hand })`)
  expect(moves(result.send)).toHaveLength(1)
  expect(moves(result.hand)).toHaveLength(3)
  expect(doom.slidesOf(fold())).toHaveLength(1)
})

it("drags a row past the ones it passes, and counts a second drag from where the first one left them", async () => {
  const { result, moves } = await acted(`
    const down = act({ do: "drag", target: a, to: c, pointer: hand, at: 1 })
    act({ do: "drag", target: a, to: b, pointer: hand, after: down, plus: 1 })
    ;({ a, b, c, hand })`)
  const { a, b, c, hand } = result
  const lifted = moves(a).filter(({ to }) => to?.y !== undefined)
  expect(lifted.map(({ to }) => to)).toEqual([
    { x: 0, y: 240 },
    { x: 0, y: 0 },
  ])
  expect(moves(b).map(({ to }) => to)).toEqual([{ y: -120 }, { y: 0 }])
  expect(moves(c).map(({ to }) => to)).toEqual([{ y: -120 }, { y: 0 }])
  expect(moves(b)[0]!.plus).toBeLessThan(moves(c)[0]!.plus!)
  const [reaches, , rides] = moves(hand)
  expect(reaches!.to).toEqual({ on: a, x: 279.2, y: 34, lift: 0.03 })
  expect(rides!.to).toEqual({ x: -640.8, y: -406 })
})

it("chooses a layer and drops it on a point of the shot, sideways first, with its selection", async () => {
  const { result, moves } = await acted(`
    act({ do: "drag", target: a, to: [900, 700], selects: send, pointer: hand })
    ;({ a, b, send })`)
  const [, down, across] = moves(result.a)
  expect([down!.to, across!.to]).toEqual([{ y: 410 }, { x: 100 }])
  expect([down!.plus, down!.for]).toEqual([across!.plus, across!.for])
  const [lifts, shows, ...rides] = moves(result.send)
  expect(lifts!.to).toEqual({ lift: 15 })
  expect(shows).toMatchObject({ for: 0, from: { opacity: 0 } })
  expect(rides.slice(0, 2)).toMatchObject([
    { to: down!.to, plus: down!.plus },
    { to: across!.to, plus: across!.plus },
  ])
  expect(moves(result.b)).toEqual([])
})

it("types with a rest after each sentence, and keeps the caret a while", async () => {
  const { result, moves } = await acted(`
    const said = insert({ parent: list, kind: "text", text: "Plan it. Go.", ${at(40, 480, 500, 60)} })
    const hint = insert({ parent: list, kind: "text", text: "Ask", ${at(40, 480, 500, 60)} })
    const typed = act({ do: "type", target: said, hint, at: 1, rate: 10 })
    ;({ said, hint, typed })`)
  const [types, ends] = moves(result.said)
  expect(types).toMatchObject({ at: 1, for: 2.3, feel: "even", caret: true, from: { typed: 0 } })
  expect(types!.to!.typed).toBeLessThan(1)
  expect(ends).toMatchObject({ feel: "cut", for: 1, plus: 2.3, to: { typed: 1 } })
  expect(result.typed).toMatchObject({ layer: result.said, move: 1 })
  expect(moves(result.hint)).toMatchObject([{ to: { opacity: 0 } }])
})

it("opens a menu out of its button, flips a switch, adds a row and scrolls no further than the end", async () => {
  const { result, moves } = await acted(`
    act({ do: "open", target: list, from: send, at: 1 })
    act({ do: "close", target: list, at: 9 })
    act({ do: "add", target: b, holder: list, at: 3 })
    const track = insert({ parent: shot, kind: "frame", ${at(100, 100, 80, 40)} })
    const knob = insert({ parent: track, ${shape}, ${at(4, 4, 32, 32)} })
    act({ do: "toggle", target: track, fill: "text", at: 4 })
    act({ do: "toggle", target: track, fill: "background", at: 6 })
    const page = insert({ parent: shot, kind: "frame", ${at(100, 200, 200, 300)} })
    const rows = [0, 200, 400].map((y) => insert({ parent: page, ${shape}, box: { x: 0, y, w: 200, h: 100 } }))
    rows.forEach((to, at) => act({ do: "scroll", target: page, to, at }))
    ;({ list, b, c, a, track, knob, page })`)
  const { list, a, b, c, track, knob, page } = result
  expect(moves(list)[0]).toMatchObject({ pivot: [1, 1], from: { scale: 0.92, y: 10 } })
  expect(moves(list)[1]).toMatchObject({ by: "child" })
  expect(moves(list).at(-1)).toMatchObject({ from: { h: 480 }, pin: [0, 0] })
  expect([moves(a), moves(b)[0]!.from, moves(c)[0]!.from]).toEqual([[], { opacity: 0, scale: 0.94 }, { y: -120 }])
  expect(moves(knob).map(({ to }) => to)).toEqual([{ x: 40 }, { x: 0 }])
  expect(moves(track).map(({ to }) => to)).toEqual([{ fill: { var: "text" } }, { fill: { var: "background" } }])
  expect(moves(page).map(({ to }) => to)).toEqual([{ scroll: 0 }, { scroll: 100 }, { scroll: 200 }])
})

it("says which part is missing, and what an act can do", async () => {
  const { run } = await openFilm()
  expect((await run(`${stage}act({ do: "open", target: send })`)).note).toContain("needs from")
  expect((await run(`${stage}act({ do: "fly", target: send })`)).note).toContain("press, tap, drag")
  expect((await run(`${stage}act({ do: "close", target: send, before: hand })`)).note).toContain("before")
  expect((await run(`${stage}act({ do: "type", target: send })`)).note).toContain("text layer")
})

const tos = (all: readonly doom.Move[], name: "x" | "y" | "h" | "opacity") =>
  all.flatMap(({ to }) => (to?.[name] === undefined ? [] : [to[name]]))

it("moves only the rows of the same list, by the height of the row that passes them", async () => {
  const { result, moves } = await acted(`
    const title = insert({ parent: list, kind: "text", text: "Today", box: { x: 40, y: 200, w: 120, h: 30 } })
    const tall = insert({ parent: list, ${shape}, box: { x: 40, y: 400, w: 720, h: 160 } })
    const tabs = [0, 210, 420].map((x) => insert({ parent: shot, ${shape}, box: { x: 100 + x, y: 60, w: 200, h: 50 } }))
    const up = act({ do: "drag", target: tall, to: b, pointer: hand })
    act({ do: "drag", target: tabs[0], to: tabs[2], pointer: hand, after: up })
    ;({ a, b, c, title, tall, tabs })`)
  const { a, b, c, title, tall, tabs } = result
  expect(tos(moves(tall), "y")).toEqual([-240])
  expect([a, b, c, title].map((row) => tos(moves(row), "y"))).toEqual([[], [180], [180], []])
  expect([1, 2].map((at) => tos(moves(tabs[at]), "x"))).toEqual([[-210], [-210]])
  expect(tos(moves(tabs[0]), "x")).toEqual([420])
})

it("adds one row after another, each from where the last one left the list", async () => {
  const { result, moves } = await acted(`
    act({ do: "add", target: c, holder: list, at: 4 })
    act({ do: "add", target: b, holder: list, at: 1 })
    ;({ list, a, b, c })`)
  const { list, a, b, c } = result
  const down = (id: string, name: "y" | "h") => moves(id).map(({ from, to }) => [from?.[name], to?.[name]])
  expect(down(list, "h")).toEqual([
    [undefined, 600],
    [360, 480],
  ])
  expect(down(c, "y")[1]).toEqual([-120, 0])
  expect(moves(a)).toEqual([])
  expect(down(b, "y")).toEqual([[undefined, undefined]])
})

it("fills a list from empty, and leaves alone what moves its words, nudges it or walks it in steps", async () => {
  const { result, moves } = await acted(`
    const note = insert({ parent: list, kind: "text", text: "Two words", box: { x: 40, y: 400, w: 720, h: 40 } })
    act({ do: "answer", target: note, at: 0 })
    animate({ target: b, at: 0, for: 0.2, to: { y: -10 }, back: true })
    animate({ target: c, at: 0, steps: [{ at: 0.2, y: 50 }, { at: 0.4, y: 0 }] })
    act({ do: "add", target: a, holder: list, at: 2 })
    const box = insert({ parent: shot, kind: "frame", ${at(20, 20, 300, 340)} })
    const rows = [0, 120, 240].map((y) => insert({ parent: box, ${shape}, box: { x: 0, y, w: 300, h: 100 } }))
    rows.reduce((after, target) => act({ do: "add", target, holder: box, ...(after ? { after } : { at: 1 }) }), undefined)
    ;({ note, b, c, box, rows })`)
  const { note, b, c, box } = result
  expect(moves(note).map(({ from, to }) => [from?.y, to?.y])).toEqual([
    [6, undefined],
    [-120, 0],
  ])
  expect(moves(b).map(({ from, to }) => [from?.y, to?.y])).toEqual([
    [-120, -130],
    [undefined, 0],
  ])
  expect(moves(c)[0]!.steps!.map(({ y }) => y)).toEqual([-120, -70, -120])
  expect(tos(moves(box), "h")).toEqual([100, 220, 340])
  expect(moves(box)[0]!.from).toEqual({ h: 0 })
})

it("reads a layer as it stands when the hand gets there, not while it still arrives", async () => {
  const { result, moves } = await acted(`
    animate({ target: send, at: 1, for: 0.6, from: { scale: 0 } })
    act({ do: "press", target: send, pointer: hand, at: 1 })
    let last = act({ do: "drag", target: a, to: c, pointer: hand, at: 4 })
    last = act({ do: "drag", target: a, to: b, pointer: hand, after: last })
    act({ do: "tap", target: a, pointer: hand, after: last })
    ;({ a, send })`)
  expect(moves(result.send)[1]!.to).toEqual({ scale: 0.955 })
  const scales = moves(result.a).flatMap(({ to }) => (to?.scale === undefined ? [] : [to.scale]))
  expect(scales).toEqual([1.035, 1, 1.035, 1, 0.965])
})

it("lays a card on top of the zone it is dropped on, and takes along only what is not inside it", async () => {
  const { result, moves } = await acted(`
    const card = insert({ parent: shot, kind: "frame", fill: "text", ${at(60, 60, 300, 100)} })
    const ring = insert({ parent: card, ${shape}, ${at(0, 0, 300, 100)} })
    const zone = insert({ parent: shot, ${shape}, fill: "text", ${at(1300, 460, 400, 200)} })
    act({ do: "drag", target: card, to: zone, selects: ring, pointer: hand })
    act({ do: "drag", target: b, to: [800, 300], over: a, pointer: hand, at: 6 })
    ;({ card, ring, hand, a })`)
  const lifts = (id: string) => moves(id).flatMap(({ to }) => (to?.lift === undefined ? [] : [to.lift]))
  expect(lifts(result.card)).toEqual([15, 0.01])
  expect(lifts(result.hand)).toEqual([0.03, 16, 0.03, 0.03, 16, 0.03])
  expect(moves(result.ring)).toHaveLength(1)
  expect(tos(moves(result.a), "y")).toEqual([120])
})

it("lets a row move inside its list whatever lies over the list, and opens a menu above a dropped card", async () => {
  const { result, moves } = await acted(`
    const cover = insert({ parent: shot, kind: "frame", fill: "text", ${at(300, 100, 1000, 800)} })
    act({ do: "drag", target: a, to: c, pointer: hand })
    const card = insert({ parent: shot, ${shape}, fill: "text", ${at(60, 60, 300, 100)} })
    const zone = insert({ parent: shot, ${shape}, fill: "text", ${at(1300, 460, 400, 200)} })
    const menu = insert({ parent: shot, kind: "frame", fill: "text", ${at(1000, 300, 800, 500)} })
    const dropped = act({ do: "drag", target: card, to: zone, pointer: hand, at: 6 })
    act({ do: "open", target: menu, from: zone, after: dropped, plus: 1 })
    ;({ a, menu })`)
  expect(tos(moves(result.a), "y")).toEqual([240])
  expect(moves(result.menu)[0]!.to).toEqual({ lift: 0.02 })
})

it("ends when two layers meet each other again and again", async () => {
  const { result } = await acted(`
    for (let turn = 0; turn < 12; turn += 1) {
      animate({ target: a, at: turn / 4, to: { on: b } })
      animate({ target: b, at: turn / 4, to: { on: a } })
    }
    const rows = [a, b, c, send, hand]
    for (let turn = 0; turn < 90; turn += 1)
      animate({ target: rows[turn % 5], after: rows[(turn + 1) % 5], for: 0.1, to: { opacity: 1 } })
    act({ do: "press", target: a, pointer: hand, at: 9 })`)
  expect(result).toMatchObject({ move: 31 })
})

it("keeps a pointer true to its goal inside a frame that is scrolled, moved and made smaller", async () => {
  const { result, moves } = await acted(`
    animate({ target: list, at: 0, for: 1, to: { x: 100, scroll: 60, scale: 0.5 } })
    act({ do: "drag", target: a, to: [900, 600], pointer: hand, at: 2 })
    ;({ a, hand })`)
  expect(tos(moves(result.a), "x")).toEqual([0])
  expect(tos(moves(result.a), "y")).toEqual([470])
})

it("keeps a finger out of sight until its first tap, and one that was there in sight", async () => {
  const first = async (before: string) => {
    const { result, moves } = await acted(`
      ${before}
      act({ do: "tap", target: send, pointer: hand, at: 3.8 })
      act({ do: "tap", target: a, pointer: hand, at: 6 })
      ;({ hand })`)
    return moves(result.hand).flatMap(({ from, for: long }) => (long === 0 ? [from?.opacity] : []))
  }
  expect(await first("")).toEqual([0, undefined])
  expect(await first("animate({ target: hand, show: 5 })")).toEqual([0, 0, undefined])
  expect(await first("animate({ target: hand, at: 1, to: { x: 20 } })")).toEqual([undefined, undefined])
  expect(await first('update({ target: shot, join: "match" })')).toEqual([undefined, undefined])
})

it("shows a pointer again after a tap hid it", async () => {
  const { result, moves } = await acted(`
    const tapped = act({ do: "tap", target: send, pointer: hand })
    act({ do: "press", target: a, pointer: hand, after: tapped, plus: 1 })
    ;({ hand })`)
  expect(tos(moves(result.hand), "opacity")).toEqual([0, 1, 0, 1])
  const early = await acted(`
    const tapped = act({ do: "tap", target: send, pointer: hand, at: 1 })
    act({ do: "press", target: a, pointer: hand, after: tapped, plus: -0.1 })
    ;({ hand })`)
  const wake = early.moves(early.result.hand)[4]!
  expect(wake).toMatchObject({ plus: 0.1, to: { opacity: 1 } })
})

it("rests at the end of a sentence, not inside a price or an address", async () => {
  const { result, moves } = await acted(`
    const said = ["$4.50 at acme.com", "Yes. No", "好。走"].map((text) =>
      insert({ parent: list, kind: "text", text, ${at(40, 480, 500, 60)} }))
    said.forEach((target) => act({ do: "type", target, rate: 10 }))
    said`)
  expect(result.map((id: string) => moves(id)[0]!.for)).toEqual([1.7, 1.8, 1.4])
})

it("refuses what no hand could do, and names the way out", async () => {
  const { run } = await openFilm()
  const note = async (script: string) => (await run(`${stage}${script}`)).note
  expect(await note(`act({ do: "press", target: hand, pointer: hand })`)).toContain("is the target")
  expect(await note(`act({ do: "drag", target: a, to: b, carry: hand, pointer: hand })`)).toContain("is the pointer")
  expect(await note(`act({ do: "scroll", target: list, to: send })`)).toContain("inside")
  expect(await note(`act({ do: "add", target: a, holder: b })`)).toContain("no taller")
  expect(await note(`act({ do: "answer", target: a })`)).toContain("text layer")
  expect(
    await note(`act({ do: "drag", target: list, to: send, pointer: hand })
    const front = insert({ parent: shot, kind: "frame", fill: "text", ${at(0, 0, 300, 300)} })
    const slot = insert({ parent: front, ${shape}, ${at(0, 0, 100, 100)} })
    act({ do: "drag", target: a, to: slot, pointer: hand })`),
  ).toContain("would lie behind")
})

it("presses, taps and drags without a pointer layer, and says that no hand is shown", async () => {
  const { result, moves } = await acted(`
    const tapped = act({ do: "tap", target: send, at: 1 })
    const pressed = act({ do: "press", target: b, at: 2, selects: list })
    const dragged = act({ do: "drag", target: a, to: c, at: 4 })
    ;({ a, b, c, list, send, tapped, pressed, dragged })`)
  const { a, b, c, list, send, tapped, pressed, dragged } = result
  expect(moves(send)).toEqual([
    { id: 1, at: 1, for: 0.1, feel: "snappy", back: true, press: "own", to: { scale: 0.965 } },
  ])
  expect(moves(b)[0]).toMatchObject({ at: 2, press: "own", back: true, to: { scale: 0.955 } })
  expect(moves(list)).toMatchObject([{ with: { layer: b, move: 1 }, plus: 0.1, from: { opacity: 0 } }])
  expect(moves(a)[0]).toMatchObject({ at: 4, press: "own", to: { scale: 1.035, lift: 15 } })
  expect(moves(a)[1]!.to).toEqual({ x: 0, y: 240 })
  expect(moves(c)[0]!.to).toEqual({ y: -120 })
  for (const { note } of [tapped, pressed, dragged]) expect(note).toContain("without a hand")
  const handed = await acted(`act({ do: "tap", target: send, pointer: hand })`)
  expect(handed.result).not.toHaveProperty("note")
})
