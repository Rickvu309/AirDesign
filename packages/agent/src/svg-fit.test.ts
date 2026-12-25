import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { canvas } from "./testing/draw-canvas.js"

type Drawn = { readonly id: string; readonly parts: Record<string, string>; readonly left?: readonly string[] }

async function board() {
  const { run, node, view } = await canvas()
  const draw = async (svg: string, options = {}) => {
    const answer = await run(`draw({parent, ...${JSON.stringify({ svg, ...options })}})`)
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    return answer.fields.result as Drawn
  }
  const placed = (id: string) => {
    let { x, y, w, h } = doom.propOf(node(id), "box")!
    for (let up = doom.parentOf(node(id)); up; up = doom.parentOf(node(up.id))) {
      const box = doom.propOf(node(up.id), "box")
      x += box?.x ?? 0
      y += box?.y ?? 0
    }
    return [x, y, w, h].map((side) => Math.round(side))
  }
  return { run, node, view, draw, placed }
}

const wide = { x: 100, y: 100, w: 400, h: 200 }

it.each([
  ["", [250, 150, 50, 50]],
  [`preserveAspectRatio="xMinYMin"`, [150, 150, 50, 50]],
  [`preserveAspectRatio="xMaxYMid meet"`, [350, 150, 50, 50]],
  [`preserveAspectRatio="none"`, [200, 150, 100, 50]],
  [`preserveAspectRatio="xMidYMid slice"`, [200, 100, 100, 100]],
  [`preserveAspectRatio="xMidYMin slice"`, [200, 200, 100, 100]],
])("fits the viewBox with %j the way a browser does", async (aspect, where) => {
  const { draw, placed } = await board()
  const { parts } = await draw(
    `<svg viewBox="0 0 100 100" ${aspect}><rect id="Box" x="25" y="25" width="25" height="25"/></svg>`,
    { box: wide },
  )
  expect(placed(parts.Box!)).toEqual(where)
})

it("crops a drawing that covers its box to that box", async () => {
  const { draw, node, placed } = await board()
  const { id } = await draw(
    `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice"><rect width="100" height="100"/></svg>`,
    { box: wide },
  )
  expect([placed(id), doom.propOf(node(id), "clip")]).toEqual([[100, 100, 400, 200], true])
})

it.each([
  ["", [150, 0, 100, 200]],
  [`preserveAspectRatio="xMaxYMid"`, [300, 0, 100, 200]],
  [`preserveAspectRatio="none"`, [0, 0, 400, 200]],
])("fits a symbol with %j into the size its use gives", async (aspect, where) => {
  const { draw, placed } = await board()
  const { parts } = await draw(
    `<defs><symbol id="s" viewBox="0 0 50 100" ${aspect}><rect width="50" height="100"/></symbol></defs>
      <use id="Box" href="#s" width="400" height="200"/>`,
  )
  expect(placed(parts.Box!)).toEqual(where)
})

it("draws a colour set as the svg's background behind the rest, and names one it cannot draw", async () => {
  const { draw, view, placed } = await board()
  const dot = `<circle id="Dot" cx="50" cy="50" r="10"/>`
  const { id, left } = await draw(`<svg viewBox="0 0 100 100" style="background: teal" opacity="1">${dot}</svg>`, {
    box: wide,
  })
  const [ground] = doom.childrenOf(view(), id as doom.NodeId)
  expect(placed(ground!.id)).toEqual([100, 100, 400, 200])
  expect(left).toBeUndefined()
  const picture = await draw(`<svg viewBox="0 0 100 100" style="background: linear-gradient(red, blue)">${dot}</svg>`)
  expect(picture.left).toEqual([expect.stringMatching(/<svg>: its background is not drawn.*rect behind/)])
})

it("draws sharp corners by default, and cuts those past the miter limit", async () => {
  const { draw, placed } = await board()
  const peak = async (more: string) => {
    const { parts } = await draw(
      `<path id="Peak" d="M100 300L150 100L200 300" fill="none" stroke="teal" stroke-width="20" stroke-linecap="butt" ${more}/>`,
    )
    return placed(parts.Peak!)[1]!
  }
  const sharp = 100 - 10 * Math.hypot(4, 1)
  expect(await peak(`stroke-miterlimit="5"`)).toBeCloseTo(sharp, -0.5)
  expect(await peak("")).toBeGreaterThan(90)
  expect(await peak(`stroke-miterlimit="5" stroke-linejoin="round"`)).toBe(90)
  const { parts } = await draw(
    `<path id="Tick" d="M100 200L200 100L300 200" fill="none" stroke="teal" stroke-width="20" stroke-linecap="butt"/>`,
  )
  expect(placed(parts.Tick!)[1]).toBeCloseTo(100 - 10 * Math.SQRT2, -0.5)
})

