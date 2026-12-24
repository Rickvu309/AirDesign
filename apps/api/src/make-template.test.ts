import { doomRoutes, shareRoutes, templateRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { privacyCorpus, seededDraw } from "@airdesign/doom/testing"
import { block, blocks, newDeckTheme } from "@airdesign/taste"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { startIds } from "./doom/doom-start.js"
import { type Person, type SharingStack, imageSha, sharingStack, words } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person
let editor: Person
let stranger: Person

const secrets = ["Northwind", "18.4", "northwind.example", "Board only", "churn"]
const logo = doom.nodeId("p:3")
const deleted = doom.nodeId("p:4")

beforeAll(async () => {
  stack = await sharingStack({ draw: seededDraw(7) })
  owner = await stack.person("owner")
  editor = await stack.person("editor")
  stranger = await stack.person("stranger")
})

afterAll(async () => {
  await stack.close()
})

async function confidentialDeck(): Promise<string> {
  const deck = await stack.deckOf(owner)
  await stack.upload(owner, deck)
  const at = { id: startIds.slide, at: doom.orderKeyBetween(null, null) }
  const box = { x: 100, y: 300, w: 400, h: 300, rotation: 0, flipH: false, flipV: false }
  const picture = (node: doom.NodeId) => [
    { node, prop: "type", value: "shape" },
    { node, prop: "parent", value: at },
    { node, prop: "box", value: box },
    { node, prop: "name", value: "Northwind logo" },
    { node, prop: "link", value: "https://northwind.example/board" },
    { node, prop: "fills", value: [{ kind: "image", asset: imageSha, fit: "fill" }] },
  ]
  expect(await stack.edit(owner, deck, [...picture(logo), ...picture(deleted)] as never)).toMatchObject({ ok: true })
  const opened = await stack.post(doomRoutes.open.path, { deck }, owner)
  const base = (opened.fold?.revs?.[startIds.slide]?.notes as number | undefined) ?? 1
  const notes = { ...words("Board only: churn rose"), style: "body" }
  expect(
    await stack.edit(owner, deck, [{ node: startIds.slide, prop: "notes", value: notes, base }] as never),
  ).toMatchObject({ ok: true })
  expect(await stack.edit(owner, deck, [{ node: deleted, prop: "parent", value: null }])).toMatchObject({ ok: true })
  expect(await stack.retitle(owner, deck, "Northwind raised $18.4M")).toMatchObject({ ok: true })
  return deck
}

async function rawStorage(deck: string) {
  const [nodes, edits, media] = await Promise.all([
    stack.admin.query<{ node: unknown; revs: unknown }>("select node, revs from deck.doom_node where deck = $1", [
      deck,
    ]),
    stack.admin.query<{ rev: number; edit: unknown }>("select rev, edit from deck.doom_edit where deck = $1", [deck]),
    stack.admin.query<{ key: string; sha256: string }>("select key, sha256 from deck.media where deck = $1", [deck]),
  ])
  return { nodes: nodes.rows, edits: edits.rows, media: media.rows, text: JSON.stringify([nodes.rows, edits.rows]) }
}

const make = (deck: string, keepImages: boolean, who: Person) =>
  stack.post(templateRoutes.make.path, { deck, keepImages }, who)

describe("make a template from a deck", () => {
  it("saves a redacted copy at rev 1 with one edit, no confidential text and no uploaded picture", async () => {
    const deck = await confidentialDeck()
    const made = await make(deck, false, owner)
    expect(made).toMatchObject({
      ok: true,
      template: { visibility: "restricted", description: "", mine: true, publishedRev: null, rev: 1 },
    })
    const copy = made.template.deck as string
    expect(copy).not.toBe(deck)
    expect(made.template.slideOutline).toHaveLength(1)
    const raw = await rawStorage(copy)
    expect(raw.edits.map((edit) => edit.rev)).toEqual([1])
    expect(raw.media).toEqual([])
    expect(raw.text).not.toContain(imageSha)
    expect(raw.text).not.toContain(JSON.stringify(deleted))
    for (const secret of secrets) expect(raw.text).not.toContain(secret)
    expect(JSON.stringify(made)).not.toMatch(/Northwind|18\.4/)
    const source = await rawStorage(deck)
    expect(source.text).toContain("Northwind")
  })

  it("copies only the kept picture into the template's own storage", async () => {
    const deck = await confidentialDeck()
    const made = await make(deck, true, owner)
    const copy = made.template.deck as string
    const raw = await rawStorage(copy)
    const source = await rawStorage(deck)
    expect(raw.media.map((each) => each.sha256)).toEqual([imageSha])
    expect(raw.media[0]!.key).not.toBe(source.media[0]!.key)
    for (const secret of secrets) expect(raw.text).not.toContain(secret)
  })

  it("opens the template deck in the editor and names its template", async () => {
    const deck = await confidentialDeck()
    const made = await make(deck, false, owner)
    const copy = made.template.deck as string
    expect(await stack.post(doomRoutes.open.path, { deck: copy }, owner)).toMatchObject({ ok: true, rev: 1 })
    expect(await stack.post(templateRoutes.ofDeck.path, { deck: copy }, owner)).toMatchObject({
      ok: true,
      template: { template: made.template.template, visibility: "restricted" },
    })
    expect(await stack.post(templateRoutes.ofDeck.path, { deck }, owner)).toEqual({ ok: false, refusal: "missing" })
    expect(await stack.post(templateRoutes.ofDeck.path, { deck: copy }, stranger)).toEqual({
      ok: false,
      refusal: "missing",
    })
  })

  it("lets only the deck's owner make a template", async () => {
    const deck = await confidentialDeck()
    await stack.post(shareRoutes.share.path, { deck, email: editor.email, role: "can-edit" }, owner)
    expect(await make(deck, false, editor)).toEqual({ ok: false, refusal: "owner" })
    expect(await make(deck, false, stranger)).toEqual({ ok: false, refusal: "missing" })
    const { rows } = await stack.admin.query("select 1 from deck.template where owner = any($1::text[])", [
      [editor.email, stranger.email],
    ])
    expect(rows).toEqual([])
  })

  it("stores no chart value, axis range or source node id in the template", async () => {
    const deck = await stack.deckOf(owner)
    const at = (id: string) => ({ id, at: doom.orderKeyBetween(null, null) })
    const box = { x: 100, y: 300, w: 800, h: 500, rotation: 0, flipH: false, flipV: false }
    const frame = doom.nodeId("p:20")
    const bar = doom.nodeId("p:21")
    const line = doom.nodeId("p:22")
    expect(
      await stack.edit(owner, deck, [
        { node: frame, prop: "type", value: "frame" },
        { node: frame, prop: "parent", value: at(startIds.slide) },
        { node: frame, prop: "box", value: box },
        {
          node: frame,
          prop: "layout",
          value: {
            mode: "plot",
            x: { kind: "band", count: 2, share: 0.5 },
            y: { kind: "linear", min: 0, max: 4215880 },
            padding: { t: 0, r: 0, b: 0, l: 0 },
          },
        },
        { node: bar, prop: "type", value: "shape" },
        { node: bar, prop: "parent", value: at(frame) },
        { node: bar, prop: "box", value: { ...box, w: 10, h: 10 } },
        { node: bar, prop: "plot", value: { x: 0, y: [0, 3906105] } },
        { node: line, prop: "type", value: "shape" },
        {
          node: line,
          prop: "parent",
          value: { id: frame, at: doom.orderKeyBetween(doom.orderKeyBetween(null, null), null) },
        },
        { node: line, prop: "box", value: box },
        { node: line, prop: "geometry", value: { kind: "path", d: "M0 0.5662 L1 0.3002" } },
      ] as never),
    ).toMatchObject({ ok: true })
    const made = await make(deck, false, owner)
    const raw = await rawStorage(made.template.deck as string)
    for (const secret of ["4215880", "3906105", "0.5662", "0.3002"]) expect(raw.text).not.toContain(secret)
    const ids = await stack.admin.query<{ id: string }>("select id from deck.doom_node where deck = $1", [
      made.template.deck,
    ])
    const old = await stack.admin.query<{ id: string }>("select id from deck.doom_node where deck = $1", [deck])
    const kept = new Set(old.rows.map((row) => row.id))
    expect(ids.rows.filter((row) => kept.has(row.id))).toEqual([])
  })

  for (const [at, corpus] of privacyCorpus.entries())
    it(`stores nothing confidential from the ${corpus.name} corpus deck in raw storage`, async () => {
      const who = await stack.person(`corpus${String(at)}`)
      const deck = await seeded(who, corpus.doom)
      const made = await make(deck, false, who)
      expect(made).toMatchObject({ ok: true })
      const raw = await rawStorage(made.template.deck as string)
      const text = raw.text.toLowerCase()
      expect(corpus.secrets.filter((secret) => text.includes(secret.toLowerCase()))).toEqual([])
      for (const asset of corpus.assets) expect(raw.text).not.toContain(asset)
    })

  it("stores no label, value or drawn share of a kit chart in raw storage", async () => {
    const who = await stack.person("charts")
    const size = { w: 1920, h: 1080, product: "deck" as const }
    const room = { w: 1400, h: 640 }
    const sample = (name: string) =>
      Object.fromEntries(
        Object.entries(blocks().find((each) => each.name === name)!.props).map(([key, { default: value }]) => [
          key,
          value,
        ]),
      )
    const pie = block(
      "pie",
      {
        ...sample("pie"),
        parts: [
          ["Kestrel Ops", 85],
          ["Halvorsen", 8],
          ["Vantorra", 5],
          ["Other", 2],
        ],
        focus: "Kestrel Ops",
      },
      { theme: newDeckTheme, size, room },
    )
    const source = doom.doomFromTree({
      theme: newDeckTheme,
      size,
      slides: [
        {
          children: [
            {
              ...pie,
              props: {
                ...(pie.props as object),
                box: { x: 200, y: 200, ...room, rotation: 0, flipH: false, flipV: false },
              },
            } as doom.TreeNode,
          ],
        },
      ],
    })
    const arcs = [...source.doom.nodes.values()].flatMap((node) => {
      const geometry = doom.propOf(node, "geometry")
      return geometry?.kind === "path" ? [geometry.d] : []
    })
    const deck = await seeded(who, source.doom)
    const made = await make(deck, false, who)
    const raw = await rawStorage(made.template.deck as string)
    for (const secret of ["Kestrel", "Halvorsen", "Vantorra"]) expect(raw.text).not.toContain(secret)
    for (const arc of arcs) expect(raw.text).not.toContain(arc)
    expect(raw.text).not.toContain("origin")
  })
})

async function seeded(who: Person, source: doom.Doom): Promise<string> {
  const deck = await stack.deckOf(who)
  const edit = doom.liveClone(source)
  const deckNode = [...source.nodes.values()].find((node) => node.type === "deck")!.id
  const ids = new Map<string, string>([[deckNode, startIds.deck]])
  for (const write of edit.writes) if (!ids.has(write.node)) ids.set(write.node, `c:${String(ids.size + 100)}`)
  let json = JSON.stringify(edit.writes.filter((write) => !(write.node === deckNode && write.prop === "type")))
  for (const [from, to] of ids) json = json.split(`"${from}"`).join(`"${to}"`)
  const writes = [...(JSON.parse(json) as doom.Write[]), { node: startIds.row, prop: "parent", value: null }]
  const landed = await stack.edit(who, deck, writes as never)
  if (landed.ok !== true) throw new Error(JSON.stringify(landed))
  return deck
}
