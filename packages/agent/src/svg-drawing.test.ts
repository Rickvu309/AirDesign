import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { artOf } from "./svg-drawing.js"
import { mostWork, readSvg } from "./svg-sheet.js"
import { canvas } from "./testing/draw-canvas.js"
import { navy, shortNavy, teal } from "./testing/svg-colors-art.js"

type Drawn = {
  readonly id: string
  readonly parts: Record<string, string>
  readonly space: object
  readonly left?: readonly string[]
}

async function board() {
  const { run, node, view } = await canvas()
  const draw = async (svg: string, options = {}) => {
    const answer = await run(`draw({parent, ...${JSON.stringify({ svg, ...options })}})`)
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    return answer.fields.result as Drawn
  }
  const kids = (id: string) => doom.childrenOf(view(), id as doom.NodeId)
  const box = (id: string) => doom.propOf(node(id), "box")!
  return { run, node, view, draw, kids, box }
}

const at = (x: number, y: number, w: number, h: number) => ({
  x: expect.closeTo(x, 1),
  y: expect.closeTo(y, 1),
  w: expect.closeTo(w, 1),
  h: expect.closeTo(h, 1),
})

it("fits the viewBox into the box and answers the layer each id became", async () => {
  const { draw, node, kids } = await board()
  const art = await draw(
    `<svg viewBox="0 0 100 100"><title>Cat</title>
      <g id="Body" fill="teal"><rect id="Torso" x="10" y="20" width="40" height="30" rx="5"/>
        <g><circle cx="80" cy="50" r="10" style="fill: accent1; stroke: ${shortNavy}; stroke-width: 2"/></g></g>
      <path id="Tail" d="M10 90h20" stroke="text-20"/></svg>`,
    { box: { x: 200, y: 100, w: 400, h: 200 }, name: "Cat" },
  )
  expect(node(art.id)).toMatchObject({
    type: "frame",
    name: "Cat",
    box: at(320, 140, 160, 140),
  })
  expect(Object.keys(art.parts)).toEqual(["Body", "Torso", "Tail"])
  expect(kids(art.id).map(({ id }) => id)).toEqual([art.parts.Body, art.parts.Tail])
  expect(node(art.parts.Body!)).toMatchObject({
    type: "frame",
    name: "Body",
    box: at(0, 0, 160, 80),
  })
  expect(node(art.parts.Torso!)).toMatchObject({
    box: at(0, 0, 80, 60),
    geometry: { kind: "rect" },
    radius: 10,
    fills: [{ color: teal }],
  })
  expect(kids(art.parts.Body!)[1]).toMatchObject({
    fills: [{ color: { var: "accent1" } }],
    strokes: [{ color: navy }],
    stroke: { weight: 4, align: "center" },
  })
  expect(node(art.parts.Tail!)).toMatchObject({
    strokes: [{ color: { var: "text", tint: -0.2 } }],
    stroke: { weight: 2 },
  })
  expect(art.left).toBeUndefined()
})

it("bakes turns, mirrors and reuse into the outline, in slide pixels without a box", async () => {
  const { draw, box } = await board()
  const { parts, id } = await draw(`<defs><g id="arm"><path d="M0 0L30 10L0 20Z"/></g></defs>
    <use id="Left arm" href="#arm" x="100" y="100"/>
    <use id="Right arm" xlink:href="#arm" transform="translate(300 100) scale(-1 1)"/>
    <rect id="Turned" x="400" y="100" width="40" height="10" transform="rotate(90 400 100)"/>`)
  const { x, y } = box(id)
  const place = (key: string) => ({
    ...box(parts[key]!),
    x: box(parts[key]!).x + x,
    y: box(parts[key]!).y + y,
  })
  expect(place("Left arm")).toMatchObject(at(100, 100, 30, 20))
  expect(place("Right arm")).toMatchObject(at(270, 100, 30, 20))
  expect(place("Turned")).toMatchObject(at(390, 100, 10, 40))
})

it("cuts a clip-path into the shapes, stroke ends included", async () => {
  const { draw, box, kids } = await board()
  const { parts } = await draw(`<defs><clipPath id="c"><rect x="100" y="100" width="50" height="50"/></clipPath></defs>
    <g id="Cut" clip-path="url(#c)"><circle cx="100" cy="100" r="40"/><path d="M80 120h200" stroke="red" stroke-width="10"/>
      <rect x="110" y="110" width="5" height="5"/><rect x="500" y="110" width="5" height="5"/></g>`)
  expect(box(parts.Cut!)).toMatchObject(at(0, 0, 50, 40))
  expect(kids(parts.Cut!).map((each) => doom.propOf(each, "box"))).toMatchObject([
    at(0, 0, 40, 40),
    at(0, 15, 50, 10),
    at(10, 10, 5, 5),
  ])
})

