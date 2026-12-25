import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { canvas } from "./testing/draw-canvas.js"
import { black, navy, navyBlue, shortNavy } from "./testing/svg-colors-art.js"

async function drawn(svg: string, options = {}) {
  const { run, view, node } = await canvas()
  const answer = await run(`draw({parent, ...${JSON.stringify({ svg, ...options })}})`)
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const { id, parts, left } = answer.fields.result as {
    id: string
    parts: Record<string, string>
    left?: readonly string[]
  }
  const kids = (key: string) => doom.childrenOf(view(), key as doom.NodeId)
  return { id, parts, left, node, kids, top: kids(id) }
}
const soft = (steps: string) => `<defs><filter id="f" x="-1" y="-1" width="3" height="3">${steps}</filter></defs>`
const blur = soft(`<feGaussianBlur stdDeviation="5"/>`)
const disc = `<circle id="Disc" cx="50" cy="50" r="40" fill="navy" filter="url(#f)"/>`
const layerBlur = (radius: number) => [{ kind: "layerBlur", radius: expect.closeTo(radius, 2) }]

it("blurs a shape as CSS does, by twice the deviation, scaled with its transforms", async () => {
  const { parts, node, left } = await drawn(
    `<svg viewBox="-300 -300 600 600">${blur}<g transform="rotate(30) scale(2)">${disc}</g></svg>`,
    { box: { x: 0, y: 0, w: 300, h: 300 } },
  )
  expect(node(parts.Disc!)).toMatchObject({ type: "shape", effects: layerBlur(10) })
  expect(left).toBeUndefined()
})

it("blurs a group as one frame, and names a blur wider one way", async () => {
  const { parts, node, left } = await drawn(
    `${soft(`<feGaussianBlur stdDeviation="3 9"/>`)}<g id="Mist" opacity=".5" filter="url(#f)"><rect width="50" height="50"/><rect x="20" width="50" height="50" fill="red"/></g>`,
  )
  expect(node(parts.Mist!)).toMatchObject({ type: "frame", opacity: 0.5, effects: layerBlur(2 * Math.sqrt(45)) })
  expect(left).toEqual([expect.stringMatching(/<filter id="f">.*both ways/)])
})

it("clips after the blur, so shading stays inside a form with a sharp edge", async () => {
  const { parts, node, kids, top } = await drawn(
    `${blur}<defs><clipPath id="c"><circle cx="50" cy="50" r="40"/></clipPath></defs>
    <g id="Ball" clip-path="url(#c)"><circle cx="50" cy="50" r="40" fill="gold"/>
      <path id="Shade" d="M50 10H100V100H50Z" fill="brown" filter="url(#f)"/>
      <path id="Shine" d="M10 10H40V40H10Z" fill="white" filter="url(#f)"/></g>`,
  )
  expect(top).toHaveLength(1)
  const [base, held, ...rest] = kids(parts.Ball!)
  expect([base?.type, held?.type, rest.length]).toEqual(["shape", "frame", 0])
  const [mask, shade, shine] = kids(held!.id)
  expect(held).toMatchObject({ clip: true })
  expect(mask).toMatchObject({ mask: true })
  expect(doom.propOf(mask, "box")).toMatchObject({ w: expect.closeTo(80, 1), h: expect.closeTo(80, 1) })
  expect([shade!.id, shine!.id]).toEqual([parts.Shade, parts.Shine])
  expect(node(parts.Shade!)).toMatchObject({ box: { w: 50, h: 90 }, effects: layerBlur(10) })
})

it("cuts what is drawn inside a blurred group before the blur, and needs no mask when the clip holds it all", async () => {
  const { parts, kids, node } = await drawn(
    `${blur}<defs><clipPath id="c"><rect width="30" height="100"/></clipPath><clipPath id="wide"><rect x="-500" y="-500" width="2000" height="2000"/></clipPath></defs>
    <g clip-path="url(#wide)"><g id="Soft" filter="url(#f)"><rect clip-path="url(#c)" width="90" height="50"/></g></g>`,
  )
  expect(node(parts.Soft!)).toMatchObject({ effects: layerBlur(10) })
  expect(kids(parts.Soft!).map((each) => doom.propOf(each, "box"))).toMatchObject([{ w: 30, h: 50 }])
})

const classic = `<feGaussianBlur in="SourceAlpha" stdDeviation="4"/><feOffset dx="3" dy="6" result="o"/>`
const onto = `<feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>`
it.each([
  [`<feDropShadow dx="3" dy="6" stdDeviation="4" flood-color="${shortNavy}" flood-opacity=".4"/>`, navy, 0.4],
  [
    `${classic}<feFlood flood-color="${shortNavy}" flood-opacity=".4"/><feComposite in2="o" operator="in"/>${onto}`,
    navy,
    0.4,
  ],
  [`${classic}<feComponentTransfer><feFuncA type="linear" slope=".4"/></feComponentTransfer>${onto}`, black, 0.4],
  [`${classic}<feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .4 0"/>${onto}`, black, 0.4],
])("reads a drop shadow: %s", async (steps, color, opacity) => {
  const { parts, node, left } = await drawn(soft(steps) + disc)
  expect(node(parts.Disc!)).toMatchObject({
    type: "shape",
    effects: [{ kind: "dropShadow", color, opacity, x: 3, y: 6, blur: 8, spread: 0 }],
  })
  expect(left).toBeUndefined()
})

