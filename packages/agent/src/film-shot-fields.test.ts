import type { FilmShot } from "@airdesign/doom"
import { expect, it } from "vitest"
import { type Photos, shotFrom } from "./film-shot-fields.js"
import { brandHex } from "./testing/deck-values-art.js"
import { openFilm, photo } from "./testing/open-film.js"

const photos: Photos = new Map([
  ["kite", { name: "Kite", from: { media: "a".repeat(64) }, thick: 0.3, colors: [brandHex] }],
])
const wrong = (field: string, note: string): never => {
  throw new Error(`${field}: ${note}`)
}
const { shot: plain } = shotFrom({ photo: "kite", beats: 8 }, undefined, photos, wrong)
const held: FilmShot = { ...plain, freeze: 2, thaw: 4 }

it.each([
  { asked: { sound: "rise" }, stops: { freeze: 2, thaw: 4 } },
  { asked: { freeze: 3 }, stops: { freeze: 3, thaw: 4 } },
  { asked: { freeze: 5 }, stops: { freeze: 5 } },
  { asked: { beats: 3 }, stops: { freeze: 2 } },
  { asked: { freeze: null }, stops: {} },
])("keeps a pause only while it still ends inside the shot, after $asked", ({ asked, stops }) => {
  const { freeze, thaw } = shotFrom(asked, held, photos, wrong).shot
  expect({ freeze, thaw }).toEqual({ freeze: undefined, thaw: undefined, ...stops })
})

it("changes only what an update names, and removes an actor told to be null", async () => {
  const { landed } = await openFilm()
  const { result: before } = await landed(`${photo}
    const shot = insert({ kind: "shot", photo, actors: [{ size: 1.5 }, { x: 2 }], words: { text: "KITE", size: 0.6 }, freeze: 3 })
    get({ target: shot })`)
  const { result: after } = await landed(`
    update({ target: "${before.id}", camera: { to: { az: 10 } }, actors: [{ move: "hop" }, null], freeze: null })
    get({ target: "${before.id}" })`)
  expect(after).toMatchObject({
    words: before.words,
    ground: before.ground,
    actors: [{ size: 1.5, move: { how: "hop" } }],
    camera: { from: before.camera.from, to: { ...before.camera.to, az: 10 } },
  })
  expect(after.actors).toHaveLength(1)
  expect(after).not.toHaveProperty("freeze")
})

it("takes null for a sound, a move and copies, and keeps the rest of a camera path", async () => {
  const { landed } = await openFilm()
  const { result } = await landed(`${photo}
    const shot = insert({ kind: "shot", photo, sound: "hit", camera: { from: { far: 5 }, to: { az: 9, far: 7, y: 0.4 } },
      actors: [{ move: "hop", sound: "hit", clone: { how: "rows", paint: "${brandHex}" } }] })
    update({ target: shot, sound: null, camera: { from: { el: 3 }, to: { far: 8 } }, actors: [{ move: null, sound: null, clone: null }] })
    get({ target: shot })`)
  expect(result).toMatchObject({
    sound: "none",
    camera: { from: { far: 5, el: 3 }, to: { az: 9, el: 3, far: 8, y: 0.4 } },
    actors: [{ move: { how: "float" }, clone: { how: "one", n: 1 } }],
  })
  expect(result.actors[0]).not.toHaveProperty("sound")
  expect(result.actors[0].clone).not.toHaveProperty("paint")
})

it("places words, light and one typeface, and lets null take each back", async () => {
  const { landed } = await openFilm()
  const words = { text: "ONE_\nTWO", place: "behind", x: 0.2, y: 0.1, arrive: "whole", make: "painted", line: "Friday" }
  const light = { az: -30, window: 0.5, sky: 1.2, sweep: 40 }
  const { result } = await landed(`${photo}variables({ face: "anton" })
    const shot = insert({ kind: "shot", photo, words: ${JSON.stringify(words)}, light: ${JSON.stringify(light)} })
    ;[get().face, get({ target: shot })]`)
  expect(result).toEqual(["anton", expect.objectContaining({ words: expect.objectContaining(words) })])
  expect(result[1].light).toMatchObject(light)
  const { result: after } = await landed(`const [{ id }] = get().shots
    update({ target: id, words: { line: null, x: null }, light: { window: null } })
    const cleared = get({ target: id })
    update({ target: id, words: null })
    variables({ face: null })
    ;[cleared.words, cleared.light, get({ target: id }).words, get()]`)
  expect(after[0]).toMatchObject({ text: words.text, y: 0.1 })
  expect(Object.keys(after[0])).not.toContain("line")
  expect(Object.keys(after[1])).not.toContain("window")
  expect(Object.keys(after[2]).sort()).toEqual(["ink", "place", "size", "text"])
  expect(after[3]).not.toHaveProperty("face")
})

