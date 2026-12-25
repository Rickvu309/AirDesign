import { expect, it } from "vitest"
import {
  type Doom,
  type NodeId,
  type Write,
  applyEdit,
  childrenOf,
  clipping,
  deckNode,
  filmMediaIn,
  isRefusal,
  nodeId,
  pasteWrites,
  propOf,
  readFold,
  rev,
  slidesOf,
} from "../index.js"
import { foldToJson, orderKeyBetween } from "../model/index.js"
import { invert } from "../testing/index.js"
import { box, hex, ids, once, person, place, sampleDeck } from "../testing/sample-deck.js"

const media = (digit: string) => digit.repeat(64)
const camera = { az: 0, el: 10, far: 4, mm: 50, x: 0, y: 0, roll: 0 }
const actor = (cast: string) => ({
  cast,
  form: "solid",
  clone: { n: 1, how: "one", gap: 1, word: "", dress: 0 },
  move: { how: "spin", amount: 1, every: 4 },
  ...{ size: 1, turn: 0, tilt: 0, x: 0, y: 0, at: 0 },
})
const casting = (...casts: string[]) => ({
  beats: 4,
  actors: casts.map(actor),
  camera: { from: camera, to: camera, ease: "push" },
  ground: hex(7),
  floor: true,
  word: { text: "KITE", place: "behind", size: 0.9, ink: hex(9) },
  light: { az: -38, el: 48, hard: 0.7 },
  sound: "hit",
})
const made = (digit: string) => ({ name: "Kite", from: { media: media(digit) }, thick: 0.3, colors: [hex(1)] })
const showing = (shot: NodeId) => ({ ...made("0"), from: { shot, beat: 1 } })
const material = (id: string, value: unknown): Write => ({
  node: ids.deck,
  prop: `film.material.${id}` as never,
  value,
})

const shots = ["one", "two", "shown"]
const slide = (name: string) => nodeId(`s:${String(shots.indexOf(name))}`)
const block = (name: string) => nodeId(`f:${String(shots.indexOf(name))}`)
const shotSlide = (name: string, shot: unknown): Write[] => [
  { node: slide(name), prop: "type", value: "slide" },
  { node: slide(name), prop: "parent", value: place(ids.row) },
  { node: block(name), prop: "type", value: "frame" },
  { node: block(name), prop: "parent", value: place(slide(name)) },
  { node: block(name), prop: "box", value: box(0) },
  { node: block(name), prop: "origin", value: { block: "film/shot", props: shot } },
]

const edited = (view: Doom, writes: readonly Write[]) => ({
  once: once(),
  author: person,
  writes,
  rev: rev(view.rev + 1),
})

function landed(view: Doom, writes: readonly Write[]): Doom {
  const after = applyEdit(view, edited(view, writes))
  if (isRefusal(after)) throw new Error(JSON.stringify(after))
  return after
}

function film(...writes: readonly Write[]): Doom {
  const fold = JSON.parse(JSON.stringify(foldToJson(sampleDeck()))) as { nodes: Record<string, object> }
  const deck = { ...fold.nodes[ids.deck], product: "motion" }
  return landed(readFold({ ...fold, nodes: { ...fold.nodes, [ids.deck]: deck } })!, writes)
}

let minted = 0
const mint = () => nodeId(`p:${String((minted += 1))}`)
const filmOf = (view: Doom) => propOf(deckNode(view), "film") as Readonly<Record<string, any>> | undefined
const names = (view: Doom) =>
  Object.keys(filmOf(view) ?? {})
    .map((entry) => entry.replace("material.", ""))
    .sort()
const castsOn = (view: Doom, at: NodeId): string[] =>
  childrenOf(view, at).flatMap((node) => {
    const props = (propOf(node, "origin")?.props ?? {}) as ReturnType<typeof casting>
    return (props.actors ?? []).map(({ cast }) => cast)
  })

function pasted(view: Doom, copied: readonly string[], into: Doom, sameFile = false) {
  const copies = pasteWrites({ view, roots: copied.map(slide), sameFile }, into, ids.row, mint)
  const after = landed(into, copies.writes)
  return { after, writes: copies.writes, casts: copies.roots.flatMap((root) => castsOn(after, root)) }
}

it("brings the materials a pasted shot uses, their files, and nothing else of the film", () => {
  const from = film(material("kite", made("a")), material("lime", made("b")), ...shotSlide("one", casting("kite")))
  const { after, writes, casts } = pasted(from, ["one"], film())
  expect(filmOf(after)).toEqual({ "material.kite": made("a") })
  expect(casts).toEqual(["kite"])
  expect(filmMediaIn(writes)).toEqual([media("a")])
})

it("brings what a shot's other takes use", () => {
  const shot = { ...casting("kite"), takes: [casting("lime")] }
  const from = film(material("kite", made("a")), material("lime", made("b")), ...shotSlide("one", shot))
  expect(names(pasted(from, ["one"], film()).after)).toEqual(["kite", "lime"])
})

it("leaves a different material of the same name alone, and the pasted shot still shows its own", () => {
  const from = film(material("kite", made("a")), ...shotSlide("one", casting("kite")))
  const into = film(material("kite", made("c")), ...shotSlide("two", casting("kite")))
  const { after, casts } = pasted(from, ["one"], into)
  expect(filmOf(after)).toEqual({ "material.kite": made("c"), "material.kite-2": made("a") })
  expect(casts).toEqual(["kite-2"])
  expect(castsOn(after, slide("two"))).toEqual(["kite"])
  const again = pasted(from, ["one"], after)
  expect(names(again.after)).toEqual(["kite", "kite-2"])
  expect(again.casts).toEqual(["kite-2"])
})

