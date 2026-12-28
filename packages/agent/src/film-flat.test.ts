import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { openFilm, photo } from "./testing/open-film.js"

const box = (x: number, y: number, w: number, h: number) =>
  `kind: "shape", shape: "rect", box: ${JSON.stringify({ x, y, w, h })}`
const shot = `const shot = insert({ kind: "shot", name: "Ask", beats: 8 })
  const card = insert({ parent: shot, kind: "frame", box: { x: 400, y: 300, w: 800, h: 400 } })
  const send = insert({ parent: card, ${box(600, 300, 100, 40)} })
  const hand = insert({ parent: shot, ${box(1500, 900, 40, 40)} })
`
const next = `const next = insert({ kind: "shot", name: "Plan", beats: 6 })
  const plan = insert({ parent: next, ${box(200, 200, 900, 600)} })
  const list = insert({ parent: next, ${box(1200, 200, 300, 600)} })
`
const movesOf = (view: doom.Doom, id: string) => doom.propOf(view.nodes.get(id as doom.NodeId), "motion")?.moves

it("keeps the idea of a shot, and answers with its first beat and no word on its layout", async () => {
  const { landed } = await openFilm()
  const { result, note } = await landed(`${shot}${next}update({ target: shot, idea: "Someone asks" })
    ;({ all: get().shots, read: get({ target: shot, limit: 200 }) })`)
  expect(result.all).toMatchObject([
    { idea: "Someone asks", first: 0 },
    { first: 8, starts: 4 },
  ])
  expect(result.read.problems).toEqual([])
  expect(result.read).not.toHaveProperty("measured")
  expect(String(note)).not.toContain("Layout")
})

it("takes layers in the empty shot of a new film, and what a shot of layers takes", async () => {
  for (const script of [
    `insert({ parent: empty, kind: "text", text: "Hello" })`,
    `draw({ parent: empty, box: { x: 0, y: 0, w: 100, h: 100 }, viewBox: [0, 0, 100, 100], paths: [{ d: "M0 0H90V90Z" }] })`,
    `update({ target: empty, beats: 6 })`,
  ]) {
    const { landed } = await openFilm()
    const { result } = await landed(`const empty = get().shots[0].id
      ${script}
      get().shots`)
    expect(result, script).toMatchObject([{ beats: script.startsWith("update") ? 6 : 8 }])
  }
  const { landed } = await openFilm()
  const { result } = await landed(`update({ target: get().shots[0].id, name: "Opening" })
    insert({ kind: "shot", beats: 4 })
    get().shots`)
  expect(result).toMatchObject([{ name: "Opening", beats: 4 }])
})

it("keeps the moves of a layer that is replaced, and of those tied to it", async () => {
  const { landed, fold } = await openFilm()
  const { result } = await landed(`${shot}${next}
    const there = animate({ target: hand, at: 1, to: { on: send } })
    animate({ target: send, after: there, to: { scale: 0.9 } })
    animate({ target: card, after: send, to: { x: 4 } })
    camera({ shot, moves: [{ at: 1, see: send }] })
    same({ from: send, to: plan })
    const round = replace({ target: send, kind: "shape", shape: "ellipse" })
    ;({ round, hand, card, plan, camera: get({ target: shot }).camera, problems: get().problems })`)
  const { round, hand, card, plan, camera, problems } = result
  expect(problems).toEqual([])
  expect(camera).toEqual([{ at: 1, see: round }])
  expect(movesOf(fold(), round)).toEqual([{ id: 1, after: { layer: hand, move: 1 }, to: { scale: 0.9 } }])
  expect(movesOf(fold(), hand)?.[0]?.to).toEqual({ on: round })
  expect(movesOf(fold(), card)?.[0]?.after).toEqual({ layer: round, move: 1 })
  expect(movesOf(fold(), plan)?.[0]?.from).toEqual({ as: round })
})

