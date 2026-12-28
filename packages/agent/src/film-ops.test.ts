import * as doom from "@airdesign/doom"
import { guides } from "@airdesign/taste"
import { expect, it } from "vitest"

import { brandHex as paint } from "./testing/deck-values-art.js"
import { openFilm, photo } from "./testing/open-film.js"

it("makes a film from one photo, shot by shot, as one edit each", async () => {
  const { landed, fold } = await openFilm()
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

it("asks for a name until the film has one", async () => {
  const { landed, fold } = await openFilm()
  const asks = "variables({ name })"
  await landed(`variables({ name: "Blank video" })`)
  expect((await landed(`insert({ kind: "shot", name: "One" })`)).note).toContain(asks)
  expect((await landed("get()")).note).not.toContain(asks)
  expect(
    (await landed(`variables({ name: "Kite, now in red" }); insert({ kind: "shot", name: "Two" })`)).note,
  ).not.toContain(asks)
  expect(doom.deckName(fold())).toBe("Kite, now in red")
  expect((await landed(`insert({ kind: "shot", name: "Three" })`)).note).not.toContain(asks)
})

it("tells what is wrong with a shot, and only of the shots a call touched", async () => {
  const { landed } = await openFilm()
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
  const { landed, run } = await openFilm()
  const { result } = await landed(`${photo}
    insert({ kind: "shot", photo, actors: [{ clone: { how: "ring", paint: "${paint}" } }] })
    variables({ name: "Kite", tempo: 140, music: "midnight", level: { moves: 0.4 } })`)
  expect(result).toMatchObject({
    name: "Kite",
    tempo: 140,
    key: 0,
    music: "midnight",
    level: { music: 0.8, moves: 0.4 },
  })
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
  const { run } = await openFilm()
  const shot = (fields: string) => run(`${photo}insert({ kind: "shot", photo, ${fields} })`)
  for (const [script, says] of [
    ['insert({ kind: "text", text: "Hi" })', "Give the shot"],
    ["define({})", "A film takes no define"],
    ['variables({ size: "1080x1920" })', "{ w: 1080, h: 1920 }"],
    ["variables({ tempo: 300 })", "field tempo. The wrong form. Accepted form: A number from 60 to 190"],
    ['insert({ kind: "shot", camera: "push" })', 'insert({ kind: "photo"'],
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
  const { landed } = await openFilm({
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
  const { landed, fold } = await openFilm()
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
  const { landed, fold } = await openFilm()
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
  const { landed } = await openFilm()
  const { result } = await landed(`${photo}
    const shot = insert({ kind: "shot", photo, ground: "${paint}", words: { text: "HI", ink: "${paint}" } })
    update({ target: shot, floor: false })
    get({ target: shot }).words.ink`)
  expect(result).toBe(paint)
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
  const { run } = await openFilm()
  expect(await run(photo + script)).toMatchObject({ ok: false, note: expect.stringContaining(field) })
})

it("runs every script its guides show, on a film with a photo", async () => {
  const runElsewhere = ["film-examples", "film-formats", "film-scripts", "film-recordings"]
  const scripts = guides("motion").flatMap(({ name, markdown }) =>
    runElsewhere.includes(name)
      ? []
      : [...markdown.matchAll(/^```js\n([\s\S]*?)^```/gm)].map(([, script]) => [name, script!] as const),
  )
  expect(scripts.length).toBeGreaterThan(5)
  const filmOfPhoto = async () => {
    const opened = await openFilm()
    await opened.landed(photo)
    return opened
  }
  const shared = await filmOfPhoto()
  const own = new Map<string, typeof shared>()
  const street = "brand:figma.com"
  const things = "const [{ id: chair }] = get().photos\nconst [orange, before, after] = [chair, chair, chair]\n"
  const faults: string[] = []
  for (const [name, script] of scripts) {
    if (script.includes("size: { w:")) own.set(name, await filmOfPhoto())
    const { landed } = own.get(name) ?? shared
    const cups = script.includes("const cups") ? "" : "const cups = chair\n"
    const { result } = await landed(`${things}${cups}${script.replaceAll("https://…", street)}\nget()`)
    expect(result.shots.length, name).toBeGreaterThan(0)
    faults.push(...result.problems.map(({ note }: { note: string }) => `${name}: ${note}`))
  }
  expect(faults).toEqual([])
})

it("keeps the shot a new film opens with once another stands beside it", async () => {
  const { landed, run } = await openFilm()
  const { result } = await landed(`const old = get().shots[0].id
    const first = insert({ kind: "shot", name: "First", after: null })
    const second = insert({ kind: "shot", name: "Second" })
    remove({ target: old })
    ;({ first, second, shots: get().shots.map(({ id }) => id) })`)
  expect(result.shots).toEqual([result.first, result.second])
  expect((await run(`screenshot({ target: "${result.first}", limit: 2 })`)).note).toContain("target, beats")
  expect((await run(`insert({ kind: "photo" })`)).note).toContain("uploadLink()")
})

it("orders shots as its guide says, and a shot cuts in silence unless a sound is given", async () => {
  const { landed } = await openFilm()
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

it("names a picture that stays empty, and a leap that can't leap", async () => {
  const { landed } = await openFilm()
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

it("asks where a screen is pressed, and for beats enough to follow it", async () => {
  const { landed } = await openFilm()
  const { problems } = await landed(`${photo}
    const props = { press: "0.7 0.8 0.1 0.05" }
    insert({ kind: "shot", name: "Guessed", photo, beats: 16, set: { name: "screen" } })
    insert({ kind: "shot", name: "Hurried", photo, beats: 6, set: { name: "screen", props } })
    insert({ kind: "shot", name: "Pixels", photo, beats: 16, set: { name: "screen", props: { press: "700 800 90 40" } } })
    insert({ kind: "shot", name: "Unknown", photo, beats: 16, set: { name: "screen", props: { ...props, verb: "melt" } } })
    insert({ kind: "shot", name: "Told", photo, beats: 16, set: { name: "screen", props: { ...props, verb: "tear" } } })`)
  expect(
    problems.flatMap(({ code, note }: { code: string; note: string }) =>
      note.startsWith("screen") ? [[code, note.slice(0, 40)]] : [],
    ),
  ).toEqual([
    ["shot-press", "screen guesses the button. Say where the"],
    ["shot-short", "screen presses, builds and lands in 6 be"],
    ["shot-press", "screen can't read set.props.press, so it"],
    ["shot-press", "screen doesn't know that verb, so things"],
  ])
})

it("takes one of the three shapes until the run that made the film is over, and a film can start in any of them", async () => {
  const { landed, run, fold } = await openFilm()
  const { result } = await landed("variables({ size: { w: 1080, h: 1920 } })")
  expect(result).toMatchObject({ size: { w: 1080, h: 1920 } })
  expect((await run("variables({ size: { w: 1080, h: 1350 } })")).note).toContain("{ w: 1080, h: 1080 }")
  const { result: shots } = await landed(`const id = insert({ kind: "shot", name: "One", beats: 4 })
    insert({ parent: id, kind: "text", text: "Hello", box: { x: 90, y: 1500, w: 900, h: 200 } })
    variables({ size: { w: 1080, h: 1920 } }); get().shots`)
  expect(shots).toHaveLength(1)
  const late = await run("variables({ size: { w: 1920, h: 1080 } })")
  expect({ ok: late.ok, says: String(late.note) }).toMatchObject({
    ok: false,
    says: expect.stringContaining('wide with "16:9"'),
  })
  expect(doom.deckOf(fold()).size).toMatchObject({ w: 1080, h: 1920 })
})

it("lets go of the empty first shot in any order, and never takes the new shot with it", async () => {
  const layered = 'const shot = insert({ kind: "shot", name: "New", beats: 4 })'
  const first = await openFilm()
  const after = await first.landed(`const old = get().shots[0].id; ${layered}; remove({ target: old }); get().shots`)
  expect(after.result.map(({ name }: { name: string }) => name)).toEqual(["New"])
  expect(String(after.note)).toContain("It left when your first shot came")
  const second = await openFilm()
  const before = await second.landed(`remove({ target: get().shots[0].id }); ${layered}; get().shots`)
  expect(before.result.map(({ name }: { name: string }) => name)).toEqual(["New"])
  expect(String(before.note)).toContain("it leaves when your first shot comes")
  const gone = await second.landed(`insert({ kind: "shot", name: "Two", beats: 4 })
    remove({ target: get().shots[0].id }); get().shots`)
  expect(gone.result.map(({ name }: { name: string }) => name)).toEqual(["Two"])
  const made = await openFilm()
  const own = await made.landed(`const one = ${layered.replace("const shot = ", "")}
    insert({ kind: "shot", name: "Two", beats: 4 }); remove({ target: one }); get().shots`)
  expect(own.result.map(({ name }: { name: string }) => name)).toEqual(["Two"])
  const stale = await openFilm()
  const { note } = await stale.run(`const old = get().shots[0].id; ${layered}
    insert({ parent: old, kind: "text", text: "Hello" })`)
  expect(String(note)).toContain("It left when your first shot came. Use the id that insert gave.")
})
