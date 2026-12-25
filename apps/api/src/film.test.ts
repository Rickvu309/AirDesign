import { randomBytes } from "node:crypto"
import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { Client, type Pool } from "pg"
import { afterAll, beforeAll, expect, it } from "vitest"

import { createDoom, editDoom, openDoom } from "./doom/doom-deck.js"
import { startIds } from "./doom/doom-start.js"
import { byPerson } from "./doom/edit-by.js"
import { openPool } from "./index.js"
import { postgresInfo } from "./testing/harness.js"

let admin = new Client()
let pool: Pool
const email = `film${randomBytes(4).toString("hex")}@example.com`
const person = { kind: "person", id: "tab" } as const
const second = "f:1"
const frame = { az: 0, el: 10, far: 4, mm: 50, x: 0, y: 0, roll: 0 }
const hex = `#${"6".repeat(6)}`

const shotOf = (cast: string) => ({
  beats: 4,
  actors: [
    {
      cast,
      form: "solid",
      clone: { n: 1, how: "one", gap: 1, word: "", dress: 0 },
      move: { how: "spin", amount: 1, every: 4 },
      size: 1,
      turn: 0,
      tilt: 0,
      x: 0,
      y: 0,
      at: 0,
    },
  ],
  camera: { from: frame, to: frame, ease: "push" },
  ground: hex,
  floor: true,
  word: { text: "KITE", place: "behind", size: 0.9, ink: hex },
  light: { az: -38, el: 48, hard: 0.7 },
  sound: "hit",
})

beforeAll(async () => {
  const info = await postgresInfo()
  pool = openPool(info.deck, "film")
  admin = new Client({ connectionString: info.admin })
  await admin.connect()
  await admin.query("insert into session.account (email) values ($1)", [email])
})

afterAll(async () => {
  await Promise.all([pool.end(), admin.end()])
})

async function filmOfTwoShots() {
  const deck = `film${randomBytes(6).toString("hex")}` as DeckId
  await createDoom(pool, { deck }, email, { product: "motion" })
  const held = async () => {
    const opened = await openDoom(pool, { deck }, email)
    if (!opened.ok) throw new Error(JSON.stringify(opened))
    return doom.readFold(JSON.parse(JSON.stringify(opened.fold)))!
  }
  let made = 0
  const edit = (writes: readonly object[]) =>
    editDoom(pool, { deck, edit: { once: `e${String((made += 1))}`, author: person, writes } }, byPerson(email))
  const first = doom.slidesOf(await held())[0]!
  const at = doom.orderKeyBetween(null, null)
  const shows = (id: string, slide: string, cast: string) => [
    { node: id, prop: "type", value: "frame" },
    { node: id, prop: "parent", value: { id: slide, at } },
    {
      node: id,
      prop: "box",
      value: { x: 0, y: 0, w: 1920, h: 1080, rotation: 0, flipH: false, flipV: false },
    },
    { node: id, prop: "origin", value: { block: "film/shot", props: shotOf(cast) } },
  ]
  const landed = await edit([
    { node: second, prop: "type", value: "slide" },
    { node: second, prop: "parent", value: { id: doom.parentOf(first)!.id, at } },
    ...shows("f:2", first.id, "second"),
    ...shows("f:3", second, "first"),
  ])
  expect(landed).toMatchObject({ ok: true })
  return { edit, held, first: first.id }
}

const material = (id: string, shot: string) => ({
  node: startIds.deck,
  prop: `film.material.${id}`,
  value: { name: id, from: { shot, beat: 0 }, thick: 0, colors: [hex] },
})
const refused = { ok: false, refused: "cycle", field: "from.shot" }

it("refuses a material that puts a shot inside itself, though the edit names no shot", async () => {
  const { edit, held, first } = await filmOfTwoShots()
  expect(await edit([material("me", first), material("first", first)])).toMatchObject({ ok: true })
  expect(await edit([material("second", second)])).toMatchObject(refused)
  expect(Object.keys(doom.propOf(doom.deckNode(await held()), "film")!).sort()).toEqual([
    "material.first",
    "material.me",
  ])
})

it("lets go of a circle once a shot is deleted, and refuses the undo that would close it again", async () => {
  const { edit, held, first } = await filmOfTwoShots()
  const place = doom.parentOf((await held()).nodes.get(doom.nodeId(second)))
  expect(await edit([material("second", second)])).toMatchObject({ ok: true })
  const dropped = await edit([{ node: second, prop: "parent", value: null }])
  if (!dropped.ok) throw new Error(JSON.stringify(dropped))
  const undo = [{ node: second, prop: "parent", value: place, base: dropped.rev }]
  expect(await edit([material("first", first)])).toMatchObject({ ok: true })
  expect(await edit(undo)).toMatchObject(refused)
  expect(await edit([{ ...material("first", first), value: null }])).toMatchObject({ ok: true })
  expect(await edit(undo)).toMatchObject({ ok: true })
  expect(doom.slidesOf(await held())).toHaveLength(2)
})

it("refuses moving a group that holds a shot into the shot it shows", async () => {
  const { edit, held, first } = await filmOfTwoShots()
  const group = "f:4"
  const under = (parent: string) => ({ id: parent, at: doom.orderKeyBetween(null, null) })
  const made = await edit([
    { node: group, prop: "type", value: "frame" },
    { node: group, prop: "parent", value: under(second) },
    { node: group, prop: "box", value: { x: 0, y: 0, w: 1920, h: 1080, rotation: 0, flipH: false, flipV: false } },
    { node: "f:3", prop: "parent", value: under(group) },
    material("first", first),
  ])
  expect(made).toMatchObject({ ok: true })
  const move = { node: group, prop: "parent", value: under(first) }
  const tab = await held()
  expect(
    doom.applyEdit(tab, { once: "tab", author: person, writes: [move] as never, rev: doom.rev(tab.rev + 1) }),
  ).toMatchObject({ refused: "cycle" })
  expect(await edit([move])).toMatchObject(refused)
  expect(await edit([{ node: startIds.deck, prop: "film.bpm", value: 120 }])).toMatchObject({ ok: true })
})

it("judges a shown frame by what the edit leaves, as a tab that holds the whole film does", async () => {
  const { edit } = await filmOfTwoShots()
  const wrong = material("late", "f:2")
  expect(await edit([wrong, { ...wrong, value: null }])).toMatchObject({ ok: true })
  expect(await edit([wrong])).toMatchObject({ ok: false, refused: "shape", expect: { code: "slide" } })
})