it("tells which moves lost what they name, and never gives their number to another move", async () => {
  const { landed } = await openFilm()
  const { result } = await landed(`${shot}
    const first = animate({ target: hand, at: 1, to: { x: 1 } })
    const second = animate({ target: hand, at: 2, to: { x: 2 } })
    animate({ target: send, after: second, to: { scale: 2 } })
    const shot2card = insert({ parent: shot, ${box(0, 0, 40, 40)} })
    remove({ target: second })
    const third = animate({ target: hand, at: 7, to: { x: 3 } })
    const wait = animate({ target: shot2card, at: 1, to: { x: 1 } })
    animate({ target: wait, after: animate({ target: shot2card, after: wait, to: { y: 1 } }) })
    ;({ first, third, hand, notes: get().problems.map(({ code, note }) => [code, note]) })`)
  expect(result.third.move).toBe(3)
  expect(result.notes).toEqual([
    ["move-lost", expect.stringContaining("waits for a move that this shot does not show")],
    ["move-lost", expect.stringContaining("waits for itself")],
    ["move-lost", expect.stringContaining("waits for itself")],
  ])
  const { result: later } = await landed(`const shot = get().shots[0].id
    const { children: [card, hand] } = get({ target: shot })
    animate({ target: card, at: 3, to: { on: hand } })
    camera({ shot, moves: [{ at: 0, see: hand }] })
    const told = () => get({ target: shot }).problems.map(({ note }) => note).join(" ")
    update({ target: hand, hidden: true })
    const hidden = told()
    remove({ target: hand })
    ;({ hidden, gone: told() })`)
  expect(later.gone).toContain("goes to or comes from a layer that is gone")
  expect(later.gone).toContain("The camera looks at a layer that is gone")
  expect(later.hidden).toBe(later.gone)
})

it("sends a layer to a point of the shot from inside a turned frame", async () => {
  const { landed } = await openFilm()
  const { result } = await landed(`const shot = insert({ kind: "shot", beats: 8 })
    const rot = insert({ parent: shot, kind: "frame", rotation: 90, box: { x: 400, y: 300, w: 800, h: 400 } })
    const dot = insert({ parent: rot, ${box(0, 0, 100, 40)} })
    animate({ target: dot, at: 1, to: { place: [960, 540] } })
    animate({ target: dot, at: 3, to: { place: [960, 540], x: 10 } })
    camera({ shot, moves: [{ at: 0, see: [dot], fill: 1 }, { at: 2, see: [rot], fill: 1 }] })
    ;({ dot, rot, read: get({ target: shot }) })`)
  const [plain, beside] = result.read.moves[result.dot].moves
  expect(plain.to).toEqual({ x: 390, y: 20 })
  expect(beside.to).toEqual({ x: 390, y: 10 })
  expect(result.read.camera).toEqual([
    { at: 0, see: result.dot, fill: 1 },
    { at: 2, see: result.rot, fill: 1 },
  ])
})

it("carries several layers over, one after another, and keeps the other moves of each", async () => {
  const { landed, fold } = await openFilm()
  const { result } = await landed(`${shot}${next}
    const opens = animate({ target: plan, at: 3, from: { as: list } })
    const [one, two] = same({ from: [send, hand], to: [plan, list], at: 0.5, every: 0.25, for: 2 })
    animate({ target: list, after: one, to: { opacity: 0 } })
    const again = same({ from: send, to: plan, feel: "heavy" })
    ;({ plan, list, opens, one, two, again })`)
  const { plan, list, opens, one, again } = result
  expect(again).toEqual(one)
  expect(movesOf(fold(), plan)).toMatchObject([
    { id: one.move, at: 0, feel: "heavy" },
    { id: opens.move, at: 3, from: { as: list } },
  ])
  expect(movesOf(fold(), list)).toMatchObject([{ at: 0.75, for: 2 }, { after: { layer: plan, move: one.move } }])
})