async function worked(svg: string): Promise<{ readonly work: number; readonly told: readonly string[] }> {
  const told: string[] = []
  const { theme, size } = doom.deckOf((await canvas()).view())
  const sheet = readSvg(
    { refuse: () => expect.unreachable(), slowest: (part) => told.push(part) },
    { svg, theme, size, fades: false },
  )
  artOf(sheet, { ...sheet.root, name: "g" }, { matrix: [1, 0, 0, 1, 0, 0], look: {}, clip: undefined, within: [] })
  return { work: sheet.work, told }
}

it("draws a wide stroke along a rough coast in little work when nothing clips it", async () => {
  const coast = Array.from({ length: 240 }, (_, i) => {
    const [turn, reach] = [(i * Math.PI) / 120, 300 + 60 * Math.sin(i * 2.4)]
    return `${i === 0 ? "M" : "L"}${(900 + 1.6 * reach * Math.cos(turn)).toFixed(1)} ${(500 + reach * Math.sin(turn)).toFixed(1)}`
  }).join("")
  const ring = `<path d="${coast}Z" fill="none" stroke="teal" stroke-width="170" stroke-linejoin="round"/>`
  expect((await worked(`<svg>${ring}</svg>`)).work).toBeLessThan(mostWork / 100)
})

it("gives a group its own opacity, and keeps holes and long outlines in one layer", async () => {
  const { draw, node, kids } = await board()
  const long = Array.from({ length: 900 }, (_, i) => `L${String(i)} ${String(200 + (i % 7) * 9)}`).join("")
  const { id, parts } = await draw(`<g opacity=".5"><rect width="9" height="9"/><rect x="4" width="9" height="9"/></g>
    <path id="Ring" fill-rule="evenodd" d="M0 0H50V50H0Z M10 10H40V40H10Z"/><path id="Grass" d="M0 400${long}V400Z"/>`)
  expect(kids(id)[0]).toMatchObject({ type: "frame", opacity: 0.5 })
  expect(node(parts.Ring!)).toMatchObject({
    geometry: { fillRule: "evenodd" },
  })
  const { geometry } = node(parts.Grass!) as {
    geometry: Extract<doom.Geometry, { kind: "path" }>
  }
  expect(doom.pathSegments([geometry.d, ...geometry.more!].join(""))).toHaveLength(903)
})

it("crops a drawing that runs past its viewBox", async () => {
  const { draw, node } = await board()
  const { id } = await draw(`<svg viewBox="0 0 100 100"><circle cx="100" cy="50" r="30"/></svg>`)
  expect(node(id)).toMatchObject({ box: at(420, 0, 1080, 1080), clip: true })
})