it("casts a group's shadow, or a glow in its own colours, as a blurred copy under it", async () => {
  const body = `<rect width="50" height="50" fill="gold"/><path d="M0 0H90" stroke="red" stroke-width="4"/>`
  const cast = await drawn(
    `${soft(`<feDropShadow dx="3" dy="6" stdDeviation="4" flood-color="${shortNavy}" flood-opacity=".4"/>`)}<g id="Sign" filter="url(#f)">${body}</g>`,
  )
  const [shadow, sign] = cast.kids(cast.parts.Sign!)
  expect(shadow).toMatchObject({ name: "Shadow", opacity: 0.4, effects: layerBlur(8), box: { x: 3, y: 6 } })
  expect(cast.kids(shadow!.id)).toMatchObject([{ fills: [{ color: navy }] }, { strokes: [{ color: navy }] }])
  expect(cast.kids(sign!.id)).toHaveLength(2)
  const glow = await drawn(
    `${soft(`<feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>`)}${disc}`,
  )
  expect(glow.kids(glow.parts.Disc!)).toMatchObject([
    { name: "Glow", effects: layerBlur(8), fills: [{ color: navyBlue }] },
    { fills: [{ color: navyBlue }] },
  ])
})

it.each([
  [`<feTurbulence baseFrequency=".1"/>`, /<filter id="f">.*feTurbulence.*feGaussianBlur/],
  [`<feOffset dx="4"/><feGaussianBlur in="gone"/>`, /"feGaussianBlur" reads "gone"/],
  [``, /<filter id="f">.*nothing/],
])("refuses a filter by the step it cannot hold: %s", async (steps, note) => {
  const { run } = await canvas()
  const { ok, fields } = await run(`draw({parent, svg: ${JSON.stringify(soft(steps) + disc)}})`)
  expect([ok, fields.note]).toEqual([false, expect.stringMatching(note)])
})

it("gives a redrawn group the blur of its new markup", async () => {
  const { run, node } = await canvas()
  const group = (filter: string) => `${blur}<g id='Mist' ${filter}><rect width='50' height='50'/></g>`
  const answer = await run(
    `const art = draw({parent, svg: ${JSON.stringify(group("filter='url(#f)'"))}}); const again = draw({...art.space, target: art.parts.Mist, svg: ${JSON.stringify(group(""))}}); ({ again })`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const { again } = answer.fields.result as { again: { id: string } }
  expect(node(again.id)).toMatchObject({ type: "frame" })
  expect(doom.propOf(node(again.id), "effects") ?? []).toEqual([])
})

it.each([
  [`filter="blur(4)"`, `<feGaussianBlur stdDeviation="4"/>`],
  [`style="filter: blur(4px)"`, `<feGaussianBlur stdDeviation="4"/>`],
  [`filter="drop-shadow(3 6 4 rgb(0 0 0 / .4))"`, `<feDropShadow dx="3" dy="6" stdDeviation="4" flood-opacity=".4"/>`],
  [`style="filter:drop-shadow(teal 3px 6px)"`, `<feDropShadow dx="3" dy="6" stdDeviation="0" flood-color="teal"/>`],
  [
    `color="teal" filter="drop-shadow(3px 6px 4px)"`,
    `<feDropShadow dx="3" dy="6" stdDeviation="4" flood-color="teal"/>`,
  ],
  [`filter="blur(0)"`, `<feGaussianBlur stdDeviation="0"/>`],
])("draws a filter function as the filter element it stands for: %s", async (given, steps) => {
  const tree = async (svg: string) => {
    const { run, view } = await canvas()
    const answer = await run(`draw({parent, svg: ${JSON.stringify(svg)}})`)
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    const { id } = answer.fields.result as { id: doom.NodeId }
    return doom
      .descendantsOf(view(), id)
      .map((node) => (["name", "box", "fills", "effects", "opacity"] as const).map((prop) => doom.propOf(node, prop)))
  }
  const art = (filter: string) =>
    `<g id="Mist" transform="scale(2)" ${filter}><rect width="50" height="50"/><rect x="20" width="50" height="50"/></g>`
  expect(await tree(art(given))).toEqual(await tree(`${soft(steps)}${art(`filter="url(#f)"`)}`))
})

it.each([
  ["grayscale(1)", /<g id="Mist">.*grayscale\(1\).*blur\(4\)/],
  ["blur(4) drop-shadow(0 2 3)", /<g id="Mist">.*one blur/],
  ["blur(5%)", /<g id="Mist">.*one length/],
  ["drop-shadow(4)", /<g id="Mist">.*drop-shadow\(x y blur colour\)/],
  ["drop-shadow(1 2 3 blurple)", /<g id="Mist">.*blurple/],
  ["soft", /<g id="Mist">.*soft/],
])("refuses filter %s, naming the element", async (filter, note) => {
  const { run } = await canvas()
  const svg = `<g id="Mist" filter="${filter}"><rect width="50" height="50"/></g>`
  const { ok, fields } = await run(`draw({parent, svg: ${JSON.stringify(svg)}})`)
  expect(ok).toBe(false)
  expect(fields.note).toMatch(note)
})