it("shifts what starts at beat 0 without saying so, and leaves what comes over from the shot before", async () => {
  const { landed, fold } = await openFilm()
  const { result } = await landed(`${shot}${next}
    same({ from: hand, to: plan })
    animate({ target: list, from: { opacity: 0 } })
    animate({ target: list, plus: 1, to: { x: 4 } })
    shift({ shot: next, by: 2 })
    ;({ plan, list })`)
  expect(movesOf(fold(), result.plan)).toMatchObject([{ at: 0 }])
  expect(movesOf(fold(), result.list)).toMatchObject([{ at: 2 }, { at: 3 }])
  expect(movesOf(fold(), result.list)?.[1]).not.toHaveProperty("plus")
})

it("changes a move from one kind to another, and takes a field out with null", async () => {
  const { landed, fold } = await openFilm()
  const { result } = await landed(`${shot}
    const move = animate({ targets: [send, send], at: 1, to: { x: 4 }, back: true, by: "child", every: 0.1 })
    animate({ target: move, steps: [{ at: 0, x: 0 }, { at: 1, x: 9 }], by: null, every: null, depth: 2 })
    ;({ send, move })`)
  expect(result.move).toEqual({ layer: result.send, move: 1 })
  expect(movesOf(fold(), result.send)).toEqual([
    {
      id: 1,
      at: 1,
      steps: [
        { at: 0, x: 0 },
        { at: 1, x: 9 },
      ],
    },
  ])
  await landed(`animate({ target: ${JSON.stringify(result.move)}, to: { x: 2 }, depth: null })`)
  expect(doom.propOf(fold().nodes.get(result.send), "motion")).toEqual({ moves: [{ id: 1, at: 1, to: { x: 2 } }] })
})

it("tells at once when an edit in one shot breaks a move in the next", async () => {
  const { landed } = await openFilm()
  const { result } = await landed(`${shot}${next}same({ from: hand, to: plan })
    ;({ hand })`)
  const { problems } = await landed(`remove({ target: "${result.hand}" })`)
  expect(problems).toMatchObject([{ code: "move-lost" }])
})

it("takes a number, words and a camera the way an agent says them", async () => {
  const { landed, run, fold } = await openFilm()
  const tint = doom.resolveColor({ var: "accent1" }, doom.deckOf(fold()).theme)
  const { result } = await landed(`${shot}
    const sum = insert({ parent: shot, kind: "text", text: "1", size: 60, box: { x: 200, y: 800, w: 600, h: 80 } })
    animate({ target: sum, to: { count: "1,904" } })
    animate({ target: sum, to: { count: "−1.204.500,5 đ" } })
    animate({ target: sum, part: "**two** sheets", to: { text: "**2 sheets**" } })
    camera({ shot, moves: [{ at: 1, see: send }, { at: 4, see: shot, fill: 0.9, feel: "guided" }] })
    const { box } = get({ target: send })
    const glass = insert({ parent: card, kind: "shape", shape: "rect", fill: "${tint}80", box: { ...box, rotation: 10 } })
    ;({ shot, sum, glass, looks: get({ target: shot }).camera })`)
  expect(movesOf(fold(), result.sum)).toMatchObject([
    { to: { count: 1904 } },
    { to: { count: -1204500.5 } },
    { part: { words: "two sheets" }, to: { text: "2 sheets" } },
  ])
  expect(result.looks[1]).toEqual({ at: 4, x: 960, y: 540, w: 1920, feel: "guided" })
  const glass = fold().nodes.get(result.glass)
  expect(doom.propOf(glass, "fills")).toMatchObject([{ kind: "solid", opacity: 0.502 }])
  expect(doom.propOf(glass, "box")).toMatchObject({ rotation: 10 })
  const refused = async (count: string) =>
    String((await run(`animate({ target: "${result.sum}", to: { count: "${count}" } })`)).note)
  expect(await refused("many")).toContain("a time such as")
  expect(await refused("0x1F")).toContain("a time such as")
  expect(await refused("1.204")).toContain("two ways")
  expect(await refused("6:28")).toContain("shows no time")
  await landed(
    `update({ target: "${result.sum}", text: "7:00" }); animate({ target: "${result.sum}", to: { count: "6:28" } })`,
  )
  expect(movesOf(fold(), result.sum)?.at(-1)).toMatchObject({ to: { count: 388 } })
})

