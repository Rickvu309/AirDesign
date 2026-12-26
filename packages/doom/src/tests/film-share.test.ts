import { expect, it } from "vitest"
import {
  applyEdit,
  type Doom,
  deckNode,
  isRefusal,
  type NodeId,
  nodeId,
  playedTake,
  playing,
  propOf,
  readFold,
  rev,
  sharedFilm,
  shotOf,
  slidesOf,
  type Write,
} from "../index.js"
import { castsOf, foldToJson, type Shot } from "../model/index.js"
import { measureWith } from "../layout/index.js"
import { noPlaceholders, redactDeck } from "../redact/index.js"
import { filmMaterial, filmMediaId, filmShot, shotWrites } from "../testing/film-fixture.js"
import { seededDraw, testVocabulary } from "../testing/placeholder-vocabulary.js"
import { rules } from "../testing/problem-rules.js"
import { ids, once, person, sampleDeck } from "../testing/sample-deck.js"

const slide = (at: number) => nodeId(`s:${String(at)}`)
const block = (at: number) => nodeId(`f:${String(at)}`)
const shot = (at: number, value: unknown, ...more: Write[]) => [
  ...shotWrites(ids.row, slide(at), block(at), value),
  ...more,
]
const entry = (name: string, value: unknown): Write => ({ node: ids.deck, prop: `film.${name}` as never, value })
const skip = (at: number): Write => ({ node: slide(at), prop: "skipped", value: true })
const showing = (shown: NodeId) => ({ ...filmMaterial("0"), name: "Secret screen", from: { shot: shown, beat: 1 } })
const track = (digit: string, more = {}) => ({ media: filmMediaId(digit), at: 0, gain: 1, ...more })

function film(...writes: Write[]): Doom {
  const fold = JSON.parse(JSON.stringify(foldToJson(sampleDeck()))) as { nodes: Record<string, object> }
  const nodes = { ...fold.nodes, [ids.deck]: { ...fold.nodes[ids.deck], product: "motion" } }
  const from = readFold({ ...fold, nodes })!
  const after = applyEdit(from, { once: once(), author: person, writes, rev: rev(from.rev + 1) })
  if (isRefusal(after)) throw new Error(JSON.stringify(after))
  return after
}

const lined = (from: Shot): Shot => ({ ...from, word: { ...from.word, line: "Acme sells more" } })

const whole = () =>
  film(
    entry("bpm", 120),
    entry("material.acme-kite", {
      ...filmMaterial("a"),
      name: "acme-kite-final.png",
      face: filmMediaId("b"),
      sides: [{ cut: filmMediaId("9"), turn: 90 }],
      credit: { page: "https://acme.example/kite" },
    }),
    entry("material.screen", showing(slide(2))),
    entry("material.spare", filmMaterial("c")),
    entry("material.other", filmMaterial("d")),
    entry("track.voice", track("e", { name: "Boss take 3.wav", shot: slide(1) })),
    entry("track.gone", track("f", { shot: slide(3) })),
    ...shot(1, { ...filmShot("screen"), takes: [filmShot("other")] }),
    ...shot(2, lined(filmShot("acme-kite")), skip(2)),
    ...shot(3, filmShot("spare"), skip(3)),
  )

it("finds what plays: the shots left in, the ones their materials show, and nothing of a take not chosen", () => {
  const { slides, casts } = playing(whole())
  expect([...slides].filter((id) => id.startsWith("s:")).sort()).toEqual([slide(1), slide(2)])
  expect([...casts].sort()).toEqual(["acme-kite", "screen"])
})

it("does not play a shot in a hidden layer", () => {
  const { casts } = playing(film(...shot(1, filmShot("kite"), { node: block(1), prop: "hidden", value: true })))
  expect([...casts]).toEqual([])
})

it("shares a film without the names people gave, each shot still pointing at its own material", () => {
  const view = whole()
  const shared = sharedFilm(view, { only: playing(view) })
  expect(shared.film).toEqual({
    bpm: 120,
    "material.1": {
      ...filmMaterial("a"),
      name: "Material 1",
      face: filmMediaId("b"),
      sides: [{ cut: filmMediaId("9"), turn: 90 }],
    },
    "material.2": { ...showing(slide(2)), name: "Material 2" },
    "track.1": track("e", { shot: slide(1) }),
  })
  expect(castsOf(shared.shot(filmShot("screen", "acme-kite", "missing")))).toEqual(["2", "1", "gone"])
})