it("does not give a pasted material a name that another shot still uses for one that is gone", () => {
  const from = film(material("kite", made("a")), ...shotSlide("one", casting("kite")))
  const { after, casts } = pasted(from, ["one"], film(...shotSlide("two", casting("kite"))))
  expect(names(after)).toEqual(["kite-2"])
  expect(casts).toEqual(["kite-2"])
})

it("does not show the other film's material in place of one that was already gone", () => {
  const from = film(material("lime", made("a")), ...shotSlide("one", casting("kite")))
  const { after, casts } = pasted(from, ["one"], film(material("kite", made("c"))))
  expect(names(after)).toEqual(["kite"])
  expect(casts).not.toContain("kite")
})

const nested = () =>
  film(
    material("screen", showing(slide("shown"))),
    material("kite", made("a")),
    ...shotSlide("shown", casting("kite")),
    ...shotSlide("one", casting("screen")),
  )

it("brings a shot that a material shows, left out of the playing film, with its own materials", () => {
  const into = film(material("kite", made("c")))
  const { after, writes, casts } = pasted(nested(), ["one"], into)
  expect(casts).toEqual(["screen"])
  const shown = after.nodes.get(filmOf(after)!["material.screen"].from.shot)
  expect(shown).toMatchObject({ type: "slide", skipped: true })
  expect(castsOn(after, shown!.id)).toEqual(["kite-2"])
  expect(slidesOf(after)).toHaveLength(slidesOf(into).length + 2)
  expect(slidesOf(after).at(-1)!.id).toBe(shown!.id)
  expect(filmMediaIn(writes)).toEqual([media("a")])
})

it("uses the shot already there when the same shot is pasted twice", () => {
  const once = pasted(nested(), ["one"], film()).after
  const { after, casts } = pasted(nested(), ["one"], once)
  expect(slidesOf(after)).toHaveLength(slidesOf(once).length + 1)
  expect(names(after)).toEqual(["kite", "screen"])
  expect(casts).toEqual(["screen"])
})

it("points a material at the pasted copy when the shot it shows is pasted beside it", () => {
  const { after, writes } = pasted(nested(), ["shown", "one"], film())
  const roots = slidesOf(after).slice(-2)
  expect(filmOf(after)!["material.screen"].from.shot).toBe(roots[0]!.id)
  expect(writes.some(({ prop }) => prop === "skipped")).toBe(false)
})

it("adds no material when a shot is pasted in its own film, even after the material was changed", () => {
  const from = nested()
  const changed = landed(from, [
    material("kite", made("d")),
    material("screen", { ...showing(slide("shown")), thick: 1 }),
  ])
  const { after, casts } = pasted(from, ["one"], changed, true)
  expect(filmOf(after)).toEqual(filmOf(changed))
  expect(casts).toEqual(["screen"])
  expect(slidesOf(after)).toHaveLength(slidesOf(from).length + 1)
})

it("knows a shown shot again when a line in it ends on a layer", () => {
  const geometry = {
    kind: "line",
    start: { node: block("shown"), site: "r" },
    end: { x: 900, y: 900 },
    route: "straight",
    arrows: ["none", "arrow"],
  } as const
  const line = nodeId("l:1")
  const from = landed(nested(), [
    { node: line, prop: "type", value: "shape" },
    { node: line, prop: "parent", value: place(slide("shown"), orderKeyBetween(null, null)) },
    { node: line, prop: "box", value: box(0) },
    { node: line, prop: "geometry", value: geometry },
  ])
  const first = pasted(from, ["one"], film()).after
  expect(names(pasted(from, ["one"], first).after)).toEqual(["kite", "screen"])
})

it("does not show the other film's material when its own film holds none", () => {
  const from = film(...shotSlide("one", casting("kite")))
  expect(pasted(from, ["one"], film(material("kite", made("c")))).casts).not.toContain("kite")
})

it("brings back a material deleted since the copy, and shows the shot that is still there", () => {
  const from = nested()
  const cleared = landed(from, [material("screen", null)])
  const { after, casts } = pasted(from, ["one"], cleared, true)
  expect(slidesOf(after)).toHaveLength(slidesOf(from).length + 1)
  const [cast] = casts
  expect(filmOf(after)![`material.${cast!}`].from.shot).toBe(slide("shown"))
})

it.each([["one"], ["shown", "one"]])(
  "clips a film to what the copied shots need, and pastes the same from the clip: %s",
  (...copied) => {
    const from = landed(nested(), [...shotSlide("two", casting("kite"))])
    const clip = clipping({ view: from, roots: copied.map(slide) })
    expect(clip.nodes.has(slide("two"))).toBe(false)
    expect(slidesOf(clip).map(({ id }) => id)).toEqual([slide("one"), slide("shown")])
    expect(readFold(JSON.parse(JSON.stringify(foldToJson(clip))))?.children).toEqual(clip.children)
    const start = minted
    const whole = pasted(from, copied, film(material("kite", made("c")))).writes
    minted = start
    expect(pasted(clip, copied, film(material("kite", made("c")))).writes).toEqual(whole)
  },
)

it("takes the whole paste back in one undo", () => {
  const into = film(material("kite", made("c")))
  const { after, writes } = pasted(nested(), ["one"], into)
  const back = invert(into, after, { ...edited(into, writes), once: "step" } as never)
  const undone = landed(after, back)
  expect(filmOf(undone)).toEqual(filmOf(into))
  expect(slidesOf(undone).map(({ id }) => id)).toEqual(slidesOf(into).map(({ id }) => id))
})

it("changes nothing about a paste into a deck", () => {
  const from = film(material("kite", made("a")), ...shotSlide("one", casting("kite")))
  const { writes } = pasteWrites({ view: from, roots: [slide("one")] }, sampleDeck(), ids.row, mint)
  expect(filmMediaIn(writes)).toEqual([])
})
