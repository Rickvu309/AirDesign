import { expect, it } from "vitest"
import { canvas } from "./testing/draw-canvas.js"

const inset = { x: 200, y: 200, w: 400, h: 400 }

async function leftOf(art: string, options: object = { box: inset }) {
  const { run } = await canvas()
  const answer = await run(
    `draw({parent, ...${JSON.stringify({ svg: `<svg viewBox="0 0 100 100">${art}</svg>`, ...options })}})`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  return (answer.fields.result as { left?: readonly string[] }).left
}

it("names each part that runs out of the viewBox, once, with its share and its edges", async () => {
  expect(
    await leftOf(`<g id="Boat"><rect id="Hull" x="80" y="60" width="40" height="20"/></g><rect width="50" height="50"/>
      <g id="Scene"><rect width="60" height="60"/><g id="Tail"><rect x="20" y="-30" width="40" height="40"/></g></g>`),
  ).toEqual([
    `"Boat" (50% past the right), "Tail" (75% past the top): cropped at the edge of the viewBox. Move it in or widen the viewBox if it should show.`,
  ])
})

it("names large shapes without an id by tag and position, and lets a background bleed", async () => {
  expect(await leftOf(`<rect id="Sky" x="-2" y="-2" width="104" height="104"/>`)).toBeUndefined()
  expect(
    await leftOf(
      `<rect width="50" height="50"/><circle cx="110" cy="50" r="20"/><path d="M200 0H220V20Z"/><path d="M10 -20V-5" stroke="red"/>`,
    ),
  ).toContainEqual(
    expect.stringMatching(/^<circle> at 90,30, <path> at 200,0, <path> at 10,-20: cropped at the edge of the viewBox/),
  )
})

it("says nothing of shading that its form already hides", async () => {
  expect(
    await leftOf(`<defs><filter id="f"><feGaussianBlur stdDeviation="4"/></filter><clipPath id="c"><circle cx="50" cy="50" r="50"/></clipPath></defs>
      <g id="Ball" clip-path="url(#c)"><circle cx="50" cy="50" r="50"/><path id="Shade" d="M90 0H200V100H90Z" filter="url(#f)"/></g>`),
  ).toBeUndefined()
})

it("says nothing of art that bleeds past the slide's own edge, and still names what an inner edge cuts", async () => {
  const art = `<rect width="50" height="50"/><g id="Hill"><rect x="-60" y="40" width="80" height="30"/></g><circle cx="110" cy="50" r="20"/>`
  expect(await leftOf(art, { box: { x: 0, y: 0, w: 1080, h: 1080 } })).toEqual([
    expect.stringMatching(/^<circle> at 90,30: cropped/),
  ])
  const full = { viewBox: "0 0 1920 1080", box: { x: 0, y: 0, w: 1920, h: 1080 } }
  const { run } = await canvas()
  const wide = `<svg viewBox="${full.viewBox}"><g id="Hill"><rect x="-900" y="900" width="1200" height="900"/></g><circle cx="2000" cy="50" r="90"/></svg>`
  for (const box of [full.box, undefined]) {
    const answer = await run(`draw({parent, ...${JSON.stringify({ svg: wide, box })}})`)
    expect(answer.fields.result).not.toHaveProperty("left")
  }
})

it("tells what was cropped in the call's own note when the script returns nothing of it", async () => {
  const { run } = await canvas()
  const svg = `<svg viewBox="0 0 100 100"><g id="Mill"><rect x="20" y="-30" width="40" height="80"/></g></svg>`
  const art = `draw({ parent, svg: ${JSON.stringify(svg)}, box: ${JSON.stringify(inset)} })`
  const cropped = /A drawing is cut off. "Mill" \(38% past the top\): cropped at the edge of the viewBox/
  expect((await run(`${art}; "done"`)).fields.note).toMatch(cropped)
  for (const quiet of [
    art,
    `JSON.stringify(${art})`,
    `print(${art}.left); "done"`,
    `const { id } = ${art}; remove({ target: id }); "done"`,
    `const art = ${art}; draw({ ...art.space, target: art.parts.Mill, svg: '<rect x="20" y="20" width="40" height="40"/>' }); "done"`,
  ])
    expect((await run(quiet)).fields.note, quiet).not.toMatch(cropped)
})