const redacted = (view: Doom, keepImages: boolean) =>
  redactDeck(view, noPlaceholders, {
    keepImages,
    measure: measureWith({}),
    rules,
    once: "film-redact",
    author: person,
    vocabulary: testVocabulary,
    draw: seededDraw(7),
    variables: new Set(),
    fonts: { served: () => true, fallback: { heading: "Geist", body: "Inter" } },
  })

const shotsOf = (view: Doom) => [...view.nodes.values()].flatMap((node) => shotOf(node) ?? [])
const withoutWords = (shots: readonly Shot[]) =>
  shots.map((each) => ({
    ...each,
    word: { ...each.word, text: "", line: "" },
    actors: each.actors.map((actor) => ({ ...actor, cast: "" })),
    takes: undefined,
  }))

it("makes a template that holds every shot and value of the film, and none of its words or names", () => {
  const view = whole()
  const { doom, ids: fresh } = redacted(view, true)
  const made = propOf(deckNode(doom), "film") as unknown as Record<string, any>
  expect(slidesOf(doom)).toHaveLength(slidesOf(view).length)
  expect(withoutWords(shotsOf(doom))).toEqual(withoutWords(shotsOf(view)))
  expect(shotsOf(doom).map(({ takes }) => takes?.length ?? 0)).toEqual([1, 0, 0])
  expect(Object.keys(made).filter((name) => name.startsWith("material"))).toHaveLength(4)
  expect(made).toMatchObject({ bpm: 120, "material.2": { from: { shot: fresh.get(slide(2)) } } })
  expect(made["track.1"].shot).toBe(fresh.get(slide(1)))
  const stored = JSON.stringify(foldToJson(doom))
  for (const secret of ["KITE", "acme", "Acme", "Boss", "Secret", "s:1", "s:2"]) expect(stored).not.toContain(secret)
})

it("keeps a material no shot or take uses out of a template", () => {
  const { doom } = redacted(
    film(
      entry("material.used", filmMaterial("a")),
      entry("material.attic", filmMaterial("b")),
      ...shot(1, filmShot("used")),
    ),
    true,
  )
  const stored = JSON.stringify(foldToJson(doom))
  expect([filmMediaId("a"), filmMediaId("b")].map((each) => stored.includes(each))).toEqual([true, false])
})

it("sends no word a shot holds but does not draw", () => {
  const { word, actors, ...rest } = filmShot("kite", "kite")
  const spelling = (how: "one" | "word") => ({ ...actors[0]!, clone: { ...actors[0]!.clone, how, word: "ACME" } })
  const sent = (place: "none" | "behind") =>
    playedTake({ ...rest, word: { ...word, place, line: "Now" }, actors: [spelling("one"), spelling("word")] })
  expect([sent("none").word.text, sent("behind").word.text]).toEqual(["", "KITE"])
  expect([sent("none").word.line, sent("behind").word.line]).toEqual([undefined, "Now"])
  expect(sent("none").actors.map(({ clone }) => clone.word)).toEqual(["", "ACME"])
})

it("leaves every uploaded file out of a template when the person does not keep them", () => {
  const { doom } = redacted(whole(), false)
  expect(JSON.stringify(foldToJson(doom))).not.toMatch(/[0-9a-f]{64}/)
  expect(propOf(deckNode(doom), "film")).toMatchObject({ bpm: 120, "material.1": { from: { beat: 1 } } })
})

it("replaces every text of a ready-made set, and keeps its numbers and switches", () => {
  const set = {
    name: "leap",
    props: { title: "Acme wins", client: "acme-kite", file: filmMediaId("9"), speed: 2, on: true },
  }
  const { doom } = redacted(film(...shot(1, { ...filmShot("kite"), set })), true)
  const [made] = shotsOf(doom)
  expect(made!.set).toMatchObject({ name: "leap", props: { speed: 2, on: true } })
  expect(JSON.stringify(made)).not.toMatch(/acme|9{64}/i)
})