it("stops a shot and lets it go on, and says when an actor comes too late for the pause", async () => {
  const { landed, run } = await openFilm()
  const { result, problems } = await landed(`${photo}
    const shot = insert({ kind: "shot", photo, beats: 6, freeze: 2, thaw: 4, actors: [{ move: "hop" }, { at: 4, x: 1 }] })
    get({ target: shot })`)
  expect(result).toMatchObject({ freeze: 2, thaw: 4 })
  expect(problems.map(({ code }: { code: string }) => code)).toEqual(["shot-late"])
  const { result: shorter } = await landed(
    "const [{ id }] = get().shots; update({ target: id, beats: 4 }); update({ target: id, sound: 'hit' }); const even = get({ target: id }).thaw; update({ target: id, beats: 3 }); [even, get({ target: id })]",
  )
  expect(shorter[0]).toBe(4)
  expect(shorter[1]).not.toHaveProperty("thaw")
  const lone = await run("update({ target: get().shots[0].id, freeze: null, thaw: 2 })")
  expect(lone).toMatchObject({ ok: false, field: "thaw" })
  expect(await run("update({ target: get().shots[0].id, thaw: 9 })")).toMatchObject({
    ok: false,
    note: expect.stringContaining("thaw"),
  })
})

it("looks at the middle of a product that stands on the floor, unless a camera says where", async () => {
  const { landed } = await openFilm()
  const heights = "get().shots.map(({ id }) => get({ target: id }).camera).map(({ from, to }) => [from.y, to.y])"
  const { result } = await landed(`${photo}
    insert({ kind: "shot", photo, camera: "push" })
    insert({ kind: "shot", photo, camera: { from: { az: 9 }, to: { az: 1 } }, actors: [{ size: 0.8 }] })
    insert({ kind: "shot", photo, camera: { from: { y: 0.2 }, to: { az: 5 } } })
    insert({ kind: "shot", photo, words: "KITE", camera: "pull" })
    insert({ kind: "shot", photo, actors: [{ clone: { how: "rows" } }] })
    insert({ kind: "shot", photo, actors: [{ size: 3 }] })
    insert({ kind: "shot", photo, actors: [{ form: "world" }] })
    insert({ kind: "shot", photo, floor: false })
    insert({ kind: "shot", photo, actors: [{ clone: { how: "line", gap: 1.6 } }] })
    ${heights}`)
  expect(result).toEqual([0.5, 0.4, 0.2, 0.5, 0, 0.5, 0, 0, 0.3].map((y) => [y, y]))
  const { result: changed } = await landed(`const [one, , own, worded] = get().shots.map(({ id }) => id)
    update({ target: one, words: "KITE" })
    update({ target: own, words: "KITE", camera: "push" })
    update({ target: worded, words: null })
    ${heights}`)
  expect(changed.slice(0, 4)).toEqual([0.5, 0.4, 0.2, 0.5].map((y) => [y, y]))
})

it("gives a small line its place, keeps words to three lines, and says when a _ keeps no place", async () => {
  const { landed, run } = await openFilm()
  const { result, problems } = await landed(`${photo}
    const lined = insert({ kind: "shot", photo, words: { line: "Friday" } })
    insert({ kind: "shot", photo, words: "TWO_", camera: "pull" })
    insert({ kind: "shot", photo, words: "TWO_", actors: [{ clone: "rows" }] })
    insert({ kind: "shot", photo, words: { text: "GR_ND", place: "floor" }, camera: "circle" })
    insert({ kind: "shot", photo, words: "_A\\nB_", camera: "low" })
    const spoken = get().shots.map(({ id }) => id)
    ;[get({ target: lined }).words.place, spoken]`)
  expect(result[0]).toBe("behind")
  const unkept = problems.filter(({ code }: { code: string }) => code === "shot-place")
  expect(unkept.map(({ node }: { node: string }) => node)).toEqual(result[1].slice(2))
  for (const [words, field] of [
    ['{ text: "A\\nB\\nC\\nD" }', "words.text"],
    ['{ line: "one\\ntwo" }', "words.line"],
  ] as const)
    expect(await run(`update({ target: get().shots[0].id, words: ${words} })`)).toMatchObject({ ok: false, field })
})
