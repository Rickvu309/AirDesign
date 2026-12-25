import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { canvas } from "./testing/draw-canvas.js"

const art = `const art = draw({parent, box:{x:100,y:100,w:400,h:400}, svg:"<svg viewBox='0 0 200 200'><g id='Head'><circle cx='100' cy='50' r='20'/></g><g id='Body'><rect id='Belt' x='80' y='110' width='40' height='5'/><rect x='80' y='80' width='40' height='60'/></g></svg>"})\n`

function placed(view: doom.Doom, id: string) {
  let { x, y, w, h } = doom.propOf(view.nodes.get(id as doom.NodeId), "box")!
  for (let up = doom.parentOf(view.nodes.get(id as doom.NodeId)); up; up = doom.parentOf(view.nodes.get(up.id))) {
    const box = doom.propOf(view.nodes.get(up.id), "box")
    x += box?.x ?? 0
    y += box?.y ?? 0
  }
  return { x, y, w, h }
}

it("redraws one part in its place, keeping its id, name and order", async () => {
  const { run, view, node, undo } = await canvas()
  const answer = await run(
    `${art}const head = draw({...art.space, target: art.parts.Head, svg:"<g id='Head'><rect id='Face' x='70.3' y='20' width='60' height='50'/><path id='Hat' d='M70 20h60l-30-20z' fill='red'/></g>"});({ art, head })`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const { art: first, head } = answer.fields.result as Record<
    "art" | "head",
    { id: string; parts: Record<string, string>; space: unknown }
  >
  expect(head.id).toBe(first.parts.Head)
  expect(head.parts.Head).toBe(head.id)
  expect(head.space).toEqual(first.space)
  expect(node(head.id)).toMatchObject({ name: "Head" })
  expect(doom.childrenOf(view(), first.id as doom.NodeId).map(({ id }) => id)).toEqual([
    first.parts.Head,
    first.parts.Body,
  ])
  expect(doom.childrenOf(view(), head.id as doom.NodeId)).toHaveLength(2)
  expect(placed(view(), head.parts.Face!)).toEqual({
    x: expect.closeTo(240.6, 3),
    y: expect.closeTo(140, 3),
    w: expect.closeTo(120, 3),
    h: 100,
  })
  expect((await undo(answer.fields.runId)).ok).toBe(true)
  expect(view().nodes.has(first.id as doom.NodeId) && doom.onDeck(view().nodes, first.id as doom.NodeId)).toBe(false)
})

it("swaps a single shape for a new one at the same depth, and refuses a target outside the drawing", async () => {
  const { run, view, node } = await canvas()
  const answer = await run(
    `${art}const belt = draw({...art.space, target: art.parts.Belt, svg:"<ellipse cx='100' cy='112' rx='20' ry='4' fill='gold'/>"});({ art, belt })`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const { art: first, belt } = answer.fields.result as Record<
    "art" | "belt",
    { id: string; parts: Record<string, string> }
  >
  expect(node(belt.id)).toMatchObject({
    name: "Belt",
    geometry: { kind: "ellipse" },
  })
  const [bottom, ...rest] = doom.childrenOf(view(), first.parts.Body as doom.NodeId)
  expect([bottom!.id, rest.length]).toEqual([belt.id, 1])
  const wrong = await run(`draw({parent, target:"${first.id}", svg:"<rect width='9' height='9'/>"})`)
  expect(wrong.fields).toMatchObject({ ok: false, field: "target" })
  const both = await run(`draw({parent, paths:[], svg:"<rect width='9' height='9'/>"})`)
  expect(both.fields).toMatchObject({ ok: false, field: "svg" })
})

it("names the gradient or clip a redraw misses, and that an earlier draw does not lend it", async () => {
  const { run } = await canvas()
  for (const use of ["fill='url(#sky)'", "clip-path='url(#sky)'"]) {
    const { ok, fields } = await run(
      `const art = draw({parent, svg:"<defs><linearGradient id='sky'><stop stop-color='red'/><stop offset='1'/></linearGradient><clipPath id='edge'><rect width='9' height='9'/></clipPath></defs><g id='Head'><rect width='90' height='90' fill='url(#sky)'/></g>"})
      draw({...art.space, target: art.parts.Head, svg:"<g id='Head'><rect id='Face' width='60' height='50' ${use}/></g>"})`,
    )
    expect(ok).toBe(false)
    expect(fields.note).toMatch(/<rect id="Face">.*"#sky".*Each draw reads only its own svg/)
  }
})

it("finds a drawn part by its id in a later script, in nodes, on the layer itself and by find", async () => {
  const { run, node } = await canvas()
  const svg = `<svg viewBox="0 0 1920 1080"><g id="Bee swarm"><circle cx="90" cy="90" r="20"/><circle cx="190" cy="90" r="20"/></g><rect id="Hive" x="400" y="400" width="90" height="90"/></svg>`
  expect((await run(`draw({parent, svg: ${JSON.stringify(svg)}, name: "Bees"})`)).ok).toBe(true)
  const later = await run(`const nodes = get({ target: parent }).nodes
    const bees = nodes.find((n) => n.name === "Bee swarm").id
    const found = { names: nodes.map((n) => n.name), own: get({ target: bees }).name, line: get({ find: "bee swarm" }).layers, bees }
    remove({ target: bees })
    ;(found)`)
  const { names, own, line, bees } = later.fields.result as Record<string, string>
  expect(names).toEqual(expect.arrayContaining(["Bees", "Bee swarm", "Hive"]))
  expect(own).toBe("Bee swarm")
  expect(line).toContain(`${bees!} frame`)
  expect(doom.parentOf(node(bees!))).toBeNull()
})

it("holds a title to a drawing's parts, not to the box around them all", async () => {
  const overlaps = async (bee: number, y: number) => {
    const { run } = await canvas()
    const svg = `<svg viewBox="0 0 1920 1080"><g id="Swarm"><circle cx="200" cy="900" r="30"/><g id="Stray"><circle cx="${String(bee)}" cy="${String(y)}" r="20"/><circle cx="${String(bee)}" cy="940" r="20"/></g></g></svg>`
    const answer = await run(`
      insert({ parent, kind: "text", text: "Bees near the river", textStyle: "title", box: { x: 100, y: 300, w: 1000, h: 120 } })
      const art = draw({ parent, svg: ${JSON.stringify(svg)}, name: "Bees" })
      ;(get({ target: parent }).problems.filter((p) => p.code === "overlap" && p.note.includes(art.id)))`)
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    return answer.fields.result as readonly object[]
  }
  expect(await overlaps(1700, 100)).toEqual([])
  expect(await overlaps(200, 340)).toHaveLength(1)
})

it("redraws a part of hundreds of shapes, and names the limit when there are too many", async () => {
  const { run, view } = await canvas()
  const dots = (count: number, size: number) =>
    `"<g id='Dots'>" + Array.from({length: ${String(count)}}, (_, i) => "<rect x='" + i + "' width='${String(size)}' height='9' fill='#" + (100000 + i) + "'/>").join("") + "</g>"`
  const answer = await run(`const art = draw({parent, svg: ${dots(230, 5)}})
    draw({...art.space, target: art.parts.Dots, svg: ${dots(210, 7)}}).id`)
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  expect(doom.childrenOf(view(), answer.fields.result as doom.NodeId)).toHaveLength(210)
  const over = await run(`const art = draw({parent, svg: ${dots(3, 5)}})
    draw({...art.space, target: art.parts.Dots, svg: ${dots(401, 7)}}).id`)
  expect(over.fields.note).toMatch(/401 shapes side by side.*takes 400\. Gather them in a few g elements/)
})

it("cuts an id too long for a layer's name, keeps what points at it, and says so", async () => {
  const { run, node } = await canvas()
  const long = "漢".repeat(300)
  const answer = await run(
    `draw({parent, svg: ${JSON.stringify(`<g id="${long}"><rect width="9" height="9"/></g><use id="b\u0001" href="#${long}" x="50"/>`)}})`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const { parts, left } = answer.fields.result as { parts: Record<string, string>; left: readonly string[] }
  const names = Object.keys(parts)
  expect(names).toEqual([`${"漢".repeat(64)}…`, "b"])
  expect(node(parts[names[0]!]!)).toMatchObject({ name: names[0] })
  expect(left).toEqual([expect.stringMatching(/its id is too long/)])
})

const near = "<rect width='9' height='9' fill='red'/>"

it("leaves the deck as it was when a person changed the part during the run, caught or not", async () => {
  const { run, view, continued, person } = await canvas()
  const drawn = await run(`${art}art`)
  const { parts, space } = drawn.fields.result as { parts: Record<string, string>; space: object }
  person([{ node: parts.Belt as doom.NodeId, prop: "name", value: "Mine" }])
  const before = view()
  for (const target of [parts.Body!, parts.Belt!]) {
    const redraw = `draw(${JSON.stringify({ ...space, target, svg: `<g id='Body'>${near}${near}</g>` })})`
    const plain = await continued(drawn.fields.runId, redraw)
    expect(plain.fields).toMatchObject({ ok: false, refusal: "person-protected", node: target })
    const caught = await continued(drawn.fields.runId, `try { ${redraw} } catch {}`)
    expect(caught.ok, JSON.stringify(caught.fields)).toBe(true)
    expect(view().nodes).toEqual(before.nodes)
  }
  const free = await continued(
    drawn.fields.runId,
    `draw(${JSON.stringify({ ...space, target: parts.Head, svg: near })}).id`,
  )
  expect(free.ok, JSON.stringify(free.fields)).toBe(true)
})

const rows = (groups: number, each: number) =>
  `Array.from({length: ${String(groups)}}, (_, g) => "<g id='G" + g + "'>" + Array.from({length: ${String(each)}}, (_, i) => "<rect x='" + i + "' y='" + g + "' width='5' height='9' fill='#" + (100000 + i) + "'/>").join("") + "</g>").join("")`

it("changes nothing when a caught redraw would pass the layers one deck takes", async () => {
  const { run, view } = await canvas()
  const made =
    await run(`const art = draw({parent, svg: "<g id='All'>" + ${rows(24, 100)} + "</g><rect id='Dot' x='900' width='9' height='9'/>"})
    ;({ art, more: draw({parent, svg: ${rows(24, 100)}}).id })`)
  expect(made.ok, JSON.stringify(made.fields)).toBe(true)
  const { art: first } = made.fields.result as { art: { parts: Record<string, string>; space: object } }
  const before = view()
  for (const [target, note] of [
    [
      first.parts.All!,
      /this drawing adds 400, more than the 5,000 one deck takes, so nothing changed\. A redraw needs room/,
    ],
    [first.parts.Dot!, /this drawing adds 401, more than the 5,000/],
  ] as const) {
    const redraw = `draw({...${JSON.stringify(first.space)}, target: "${target}", svg: ${rows(1, 400)}.replace(/<.?g[^>]*>/g, "")})`
    expect((await run(redraw)).fields.note).toMatch(note)
    const caught = await run(`try { ${redraw} } catch {}`)
    expect(caught.ok, JSON.stringify(caught.fields)).toBe(true)
    expect(view().nodes).toEqual(before.nodes)
  }
})

it("takes back what a redraw had placed when a later step of it is refused", async () => {
  const { run, view } = await canvas()
  const made = await run(`${art}art`)
  const { parts, space } = made.fields.result as { parts: Record<string, string>; space: object }
  const shapes = (count: number) =>
    Array.from(
      { length: count },
      (_, i) => `<rect x='${String(i)}' width='5' height='9' fill='#${String(100000 + i)}'/>`,
    )
  const redraw = (count: number) =>
    `draw(${JSON.stringify({ ...space, target: parts.Head, svg: `<g>${shapes(count).join("")}</g>` })})`
  const answer = await run(
    `${redraw(300)}\nlet said = ""\ntry { ${redraw(300)} } catch (error) { said = error.message }\n;(said)`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  expect(answer.fields.result).toMatch(/One call makes at most 500 changes/)
  expect(doom.childrenOf(view(), parts.Head as doom.NodeId)).toHaveLength(300)
})