it.each([
  [`<text id="Hi">Hi</text>`, /<text id="Hi">.*insert\(\{ kind: "text"/],
  [`<image href="https://a.test/a.png"/>`, /<image>.*picture/],
  [`<g filter="url(#blur)"><rect width="9" height="9"/></g>`, /<g>.*#blur.*no filter/],
  [`<defs><pattern id="p"/></defs>`, /<pattern id="p">.*use/],
  [`<style>.a{fill:red}</style>`, /<style>.*each element/],
  [`<foreignObject/>`, /<foreignObject>.*path/],
  [`<rect id="Box" width="9" height="9" fill="blurple"/>`, /<rect id="Box">.*blurple/],
  [`<path id="P" d="M0 0L5"/>`, /<path id="P">.*d must/],
  [`<use href="https://a.test/a.svg#x"/>`, /<use>.*inside this svg/],
  [`<rect width="9" height="9" fill="url(#gone)"/>`, /#gone.*Each draw reads only its own svg.*defs/],
  [`<g id="a"><use href="#a"/></g>`, /<use>.*holds this same use/],
  [`<g transform="spin(4)"><rect width="9" height="9"/></g>`, /<g>.*transform/],
  [`<g><rect width="9" height="9"></g>`, /<\/g> closes.*<rect> is still open/],
  [`<g><rect width="9" height="9"/>`, /<\/svg> closes.*<g> is still open/],
  [`<svg><g id="Arm"><rect width="9" height="9"/></g>`, /<svg> is never closed/],
  [`<svg><rect width="9" height="9"/></svg></g>`, /<\/g> closes.*closed already/],
  [`<path d="M0 0L9 9" x="1" id="Rim" x="2"/>`, /<path id="Rim"> has x twice, at "x=/],
  [`<path id="Rim" d="M0 0L9 9 fill="red"/>`, /<path id="Rim"> has a broken attribute at or after d, at "red/],
  [`<rect id="Lid" width=9 height="9"/>`, /<rect id="Lid"> has a broken attribute at or after width, at "width=9/],
  [`<rect id="A & B" width="9" height="9"/>`, /<rect id="A & B"> has a bare & in id/],
  [`<title>Salt & pepper</title>`, /<title> holds a bare & at "& pepper/],
  [`<defs><rect width="9" height="9"/></defs>`, /visible/],
])("refuses %s, naming what to change", async (svg, note) => {
  const { run, view } = await board()
  const before = view()
  const { ok, fields } = await run(`draw({parent, svg: ${JSON.stringify(svg)}})`)
  expect(ok).toBe(false)
  expect(fields).toMatchObject({
    refusal: "field",
    field: "svg",
    note: expect.stringMatching(note),
  })
  expect(view()).toBe(before)
})

it("tells which shape has taken the longest, for a script stopped while it draws", async () => {
  const teeth = Array.from({ length: 60 }, (_, i) => `L${String(i * 6)} ${String((i % 2) * 30)}`).join("")
  const { told } = await worked(
    `<svg><clipPath id="c"><circle cx="200" cy="15" r="60"/></clipPath><path id="Coast" d="M0 0${teeth}" stroke="red" stroke-width="40" clip-path="url(#c)"/><rect id="Lid" width="9" height="9"/></svg>`,
  )
  expect(told.at(-1)).toMatch(/^<path id="Coast"> \(\d+ ms of drawing\)$/)
})

it("fits a viewBox to the slide without a box, so drawings that share one line up and redraw in place", async () => {
  const { draw, box, run } = await board()
  const wheel = (cx: number) =>
    `<svg viewBox="0 0 192 108"><circle id="Wheel" cx="${String(cx)}" cy="60" r="10"/></svg>`
  const [first, second] = [await draw(wheel(40)), await draw(wheel(90), { box: { x: 0, y: 0, w: 1920, h: 1080 } })]
  expect(box(first.id)).toMatchObject(at(300, 500, 200, 200))
  expect(box(second.id)).toMatchObject(at(800, 500, 200, 200))
  const inner = `<svg viewBox="0 0 192 108"><circle cx="45" cy="60" r="10"/></svg>`
  const redraw = { ...first.space, target: first.parts.Wheel, svg: inner }
  const { result } = (await run(`draw(${JSON.stringify(redraw)})`)).fields as { result: Drawn }
  const [part, frame] = [box(result.id), box(first.id)]
  expect([frame.x + part.x, frame.y + part.y]).toEqual([expect.closeTo(350, 1), expect.closeTo(500, 1)])
})

it("keeps slide pixels for svg with no viewBox, and a frame's own pixels inside a frame", async () => {
  const { draw, box } = await board()
  const plain = await draw(`<rect x="30" y="40" width="50" height="60"/>`)
  expect(box(plain.id)).toMatchObject(at(30, 40, 50, 60))
  const nested = await draw(`<svg viewBox="0 0 10 10"><rect x="2" y="2" width="5" height="5"/></svg>`, {
    parent: plain.id,
  })
  expect(box(nested.id)).toMatchObject(at(2, 2, 5, 5))
})

it("keeps flat, square and round stroke ends, and says when it rounds ends nobody asked for", async () => {
  const { draw, box } = await board()
  const line = (ends: string) =>
    draw(`<path id="Line" d="M100 100H200" fill="none" stroke="teal" stroke-width="20" ${ends}/>`)
  const flat = await line(`stroke-linecap="butt"`)
  expect(box(flat.parts.Line!)).toMatchObject({ w: expect.closeTo(100, 1), h: expect.closeTo(20, 1) })
  const square = await line(`stroke-linecap="square"`)
  expect(box(square.parts.Line!)).toMatchObject({ w: expect.closeTo(120, 1), h: expect.closeTo(20, 1) })
  const round = await line(`stroke-linecap="round"`)
  expect([flat.left, square.left, round.left]).toEqual([undefined, undefined, undefined])
  expect((await line("")).left).toEqual([expect.stringMatching(/<path id="Line">: the stroke has round ends.*butt/)])
})

it("keeps mitred and bevelled corners that are asked for", async () => {
  const { draw, box, kids } = await board()
  const corner = (join: string) =>
    draw(
      `<path id="Corner" d="M100 200L200 100L300 200" fill="none" stroke="teal" stroke-width="40" stroke-linecap="butt" stroke-linejoin="${join}"/>`,
    )
  const tall = async (join: string) => {
    const { id, parts } = await corner(join)
    expect(kids(id)).toHaveLength(1)
    return box(parts.Corner!).h
  }
  expect((await tall("miter")) - (await tall("bevel"))).toBeCloseTo(20 * Math.SQRT2 - 20 * Math.SQRT1_2, 0)
})

it("says a dashed stroke takes the deck's own pattern", async () => {
  const { draw, node } = await board()
  const { parts, left } = await draw(
    `<path id="Dash" d="M0 0H200" stroke="teal" stroke-width="4" stroke-dasharray="20 6"/>`,
  )
  expect(node(parts.Dash!)).toMatchObject({ stroke: { dash: "dash" } })
  expect(left).toEqual([expect.stringContaining("AirDesign's own dash or dot pattern")])
})

it("draws into a nested group from that group's own corner", async () => {
  const { draw, run, box, kids } = await board()
  const { parts } = await draw(`<g id="Nest"><rect x="300" y="200" width="100" height="100"/></g>`)
  const answer = await run(
    `draw({parent: ${JSON.stringify(parts.Nest)}, svg: '<rect x="10" y="20" width="30" height="30"/>'})`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  expect(box(kids(parts.Nest!).at(-1)!.id)).toMatchObject({ x: 10, y: 20 })
})
