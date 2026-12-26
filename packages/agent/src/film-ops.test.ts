import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { guides } from "@airdesign/taste"
import { expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { brandImages } from "./testing/brand-logos.js"
import { memoryDecks } from "./testing/memory-decks.js"
import { brandHex as paint } from "./testing/deck-values-art.js"
import { photoStandIn } from "./testing/photo-stand-in.js"

const film = () =>
  doom.doomFromTree({ theme: testTheme, size: { w: 1920, h: 1080, product: "motion" }, slides: [{ children: [] }] })
    .doom

async function opened(extra: Partial<DeckHost> = {}) {
  const decks = memoryDecks(film)
  const host: DeckHost = {
    ...decks,
    images: brandImages,
    photo: photoStandIn(),
    traceImage: async () => ({ rgba: new Uint8Array([220, 40, 30, 255]), width: 1, height: 1 }),
    measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }),
    ...extra,
  }
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String(calls)}` }
  const call = async (args: unknown) => {
    session.once = `call${String((calls += 1))}`
    return (await callTool("airdesign_execute", args, session, host)).fields as Record<string, any>
  }
  const deck = (await call({ script: "createDeck()" })).deck as DeckId
  const run = (script: string) => call({ deck, script })
  const landed = async (script: string) => {
    const answer = await run(script)
    expect(answer.ok, JSON.stringify(answer)).toBe(true)
    return answer
  }
  return { run, landed, fold: () => decks.decks.get(deck)! }
}

const photo = 'const photo = insert({ kind: "photo", name: "Kite", image: "brand:stripe.com", cutOut: true })\n'

it("makes a film from one photo, shot by shot, as one edit each", async () => {
  const { landed, fold } = await opened()
  const { result, names } = await landed(`${photo}
    insert({ kind: "shot", name: "Open", idea: "It walks in alone", photo, camera: "push", words: "TWO    " })
    insert({ kind: "shot", name: "Crowd", photo, camera: "pull", beats: 6, actors: [
      {},
      { clone: { how: "rows", n: 40, paint: "${paint.toUpperCase()}" }, move: "wave", z: -2 },
    ] })
    get()`)
  expect(names).toMatchObject({ Kite: result.photos[0].id })
  expect(result).toMatchObject({ tempo: 120, music: "juice", problems: [] })
  expect(result.photos).toEqual([expect.objectContaining({ name: "Kite", cutOut: true, thick: 0.12 })])
  expect(result.shots).toEqual([
    expect.objectContaining({ name: "Open", idea: "It walks in alone", beats: 4, starts: 0, seconds: 2 }),
    expect.objectContaining({ name: "Crowd", beats: 6, starts: 2, seconds: 3 }),
  ])
  expect(doom.slidesOf(fold())).toHaveLength(2)
  const [open, crowd] = result.shots
  const read = (await landed(`[get({ target: "${open.id}" }), get({ target: "${crowd.id}" })]`)).result
  expect(read[0]).toMatchObject({ words: { text: "TWO    ", place: "behind" }, floor: true, camera: { ease: "push" } })
  expect(read[1].actors[0]).toMatchObject({ photo: result.photos[0].id, form: "solid", move: { how: "float" } })
  expect(read[1].actors[1]).toMatchObject({
    photo: result.photos[0].id,
    clone: { how: "rows", n: 40, dress: 1, paint },
    move: { how: "wave" },
    z: -2,
  })
})

it("changes only what an update names, and removes an actor told to be null", async () => {
  const { landed } = await opened()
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

it("tells what is wrong with a shot, and only of the shots a call touched", async () => {
  const { landed } = await opened()
  const answer = await landed(`${photo}
    insert({ kind: "shot", photo, camera: "circle" })
    insert({ kind: "shot", photo, camera: { from: {}, to: {}, ease: "even" }, actors: [{ move: "still" }] })
    insert({ kind: "shot", photo, camera: { from: {}, to: {}, ease: "even" }, actors: [{ at: 3, move: { how: "gather", every: 2 } }] })`)
  expect(answer.problems.map(({ code }: { code: string }) => code)).toEqual([
    "shot-round",
    "shot-still",
    "shot-late",
    "shot-bare",
    "shot-twice",
  ])
  const { problems } = await landed(`update({ target: get().shots[0].id, camera: "push" })`)
  expect(problems).toEqual([])
})

it("sets the tempo and the music, and keeps a photo a shot still shows", async () => {
  const { landed, run } = await opened()
  const { result } = await landed(`${photo}
    insert({ kind: "shot", photo, actors: [{ clone: { how: "ring", paint: "${paint}" } }] })
    variables({ name: "Kite", tempo: 140, music: "midnight", level: { moves: 0.4 } })`)
  expect(result).toEqual({ name: "Kite", tempo: 140, key: 0, music: "midnight", level: { music: 0.8, moves: 0.4 } })
  const refused = await run("remove({ target: get().photos[0].id })")
  expect(refused).toMatchObject({ ok: false, verb: "remove" })
  const { result: left } = await landed(`
    const { photos, shots } = get()
    insert({ kind: "photo", image: "brand:stripe.com", name: "Blue Kite" })
    update({ target: photos[0].id, thick: 0.4 })
    get({ target: shots[0].id }).actors[0].clone.paint + get().photos[0].thick`)
  expect(left).toBe(`${paint}0.4`)
})

it("refuses what a film has no word for, and says what it takes", async () => {
  const { run } = await opened()
  const shot = (fields: string) => run(`${photo}insert({ kind: "shot", photo, ${fields} })`)
  for (const [script, says] of [
    ['insert({ kind: "text", text: "Hi" })', 'insert({ kind: "shot" })'],
    ['group({ targets: ["a"] })', "A film takes no group"],
    ["variables({ tempo: 300 })", "field tempo. The wrong form. Accepted form: A number from 60 to 190"],
    ['insert({ kind: "shot" })', 'insert({ kind: "photo"'],
  ] as const)
    expect((await run(script)).note).toContain(says)
  for (const [fields, says] of [
    ["zoom: 2", "camera"],
    ['camera: "drone"', '"push"'],
    ['actors: [{ clone: { how: "wall", tint: 1 } }]', "actors.0.clone.tint"],
    ['actors: [{ clone: "herd" }]', "ring"],
    ['actors: [{ clone: { how: "wall", paint: "red" } }]', "#rrggbb"],
    ["beats: 4.3", "beats"],
    ["actors: [{ size: 9 }]", "field actors.0.size. The wrong form. Accepted form: A number from 0.1 to 4"],
    ['words: "' + "a".repeat(41) + '"', "40 letters"],
    ['sound: "boom"', '"hit"'],
    ['set: { name: "moon" }', '"leap"'],
  ] as const) {
    const { ok, note } = await shot(fields)
    expect({ ok, says: String(note).includes(says) }, `${fields}: ${String(note)}`).toEqual({ ok: false, says: true })
  }
})

it("shows a shot, or the whole film on one sheet, from the person's open tab", async () => {
  const { landed } = await opened({
    screenshots: async (_deck, _fold, slides) => new Map(slides.map((slide) => [slide, "QUFB"])),
    sheet: async (_size, tiles) => `sheet-${String(tiles.length)}`,
  })
  const { result } = await landed(`${photo}
    insert({ kind: "shot", name: "One", photo })
    insert({ kind: "shot", name: "Two", photo, camera: "low" })
    get().shots.map(({ id }) => id)`)
  const one = await landed(`screenshot({ target: "${result[1]}" })`)
  expect(one.screenshots).toEqual([result[1]])
  expect((await landed("screenshot()")).sheets).toEqual([result])
})

it("drops a painted copy once no shot shows it, and keeps one another shot still shows", async () => {
  const { landed, fold } = await opened()
  const painted = (color: string) => `{ clone: { how: "ring", paint: "${color}" } }`
  const [one, two, three] = [paint, paint.replace(/..$/, "aa"), paint.replace(/..$/, "bb")]
  const { result } = await landed(`${photo}
    insert({ kind: "shot", name: "One", photo, actors: [${painted(one)}] })
    insert({ kind: "shot", name: "Two", photo, actors: [${painted(one)}] })
    get().shots.map(({ id }) => id)`)
  await landed(`update({ target: "${result[0]}", actors: [${painted(two)}] })`)
  await landed(`update({ target: "${result[0]}", actors: [${painted(three)}] })`)
  const held = doom.materialsOf(doom.propOf(doom.deckNode(fold()), "film")).map(([, { colors }]) => colors)
  expect(held.filter((colors) => colors.length === 1).flat()).toEqual(expect.arrayContaining([one, three]))
  expect(held).not.toContainEqual([two])
})

it("removes a photo and a shot asked for together", async () => {
  const { landed, fold } = await opened()
  const { result } = await landed(`${photo}
    insert({ kind: "photo", name: "Spare", image: "brand:figma.com" })
    insert({ kind: "shot", name: "One", photo })
    insert({ kind: "shot", name: "Two", photo })
    get()`)
  const spare = result.photos.find(({ name }: { name: string }) => name === "Spare").id
  await landed(`remove({ targets: ["${spare}", "${result.shots[1].id}"] })`)
  expect(doom.slidesOf(fold())).toHaveLength(1)
  expect((await landed("get().photos.length")).result).toBe(1)
})

it("keeps the words' ink when neither they nor the ground change", async () => {
  const { landed } = await opened()
  const { result } = await landed(`${photo}
    const shot = insert({ kind: "shot", photo, ground: "${paint}", words: { text: "HI", ink: "${paint}" } })
    update({ target: shot, floor: false })
    get({ target: shot }).words.ink`)
  expect(result).toBe(paint)
})

it("lifts a photo off its background when it is added again with cutOut", async () => {
  const whole: DeckHost["images"] = async (...asked) => {
    const found = await brandImages(...asked)
    return new Map([...found].map(([name, image]) => [name, image.ok ? { ...image, alpha: false } : image]))
  }
  const { landed } = await opened({ images: whole })
  const add = (cutOut: boolean) =>
    `insert({ kind: "photo", name: "Kite", image: "brand:stripe.com", cutOut: ${String(cutOut)} }); get().photos`
  expect((await landed(add(false))).result).toEqual([expect.objectContaining({ cutOut: false, thick: 0.05 })])
  expect((await landed(add(true))).result).toEqual([expect.objectContaining({ cutOut: true, thick: 0.12 })])
  expect((await landed(add(false))).result).toEqual([expect.objectContaining({ cutOut: false, thick: 0.05 })])
})

it.each([
  ['insert({ kind: "photo", image: "brand:stripe.com", thick: 9 })', "thick"],
  ['insert({ kind: "photo", image: "brand:stripe.com", core: "red" })', "core"],
  ['insert({ kind: "shot", photo, actors: [5] })', "actors.0"],
  ['insert({ kind: "shot", photo, set: { name: "leap", props: 5 } })', "set.props"],
  [
    'insert({ kind: "shot", photo, actors: [{ clone: { how: "word", word: "SEVENTEEN LETTERS" } }] })',
    "actors.0.clone.word",
  ],
])("names the field that is wrong in %s", async (script, field) => {
  const { run } = await opened()
  expect(await run(photo + script)).toMatchObject({ ok: false, note: expect.stringContaining(field) })
})

it("runs every script its guides show, on a film with a photo", async () => {
  const scripts = guides("motion").flatMap(({ name, markdown }) =>
    [...markdown.matchAll(/^```js\n([\s\S]*?)^```/gm)].map(([, script]) => [name, script!] as const),
  )
  expect(scripts.length).toBeGreaterThan(5)
  const { landed } = await opened()
  await landed(photo)
  const things = "const [{ id: chair }] = get().photos\nconst orange = chair\n"
  const faults: string[] = []
  for (const [name, script] of scripts) {
    const cups = script.includes("const cups") ? "" : "const cups = chair\n"
    const { result } = await landed(`${things}${cups}${script}\nget()`)
    expect(result.shots.length, name).toBeGreaterThan(0)
    faults.push(...result.problems.map(({ note }: { note: string }) => `${name}: ${note}`))
  }
  expect(faults).toEqual([])
})

it("orders shots as its guide says, and a shot cuts in silence unless a sound is given", async () => {
  const { landed } = await opened()
  const { result } = await landed(`${photo}
    const moment = insert({ kind: "shot", name: "Moment", photo, sound: "drop" })
    const first = insert({ kind: "shot", name: "First", photo, after: null, camera: "pull" })
    insert({ kind: "shot", name: "Second", photo, after: first, camera: { from: { az: 9 }, to: { az: 1 } } })
    const [last] = copy({ target: moment })
    move({ target: last, after: first })
    remove({ target: last })
    get()`)
  expect(result.shots.map(({ name }: { name: string }) => name)).toEqual(["First", "Second", "Moment"])
  const read = await landed(`get().shots.map(({ id }) => get({ target: id }).sound)`)
  expect(read.result).toEqual(["none", "none", "drop"])
})

it("looks at the middle of a product that stands on the floor, unless a camera says where", async () => {
  const { landed } = await opened()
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
  expect(result).toEqual([0.5, 0.4, 0.2, 0, 0, 0.5, 0, 0, 0.3].map((y) => [y, y]))
  const { result: changed } = await landed(`const [one, , own, worded] = get().shots.map(({ id }) => id)
    update({ target: one, words: "KITE" })
    update({ target: own, words: "KITE", camera: "push" })
    update({ target: worded, words: null })
    ${heights}`)
  expect(changed.slice(0, 4)).toEqual([0, 0.4, 0.2, 0.5].map((y) => [y, y]))
})

it("names a picture that stays empty, and a leap that can't leap", async () => {
  const { landed } = await opened()
  const { problems } = await landed(`${photo}
    insert({ kind: "shot", name: "Falls", photo, actors: [{ move: "drop" }] })
    insert({ kind: "shot", name: "Falls later", photo, camera: "hold", actors: [{ move: "drop" }] })
    insert({ kind: "shot", name: "Late", photo, camera: "pull", actors: [{ at: 2 }] })
    insert({ kind: "shot", name: "Named", photo, words: "KITE", actors: [{ move: "drop" }] })
    insert({ kind: "shot", name: "Plain", photo, beats: 6, set: { name: "leap" } })
    const whole = insert({ kind: "photo", name: "Whole", image: "brand:acme.example" })
    insert({ kind: "shot", name: "Leaps", photo: whole, beats: 6, set: { name: "leap" } })
    insert({ kind: "shot", name: "Short", photo: whole, beats: 4, set: { name: "leap" } })`)
  expect(problems.map(({ code, note }: { code: string; note: string }) => [code, note.slice(0, 34)])).toEqual([
    ["shot-bare", "The picture is empty until beat 0."],
    ["shot-bare", "The picture is empty until beat 2."],
    ["shot-whole", "leap needs a photo with its backgr"],
    ["shot-short", "leap lands on beat 5, and this sho"],
    ["shot-twice", "This shot is seen from the same pl"],
  ])
})