it("shifts a layer that comes over later than the join", async () => {
  const { landed, fold } = await openFilm()
  const { result } = await landed(`${shot}${next}same({ from: hand, to: plan, at: 3 })
    shift({ shot: next, from: 2, by: 1 })
    plan`)
  expect(movesOf(fold(), result)).toMatchObject([{ at: 4 }])
})

it("removes moves and layers in one call", async () => {
  const { landed, fold } = await openFilm()
  const { result } = await landed(`${shot}
    const move = animate({ target: send, at: 1, to: { x: 4 } })
    remove({ targets: [move, hand] })
    ;({ send, hand, there: get({ target: shot }).children })`)
  expect(result.there).not.toContain(result.hand)
  expect(movesOf(fold(), result.send)).toBeUndefined()
})

it("keeps the sounds of a shot, beside its moves and in time with them", async () => {
  const { landed, fold } = await openFilm()
  const { result } = await landed(`${shot}
    const flies = animate({ target: hand, at: 1, to: { x: 40 }, sound: { loud: 0.5 } })
    update({ target: shot, bed: 0.4, sounds: [{ play: "breath", at: 2 }, { play: "glass", after: hand, plus: 0.5 }] })
    camera({ shot, moves: [{ at: 3, see: send, sound: "none" }] })
    shift({ shot, by: 1 })
    ;({ shot, hand, read: get({ target: shot }) })`)
  expect(movesOf(fold(), result.hand)).toMatchObject([{ at: 2, sound: { loud: 0.5 } }])
  expect(result.read).toMatchObject({
    bed: 0.4,
    camera: [{ at: 4, sound: "none" }],
    sounds: [
      { play: "breath", at: 3 },
      { play: "glass", after: { layer: result.hand, move: 1 }, plus: 0.5 },
    ],
  })
  const { result: bare } = await landed(`update({ target: "${result.shot}", bed: null, sounds: null })
    get({ target: "${result.shot}" })`)
  expect([bare.bed, bare.sounds]).toEqual([undefined, undefined])
})

it("says when an extra sound follows a move that is gone, and gives its number to no other move", async () => {
  const { landed } = await openFilm()
  const { result } = await landed(`${shot}
    const flies = animate({ target: hand, at: 1, to: { x: 40 } })
    update({ target: shot, sounds: [{ play: "glass", after: flies }, { play: "hit", at: 1, plus: 2 }] })
    remove({ target: flies })
    const next = animate({ target: hand, at: 6, to: { x: 80 } })
    shift({ shot, from: 2, by: 2 })
    ;({ next, sounds: get({ target: shot }).sounds, problems: get().problems })`)
  expect(result.next.move).toBe(2)
  expect(result.sounds[1]).toEqual({ play: "hit", at: 5 })
  expect(JSON.stringify(result.problems)).toContain("sounds.0 follows a move that this shot does not show")
  const { result: unseen } = await landed(`update({ target: "${String(result.next.layer)}", hidden: true })
    update({ target: get().shots[0].id, sounds: [{ play: "hit", after: ${JSON.stringify(result.next)} }] })
    get().problems`)
  expect(JSON.stringify(unseen)).toContain("sounds.0 follows a move that this shot does not show")
})

