import { describe, expect, it } from "vitest"
import { canvas } from "./testing/draw-canvas.js"

const { run, view } = await canvas()

const page = (inside: string) => `<svg viewBox="0 0 1000 1000">${inside}</svg>`
const box = `<rect width="100" height="100"/>`
const tools = `const box = ${JSON.stringify(box)}
const times = (count, part) => Array.from({ length: count }, (_, i) => part(i)).join("")
const random = () => {
  let seed = 7
  return (most) => Math.round(((seed = (seed * 48271) % 2147483647) / 2147483647) * most)
}
const scribble = (points) => {
  const next = random()
  return "M0 0" + times(points, () => "L" + next(1000) + " " + next(1000))
}
const loops = (curves) => {
  const next = random()
  const far = () => next(4000) + " "
  return "M500 500" + times(curves, () => "C" + far() + far() + far() + far() + next(1000) + " " + next(1000))
}`

async function made(code: string) {
  const layers = view().nodes.size
  const answer = await run(`${tools}\ndraw({parent, svg: ${code}})`)
  return { ok: answer.ok, note: String(answer.fields.note), added: view().nodes.size - layers }
}
const sent = (svg: string) => made(JSON.stringify(svg))

const outside = /must point at an id inside this svg.*Nothing outside it is read/
const foreign = /draw cannot hold this element/
describe("an SVG that tries to run or reach something", () => {
  it.each([
    ["a script", `<script>alert(1)</script>${box}`, foreign],
    ["a foreignObject", `<foreignObject width="9" height="9"><iframe src="x"/></foreignObject>`, foreign],
    ["a link", `<a href="javascript:alert(1)">${box}</a>`, foreign],
    ["an animation", `<rect width="9" height="9"><animate attributeName="x" to="1"/></rect>`, foreign],
    ["a picture from a server", `<image href="https://example.com/x.png" width="9" height="9"/>`, foreign],
    ["a style sheet", `<style>@import url(https://example.com/x.css)</style>${box}`, foreign],
    ["an event handler", `<rect width="9" height="9" onload="alert(1)"/>`, /cannot hold "onload"/],
    ["an event handler on a group", `<g onClick="alert(1)">${box}</g>`, /cannot hold "onClick"/],
    ["use of another file", `<use href="https://example.com/x.svg#a"/>`, outside],
    ["use of a local file", `<use xlink:href="file:///etc/passwd#a"/>`, outside],
    ["use of a data address", `<use href="data:image/svg+xml,x"/>`, outside],
    ["a fill from another file", `<rect width="9" height="9" style="fill: url(//example.com/#g)"/>`, outside],
    ["a clip from another file", `<g clip-path="url(https://example.com/#c)">${box}</g>`, outside],
    ["a filter from another file", `<g filter="url(https://example.com/#f)">${box}</g>`, outside],
  ])("refuses %s and says which element holds it", async (_, inside, why) => {
    const { ok, note, added } = await sent(page(inside))
    expect({ ok, added }).toEqual({ ok: false, added: 0 })
    expect(note).toMatch(why)
    expect(note).toMatch(/svg\. <\w+/)
  })

  it.each([
    [`<!DOCTYPE svg [<!ENTITY a "aaaa"><!ENTITY b "&a;&a;&a;">]><svg><title>&b;</title>${box}</svg>`],
    [`<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg><title>&x;</title>${box}</svg>`],
    [`<svg><title>&x;</title>${box}</svg>`],
  ])("refuses entities of its own: %s", async (svg) => {
    const { ok, note } = await sent(svg)
    expect(ok).toBe(false)
    expect(note).toMatch(/The markup breaks at|has a bare &|holds a bare &/)
  })
})