it("says when a filter's own region would cut the blur, and not when it holds it", async () => {
  const { draw } = await board()
  const glow = (region: string) =>
    draw(
      `<filter id="f" ${region}><feGaussianBlur stdDeviation="20"/></filter><rect width="100" height="100" filter="url(#f)"/>`,
    )
  expect((await glow("")).left).toEqual([expect.stringMatching(/<filter id="f">: .*past the filter's region/)])
  expect((await glow(`x="-1" y="-1" width="3" height="3"`)).left).toBeUndefined()
})

it("refuses the drawing that would make the deck too large for an agent to read, and keeps the deck", async () => {
  const { run, view } = await board()
  const before = view()
  const { ok, fields } = await run(`const spot = (i) => "L" + (i * 7919) % 997 + ".5 " + (i * 104729) % 991 + ".5"
    const d = "M0 0" + Array.from({length: 3000}, (_, i) => spot(i)).join("")
    const svg = '<defs><path id="p" d="' + d + '"/></defs>' + '<use href="#p"/>'.repeat(50)
    const art = draw({parent, svg})
    for (let i = 0; i < 4; i += 1) copy({targets: [art.id]})
    draw({parent, svg})`)
  expect(ok).toBe(false)
  expect(fields.note).toMatch(
    /The deck holds \d+\.\d MB, with the layers it keeps for undo, and this drawing adds \d\.\d MB\. Past 10\.0 MB .* frees no room/,
  )
  expect(view()).toBe(before)
})

it("counts removed layers in a full deck, because the deck keeps them for undo", async () => {
  const { run, view } = await board()
  const big = `const spot = (i) => "L" + (i * 7919) % 997 + ".5 " + (i * 104729) % 991 + ".5"
    const d = "M0 0" + Array.from({length: 3000}, (_, i) => spot(i)).join("")
    const svg = '<defs><path id="p" d="' + d + '"/></defs><g id="Part">' + '<use href="#p"/>'.repeat(50) + '</g>'\n`
  const first = await run(`${big}const art = draw({parent, svg})
    ;({ space: art.space, target: art.parts.Part })`)
  const { space, target } = first.fields.result as { space: object; target: string }
  const again = `${big}draw({...${JSON.stringify(space)}, target: ${JSON.stringify(target)}, svg}).id`
  const answers = []
  while (answers.length < 6 && answers.at(-1)?.ok !== false) answers.push(await run(again))
  expect(answers.length).toBeGreaterThan(1)
  expect(answers.at(-1)!.fields.note).toMatch(/The deck holds \d+\.\d MB, with the layers it keeps for undo/)
  expect([...view().nodes.values()].reduce((sum, node) => sum + JSON.stringify(node).length, 0)).toBeLessThan(
    doom.limits.deckBytes,
  )
}, 60_000)

it.each(["miter", "bevel"])("gives a closed %s outline the same corner wherever it starts", async (join) => {
  const { draw, placed } = await board()
  const tip = async (d: string) => {
    const { parts } = await draw(
      `<g id="Roof"><path d="${d}" fill="none" stroke="teal" stroke-width="40" stroke-linejoin="${join}"/></g>`,
    )
    return placed(parts.Roof!)
  }
  const roof = await tip("M100 300L200 100L300 300Z")
  expect(await tip("M200 100L300 300L100 300Z")).toEqual(roof)
  expect(await tip("M200 100L300 300L100 300L200 100Z")).toEqual(roof)
})

it("cuts a rect's corners when its miter limit is too low for them", async () => {
  const { draw, node } = await board()
  const kind = async (limit: string) => {
    const { parts } = await draw(
      `<rect id="Box" x="100" y="100" width="200" height="100" fill="none" stroke="teal" stroke-width="40" stroke-miterlimit="${limit}"/>`,
    )
    return doom.propOf(node(parts.Box!), "geometry")?.kind
  }
  expect([await kind("4"), await kind("1.5"), await kind("0"), await kind("1")]).toEqual([
    "rect",
    "rect",
    "rect",
    "path",
  ])
})