it("refuses what can't be, in the words that were sent", async () => {
  const { landed, run } = await openFilm()
  const { result } = await landed(`${photo}const old = insert({ kind: "shot", photo })
    ${shot}${next}const held = animate({ target: send, at: 1, to: { x: 1 } })
    ;({ old, shot, send, hand, next, plan, held })`)
  const names = `const { old, shot, send, hand, next, plan, held } = ${JSON.stringify(result)}\n`
  for (const [script, says] of [
    [`animate({ target: hand, after: { layer: send, move: 99 }, to: { x: 1 } })`, "has no move 99"],
    [`animate({ target: held, after: held })`, "can't wait for itself"],
    [`animate({ target: hand, with: shot, to: { x: 1 } })`, "field with. Give a layer of the same shot."],
    [`animate({ target: hand, at: 1, to: { on: plan } })`, "field to.on. Give a layer of the same shot."],
    [`camera({ shot, moves: [{ at: 0, see: plan }] })`, "field moves.0.see. Give a layer of the same shot."],
    [`camera({ shot, moves: [{ at: 0, see: [send], fill: 0 }] })`, "field moves.0.fill."],
    [`animate({ target: hand, at: 1, to: { text: 5 } })`, "field to.text. Give the words"],
    [
      `animate({ target: hand, at: 1, steps: [{ x: 1 }, { at: 1, x: 2 }] })`,
      "field steps. Give 2 to 64 steps, each with at",
    ],
    [`animate({ target: hand, at: 1, steps: [{ at: 0, x: 1 }, { at: 1, feel: "no" }] })`, "field steps.1.feel."],
    [`animate({ target: hand, at: 1, to: { x: 1 }, sound: "nope" })`, "field sound. Give one of none, hit"],
    [`animate({ target: hand, show: false })`, "field show. Give the beat"],
    [`update({ target: shot, sound: "nope" })`, "field sound. Give one of"],
    [`animate({ target: hand, at: 1, to: { x: 1 }, sound: { play: "nope" } })`, "field sound. Give one of none, hit"],
    [`animate({ target: hand, at: 1, to: { x: 1 }, sound: { loud: 5 } })`, "{ play, loud, plus }"],
    [`camera({ shot, moves: [{ at: 0, see: send, sound: "nope" }] })`, "field sound. Give one of"],
    [`update({ target: shot, sounds: "hit" })`, "field sounds. Give a list"],
    [`update({ target: shot, sounds: [{ at: 1 }] })`, "field sounds.0.play. Say which"],
    [`update({ target: shot, sounds: [{ play: "hit" }] })`, "field sounds.0.at. Say once when it plays"],
    [`update({ target: shot, sounds: [{ play: "none", at: 1 }] })`, "field sounds.0.play. Give one of"],
    [`update({ target: shot, sounds: [{ play: "hit", at: 1, loud: 9 }] })`, "field sounds.0.loud. Give a number"],
    [`animate({ target: hand, at: 1, to: { x: 1 }, sound: null })`, "field sound. Give one of none, hit"],
    [`camera({ shot, moves: [{ at: 0, see: send, sound: null }] })`, "field sound. Give one of"],
    [`update({ target: shot, beats: null })`, "field beats."],
    [`update({ target: shot, sounds: [{ play: "hit", after: hand }] })`, "has no move"],
    [`insert({ kind: "shot", sounds: [{ play: "hit", after: held }] })`, "has no layers yet"],
    [`update({ target: shot, bed: 3 })`, "field bed. Give how loud"],
    [`update({ target: shot, join: { side: "left" } })`, "field join.how. Say how"],
    [`update({ target: shot, ground: "beige" })`, "field ground."],
    [`update({ target: shot, ground: null })`, "field ground."],
    [`insert({ parent: shot, above: send, kind: "text", text: "Hi" })`, "field parent."],
    [`shift({ shot, by: "later" })`, "field by."],
    [`shift({ shot, by: 300 })`, "field by. A shot lasts at most 256"],
    [`same({ from: [send, hand], to: plan })`, "as many layers each"],
    [`move({ targets: [hand], parent: old })`, "is a shot of a photo"],
    [`insert({ kind: "shot", photo: get().photos[0].id, join: "fade" })`, "takes no join"],
    [`remove({ target: { layer: send, move: 7 } })`, "has no move 7"],
  ] as const) {
    const { ok, note } = await run(`${names}${script}`)
    expect({ ok, says: String(note).includes(says) }, `${script}: ${String(note)}`).toEqual({ ok: false, says: true })
  }
  const caught = await landed(`${names}try { insert({ kind: "shot", name: "A", beats: 4, ground: "beige" }) } catch {}
    try { shift({ shot: next, by: 300 }) } catch {}
    get().shots.length`)
  expect(caught.result).toBe(3)
})