describe("an SVG that asks for too much work", () => {
  it.each([
    [
      "repeats that multiply",
      '`<defs><g id="a0">${box}</g>${times(9, (i) => `<g id="a${i + 1}">${times(10, () => `<use href="#a${i}"/>`)}</g>`)}</defs><use href="#a9"/>`',
      /<use>: one draw paints at most 10,000 elements/,
    ],
    [
      "use inside use, thousands deep",
      '`<defs><g id="c0">${box}</g>${times(4000, (i) => `<g id="c${i + 1}"><use href="#c${i}"/></g>`)}</defs><use href="#c4000"/>`',
      /<use>: use inside use goes at most 64 deep/,
    ],
    ["a group that uses itself", '`<g id="a"><use href="#a"/></g>`', /holds this same use/],
    [
      "a gradient that points at itself",
      '`<linearGradient id="g" href="#g"/><rect width="9" height="9" fill="url(#g)"/>`',
      /leads back to itself/,
    ],
    ["groups thousands deep", '"<g>".repeat(5000) + box + "</g>".repeat(5000)', /nested up to 256 deep/],
    ["too many elements", '"<g/>".repeat(10001)', /10,000 elements/],
    ["too many characters", '" ".repeat(1000001) + box', /one draw takes 1,000,000/],
    [
      "a path of 700,000 characters",
      '`<path id="Long" d="M0 0${"L9 9".repeat(175000)}"/>`',
      /<path id="Long">: "d" has 700,004 characters, and it takes 100,000/,
    ],
    [
      "a path of too many points",
      '`<path id="Dense" d="M0 0${times(20000, (i) => `L${i % 9} 9`)}"/>`',
      /<path id="Dense"> has 20,001 points, and one shape with points like these holds about .* \(64,000 characters of path\)/,
    ],
    [
      "a clip that crosses itself millions of times",
      '`<clipPath id="c"><path d="${scribble(9000)}Z"/></clipPath><rect width="900" height="900" clip-path="url(#c)"/>`',
      /too many to clip or outline/,
    ],
    [
      "a wide flat-ended scribble",
      '`<path id="Ink" fill="none" stroke="red" stroke-width="9" stroke-linecap="butt" d="${scribble(9000)}"/>`',
      /<path id="Ink">: .*too many to clip or outline/,
    ],
    [
      "40 looping curves under a wide flat stroke",
      '`<path id="Loops" fill="none" stroke="red" stroke-width="60" stroke-linecap="butt" d="${loops(40)}"/>`',
      /<path id="Loops">: .*too many to clip or outline/,
    ],
    [
      "1,500 lines drawn 20,000 px wide",
      '`<path id="Slab" fill="none" stroke="red" stroke-width="20000" d="${scribble(1500)}"/>`',
      /<path id="Slab">: .*too many to clip or outline/,
    ],
    [
      "a clip of 9,000 circles",
      '`<clipPath id="c">${times(9000, (i) => `<circle cx="${(i * 97) % 900}" cy="${(i * 61) % 900}" r="9"/>`)}</clipPath><rect width="900" height="900" clip-path="url(#c)"/>`',
      /<clipPath id="c">: .*too many to clip or outline/,
    ],
    [
      "one filter that doubles itself 60 times",
      '`<filter id="f">${times(60, (i) => { const from = i === 0 ? "SourceGraphic" : "a"; return `<feMerge result="a"><feMergeNode in="${from}"/><feMergeNode in="${from}"/></feMerge>` })}</filter><rect width="9" height="9" filter="url(#f)"/>`',
      /<filter id="f">.*32 copies over each other, and a filter takes 16/,
    ],
    [
      "filters inside filters",
      '`<filter id="f"><feDropShadow dx="1" stdDeviation="1"/></filter>${"<g filter=\\"url(#f)\\">".repeat(60)}${box}<circle r="50"/>${"</g>".repeat(60)}`',
      /the filters copy more than 20,000 layers/,
    ],
    [
      "900 uses of a path of 1,500 points",
      '`<defs><path id="p" d="${scribble(1500)}Z"/></defs>${times(900, (i) => `<use href="#p" x="${i}"/>`)}`',
      /the drawing adds more than 3 MB to the deck by here.*repeat fewer shapes/,
    ],
    [
      "a long transform",
      '`<g transform="${"a(".repeat(200000)}">${box}</g>`',
      /<g>: "transform" has 400,000 characters, and it takes 4,096/,
    ],
    [
      "thousands of gradient stops",
      '`<linearGradient id="g">${times(4500, (i) => `<stop offset="${i / 4500}"/>`)}</linearGradient><rect width="9" height="9" fill="url(#g)"/>`',
      /<linearGradient id="g">: It has 4500 stops, and a gradient takes 256/,
    ],
    [
      "9,000 repeats of a path of arcs that go nowhere, in a clip",
      '`<defs><path id="p" d="M0 0${"A1 1 0 0 1 0 0".repeat(7000)}L9 9L0 9Z"/></defs><clipPath id="c">${times(9000, (i) => `<use href="#p" x="${i % 900}"/>`)}</clipPath><rect width="900" height="900" clip-path="url(#c)"/>`',
      /<path id="p">: .*too many to clip or outline/,
    ],
    [
      "9,000 repeats of a path that is mostly spaces",
      '`<defs><path id="p" d="M0 0${" ".repeat(99000)}L9 9L0 9Z"/></defs><clipPath id="c">${times(9000, (i) => `<use href="#p" x="${i % 900}"/>`)}</clipPath><rect width="900" height="900" clip-path="url(#c)"/>`',
      /<path id="p">: .*too many to clip or outline/,
    ],
    [
      "9,000 repeats of a shape turned 500 times",
      '`<defs><path id="p" transform="${"scale(1)".repeat(500)}" d="M0 0L9 9L0 9Z"/></defs><clipPath id="c">${times(9000, (i) => `<use href="#p" x="${i % 900}"/>`)}</clipPath><rect width="900" height="900" clip-path="url(#c)"/>`',
      /<path id="p">: .*too many points or transforms/,
    ],
    ["comments that never close", '"<!--".repeat(240000)', /The markup breaks/],
  ])("refuses %s, and says what the limit is", async (_, code, why) => {
    const { ok, note, added } = await made(`'<svg viewBox="0 0 1000 1000">' + (${code}) + "</svg>"`)
    expect(note).toMatch(why)
    expect({ ok, added }).toEqual({ ok: false, added: 0 })
  })

  it.each([
    ["past the number range", `<rect width="1e999" height="9"/>`],
    ["at the edge of it", `<rect x="-1e308" width="1e308" height="1e308"/>`],
    ["scaled past it", `<g transform="scale(1e200)"><g transform="scale(1e200)">${box}</g></g>`],
    ["scaled to nothing", `<g transform="scale(1e-300)">${box}</g>`],
    ["in a path", `<path d="M1e999 0L10 1e308L-1e308 5Z"/>`],
    ["on an arc", `<path d="M0 0A1e300 1e300 0 0 1 10 10Z"/>`],
    ["a million pixels wide", `<rect width="1e7" height="1e7"/>`],
    [
      "far off on both sides",
      `<g id="G"><rect x="-6e5" width="9" height="9"/><rect x="6e5" width="9" height="9"/></g>`,
    ],
    ["for a stroke a million pixels wide", `<path d="M0 0H9" stroke="red" stroke-width="3e6" stroke-linecap="round"/>`],
  ])("refuses a number %s", async (_, inside) => {
    const { ok, note } = await sent(page(inside))
    expect(ok).toBe(false)
    expect(note).toMatch(/Nothing in it is visible|complete path commands|more than 500,000 px/)
  })

  it("holds a huge blur and a gradient that repeats a million times to sizes a deck can keep", async () => {
    const tiny = `<radialGradient id="g" r="1e-9" spreadMethod="repeat"><stop/><stop offset="1" stop-opacity="0"/></radialGradient>`
    const blur = `<filter id="f"><feGaussianBlur stdDeviation="1e300"/></filter>`
    const { ok } = await sent(
      page(
        `${tiny}${blur}<rect width="900" height="900" fill="url(#g)"/><rect width="9" height="9" filter="url(#f)"/>`,
      ),
    )
    expect(ok).toBe(true)
    for (const { props } of [...view().nodes.values()] as unknown as { props?: object }[])
      expect(JSON.stringify(props) ?? "").not.toMatch(/NaN|Infinity|:null/)
  })
})