it("splits a screenshot in a shot into layers, which keep its moves and stay in the camera's sight", async () => {
  const { landed, run } = await openFilm()
  const { result } = await landed(`const shot = insert({ kind: "shot", name: "Ask", beats: 8 })
    const screen = insert({ parent: shot, kind: "picture", name: "Orders", fill: { image: "brand:stripe.com" }, box: { x: 200, y: 100, w: 1200, h: 800 } })
    animate({ target: screen, at: 1, to: { x: 40 } })
    camera({ shot, moves: [{ at: 1, see: screen }] })
    const { id, layers } = split({ target: screen, words: ["Orders today"] })
    const button = layers[0].split(" ")[0]
    animate({ target: button, at: 2, to: { scale: 0.96 } })
    ;({ id, button, read: get({ target: shot }), problems: get().problems })`)
  const { id, button, read, problems } = result
  expect(problems).toEqual([])
  expect(read.camera).toEqual([{ at: 1, see: id }])
  expect(read.moves).toMatchObject({
    [id]: { moves: [{ to: { x: 40 } }] },
    [button]: { moves: [{ to: { scale: 0.96 } }] },
  })
  const { result: held } = await landed(photo + "photo")
  expect(await run(`split({ target: "${held}" })`)).toMatchObject({ ok: false })
})

it("puts a shot before another, and turns a layer by either word", async () => {
  const { landed, fold } = await openFilm()
  const { result } = await landed(`${shot}${next}
    insert({ kind: "shot", name: "First", before: shot })
    const last = insert({ kind: "shot", name: "Last" })
    move({ target: last, before: next })
    update({ target: hand, rotate: 8 })
    insert({ parent: next, ${box(0, 0, 50, 50)}, name: "Turned", rotate: 5 })
    animate({ target: hand, to: { rotation: 20, color: "#ff0000" } })
    ;({ names: get().shots.map(({ name }) => name), hand })`)
  expect(result.names).toEqual(["First", "Ask", "Last", "Plan"])
  expect(doom.propOf(fold().nodes.get(result.hand), "box")?.rotation).toBe(8)
  expect([...fold().nodes.values()].find((node) => doom.propOf(node, "name") === "Turned")).toMatchObject({
    box: { rotation: 5 },
  })
  expect(movesOf(fold(), result.hand)).toMatchObject([{ to: { rotate: 20, fill: "#ff0000" } }])
  const { run } = await openFilm()
  const { note } = await run(`${shot}insert({ kind: "shot", before: card })`)
  expect(String(note)).toContain("Name the shot that this one goes before")
})

it("lets words that change roll by themselves, and says so when a parting was asked for", async () => {
  const { landed, fold } = await openFilm()
  const { result, swapped } = await landed(`${shot}
    const line = insert({ parent: shot, kind: "text", text: "Open", box: { x: 0, y: 0, w: 300, h: 80 } })
    animate({ target: line, at: 1, by: "letter", every: 0.1, to: { text: "Closed" } })
    ;({ line })`)
  expect(movesOf(fold(), result.line)).toMatchObject([{ at: 1, to: { text: "Closed" } }])
  expect(movesOf(fold(), result.line)?.[0]).not.toHaveProperty("by")
  expect(swapped.join(" ")).toContain("so by was left out")
})
