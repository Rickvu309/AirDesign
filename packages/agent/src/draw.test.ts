import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { canvas } from "./testing/draw-canvas.js"
import { callTool } from "./index.js"
import { memoryDecks, started } from "./testing/memory-decks.js"

it("places stacked paths in a shared viewBox and measures curves at their extrema", async () => {
  const { draw, node } = await canvas()
  const layers = await draw(
    [
      { name: "Hair", d: "M10 80c0 -80 100 -80 100 0Z", fill: "accent1" },
      { name: "Bangs", d: "M30 45h40v10h-40z M35 47v4h20v-4z", fill: "accent2" },
      { d: "M40 60h10", stroke: "text", strokeWidth: 3 },
    ],
    { viewBox: [10, 10, 100, 100], box: { x: 200, y: 100, w: 300, h: 200 } },
  )
  expect(layers).toHaveLength(3)
  expect(node(doom.parentOf(layers[0]!)!.id)).toMatchObject({ box: { x: 250, y: 120, w: 200, h: 120 } })
  expect(layers[0]).toMatchObject({
    name: "Hair",
    box: { x: 0, y: 0, w: 200, h: 120 },
    geometry: { kind: "path", d: expect.stringMatching(/C.*Z$/) },
  })
  expect(layers[1]).toMatchObject({
    name: "Bangs",
    box: { x: 40, y: 50, w: 80, h: 20 },
    geometry: { d: expect.stringMatching(/Z.*M.*Z$/) },
  })
  expect(layers[2]).toMatchObject({ box: { x: 60, y: 80, w: 20, h: 0 }, stroke: { weight: 6 } })
})

it("turns sampled widths into tapered ink and keeps the outline editable", async () => {
  const { draw, run, node } = await canvas()
  const [line, lash] = await draw([
    {
      points: [
        [80, 120],
        [100, 110],
        [120, 120],
      ],
    },
    {
      points: [
        [80, 120, 0],
        [100, 120, 12],
        [120, 120, 0],
      ],
      fill: "text",
    },
  ])
  expect(line).toMatchObject({ geometry: { d: expect.stringContaining("C") }, strokes: [{ kind: "solid" }] })
  expect(lash).toMatchObject({
    geometry: { d: expect.stringMatching(/C.*Z$/) },
    box: { x: 0, y: 4, w: 40, h: 12 },
    fills: [{ kind: "solid" }],
  })
  const frame = doom.parentOf(lash!)!.id
  const moved = await run(`draw({parent:"${frame}",paths:[{target:"${lash!.id}",d:"M10 20q20 -30 40 0Z"}]})`)
  expect(moved.fields.result).toEqual({ id: lash!.id, paths: [lash!.id] })
  expect(node(lash!.id)).toMatchObject({ box: { x: 10, y: 5, w: 40, h: 15 }, fills: doom.propOf(lash!, "fills") })
})

it("undoes all layers together, even when a detailed line crosses the path limit", async () => {
  const { run, undo, view } = await canvas()
  const before = view().nodes.size
  const result = await run(
    'draw({parent,paths:[{d:"M150 200a50 50 0 1 0 100 0a50 50 0 1 0-100 0Z"}, {d:"M0 0"+Array.from({length:600},(_,i)=>"L"+(i+1)+" "+(i%2?0:100)).join(""),stroke:"text"}]})',
  )
  expect(result.ok, JSON.stringify(result.fields)).toBe(true)
  const { id: frame, paths: ids } = result.fields.result as { id: doom.NodeId; paths: doom.NodeId[] }
  expect(view().nodes.get(frame)).toMatchObject({ box: { x: 0, y: 0, w: 600, h: 250 } })
  expect(ids.length).toBeGreaterThan(2)
  const layers = ids.map((id) => view().nodes.get(id)!)
  expect(layers[0]).toMatchObject({ box: { x: 150, y: 150, w: 100, h: 100 } })
  let segments = 0
  for (const n of layers.slice(1)) {
    if (n.type !== "shape" || n.geometry?.kind !== "path") throw Error("expected a path")
    expect(n.geometry.d.length).toBeLessThanOrEqual(doom.pathLimit)
    segments += doom.pathSegments(n.geometry.d).length - 1
  }
  expect(segments).toBe(600)
  expect((await undo(result.fields.runId)).ok).toBe(true)
  expect([...view().nodes.values()].filter((n) => doom.onDeck(view().nodes, n.id)).length).toBeLessThanOrEqual(before)
  for (const id of ids) expect(doom.onDeck(view().nodes, id)).toBe(false)
})

it.each([
  { d: "M100 200L" },
  { marks: [] },
  { marks: ["M0 0L10 30", "M1 1Q"] },
  { marks: ["M0 0L10 30"], d: "M30 40L15 10" },
  {
    marks: ["M0 0L10 30"],
    points: [
      [0, 0],
      [2, 2],
    ],
  },
  { d: "M0 0L20 40X" },
  { d: "M1 2 Q1e999 0 2 3" },
  { d: "M0 0A10 10 0 3 0 50 50" },
  {
    points: [
      [20, 20, 3],
      [30, 40, -4],
    ],
  },
  {
    points: [
      [1, 2],
      [2, 4, 1],
    ],
  },
  {
    d: "M0 0H100",
    points: [
      [0, 0],
      [100, 20],
    ],
  },
  { d: "M0 0H100", fill: "bad-color" },
  { d: "M0 0H100V20Z", fill: "none" },
])("refuses a broken layer without saving any part of the drawing %j", async (bad) => {
  const { run, view } = await canvas()
  const before = view()
  const a = await run('draw({parent,paths:[{d:"M20 20L40 40"},' + JSON.stringify(bad) + "]})")
  expect(a.fields).toMatchObject({ ok: false, refusal: "field" })
  expect(view()).toBe(before)
})

it("leaves no first path when a script catches a later refusal", async () => {
  const { run, view } = await canvas()
  const before = view().nodes.size
  const result = await run(
    'try { draw({parent,paths:[{d:"M120 200L160 300"},{d:"M200 200L"}]}) } catch {}\ninsert({parent,kind:"shape",name:"Kept"})',
  )
  expect(result.ok, JSON.stringify(result.fields)).toBe(true)
  expect(view().nodes.size).toBe(before + 1)
})

it("keeps gradient stops and opacity on individual editable layers", async () => {
  const { draw } = await canvas()
  const [iris] = await draw([
    { d: "M0 0H10V10H0Z", fill: { gradient: ["accent1", "accent2"], angle: 90 }, opacity: 0.6 },
  ])
  expect(iris).toMatchObject({
    fills: [
      {
        stops: expect.arrayContaining([
          expect.objectContaining({ color: { var: "accent1" } }),
          expect.objectContaining({ color: { var: "accent2" } }),
        ]),
      },
    ],
    opacity: 0.6,
  })
})

it("refuses an oversized filled outline instead of splitting it into different fills", async () => {
  const { run, view } = await canvas()
  const before = view()
  const a = await run("draw({parent,paths:[{points:Array.from({length:500},(_,i)=>[i,i%2,4])}]})")
  expect(a.fields).toMatchObject({ ok: false, refusal: "field", field: "paths[0]" })
  expect(view()).toBe(before)
})

it("reuses the drawing coordinates for a fitted redraw and measures the expanded group", async () => {
  const { run } = await canvas()
  const result = await run(`
    const placement = { parent, viewBox: [0,0,100,100], box: {x:200,y:300,w:200,h:200} }
    const frame = draw({...placement, paths:[{d:"M10 20H30V40Z"}, {d:"M20 30H40V50Z"}]})
    update({target:frame.id,box:{x:600,y:100}})
    draw({...frame.space, paths:[{target:frame.paths[1],d:"M20 30H80V90Z"}]})
    get({target:frame.id}).box
  `)
  expect(result.fields.result, JSON.stringify(result.fields)).toMatchObject({ x: 600, y: 100, w: 140, h: 140 })
})

it("keeps the original coordinates after moving a drawing without a viewBox", async () => {
  const { run } = await canvas()
  const result = await run(`
    const path = {d:"M400 500H600"}
    const art = draw({parent, paths:[path]})
    update({target:art.id,box:{x:200,y:100}})
    draw({...art.space,paths:[{...path,target:art.paths[0]}]})
    get({target:art.paths[0]}).box
  `)
  expect(result.fields.result, JSON.stringify(result.fields)).toMatchObject({ x: 0, y: 0, w: 200, h: 0 })
})

it("leaves art intact when a redraw would escape above or left of the group", async () => {
  const { run, view } = await canvas()
  const made = await run('draw({parent,paths:[{d:"M400 400H600V600Z"}]})')
  const art = made.fields.result as { space: object; paths: string[] }
  const before = view()
  const a = await run(
    "draw(" + JSON.stringify({ ...art.space, paths: [{ target: art.paths[0], d: "M100 100H200V200Z" }] }) + ")",
  )
  expect(a.fields).toMatchObject({ ok: false, refusal: "field", field: "paths[0].target" })
  expect(view()).toBe(before)
})

it("packs a field of hatching and a dot screen without joining marks or losing holes", async () => {
  const { draw } = await canvas()
  const layers = await draw([
    { name: "Rain", marks: Array.from({ length: 300 }, (_, i) => "M" + String(i * 3) + " 0l2 100"), stroke: "text" },
    {
      name: "Tone",
      marks: Array.from(
        { length: 500 },
        (_, i) => "M" + String((i % 25) * 10) + " " + String(Math.floor(i / 25) * 10) + "h6v6h-6Zm2 2v2h2v-2Z",
      ),
      fill: "text",
    },
  ])
  let lines = 0
  let dots = 0
  for (const layer of layers) {
    if (layer.type !== "shape" || layer.geometry?.kind !== "path") throw Error("expected a path")
    expect(layer.geometry.d.length).toBeLessThanOrEqual(doom.pathLimit)
    const segments = doom.pathSegments(layer.geometry.d)
    const moves = segments.filter((s) => s.kind === "move").length
    if (layer.name === "Rain") {
      expect(dots).toBe(0)
      expect(segments.length).toBe(moves * 2)
      lines += moves
    } else {
      expect(layer.name).toBe("Tone")
      expect(moves % 2).toBe(0)
      expect(segments.filter((s) => s.kind === "close")).toHaveLength(moves)
      dots += moves / 2
    }
  }
  expect(lines).toBe(300)
  expect(dots).toBe(500)
  expect(layers.length).toBeLessThan(800)
})

it("runs the manga guide's page cleanly and lets a translator change a balloon", async () => {
  const { run, node, view } = await canvas()
  const answer = await callTool(
    "airdesign_read_skill",
    { name: "manga" },
    { agent: "aira", mint: () => "guide" },
    memoryDecks(started),
  )
  const script = String(answer.fields.text).split("```")[1]!
  const result = await run(script)
  expect(result.ok, JSON.stringify(result.fields)).toBe(true)
  const page = result.fields.result as { slide: string; panels: string[]; sorry: string }
  const within = (id: string, top: string): boolean => {
    const parent = doom.parentOf(node(id))?.id
    return parent === top || (parent !== undefined && within(parent, top))
  }
  const problems = (result.fields.problems ?? []) as { node: string; code: string }[]
  expect(problems.filter((each) => within(each.node, page.slide))).toEqual([])
  expect(page.panels).toHaveLength(5)
  for (const panel of page.panels) {
    const kids = [...view().nodes.values()].filter((each) => doom.parentOf(each)?.id === panel)
    expect(node(panel)).toMatchObject({ type: "frame", clip: true, parent: { id: page.slide } })
    expect(kids.map((each) => each.name)).toEqual(expect.arrayContaining(["Mask", "Border"]))
    expect(
      doom.propOf(
        kids.find((each) => each.name === "Mask")!,
        "mask",
      ),
    ).toBe(true)
  }
  const blocks = new Set(
    [...view().nodes.values()].flatMap((each) => {
      const origin = doom.propOf(each, "origin")
      return origin !== undefined && within(each.id, page.slide) ? [origin.block] : []
    }),
  )
  expect([...blocks].sort()).toEqual(["backdrop", "balloon", "character", "sound-effect"])
  const people = [...view().nodes.values()].flatMap((each) => {
    const origin = doom.propOf(each, "origin")
    return origin?.block === "character" && within(each.id, page.slide)
      ? [origin.props as { look: { name?: string; face?: string; outfit?: string }; touch?: string }]
      : []
  })
  const named = new Map(people.flatMap(({ look }) => (look.name === undefined ? [] : [[look.name, look]])))
  expect(people.every(({ look }) => look.name !== undefined)).toBe(true)
  expect(named.size).toBeGreaterThanOrEqual(3)
  expect(new Set([...named.values()].map(({ face }) => face)).size).toBe(named.size)
  expect([...named.values()].some(({ outfit }) => outfit === "schoolboy" || outfit === "gakuran")).toBe(true)
  expect(people.filter(({ touch }) => touch !== undefined && touch !== "none")).toHaveLength(1)
  expect(script).toMatch(/"[^"\n]*\*\*[^*"]+\*\*[^"\n]*", "(speech|shout|whisper)"/)
  expect(String(result.fields.swapped ?? "")).not.toMatch(/no cast name|draw alike/)
  const translated = await run(`update({ target: "${page.sorry}", props: { text: "Sorry, ma'am." } })`)
  expect(translated.ok, JSON.stringify(translated.fields)).toBe(true)
  const words = [...view().nodes.values()].flatMap((each) =>
    within(each.id, page.sorry) ? [doom.propOf(each, "text")?.chars ?? ""] : [],
  )
  expect(words.join(" ").replace(/\s+/g, " ")).toContain("Sorry, ma'am.")
}, 30_000)

it("keeps the guide's sound effect inside a slanted panel and names the move for a box that crosses it", async () => {
  const { run } = await canvas()
  const answer = await callTool(
    "airdesign_read_skill",
    { name: "manga" },
    { agent: "aira", mint: () => "guide" },
    memoryDecks(started),
  )
  const script = String(answer.fields.text).split("```")[1]!.trimEnd().split("\n")
  const cutsWith = async (line: string) => {
    const result = await run([...script.slice(0, -1), line, script.at(-1)].join("\n"))
    expect(result.ok, JSON.stringify(result.fields)).toBe(true)
    const problems = (result.fields.problems ?? []) as { code: string; note: string }[]
    return problems.filter(({ code }) => code === "sound-cut")
  }
  expect(
    await cutsWith('add(p3, "sound-effect", [0.04, 0.7, 0.3, 0.22], { text: "XOẠT!", arc: 8, grow: 1.3 });'),
  ).toEqual([])
  const cuts = await cutsWith(
    'insert({ kind: "block", block: "sound-effect", parent: p3.frame, box: { x: p3.w * 0.04, y: p3.h * 0.7, w: p3.w * 0.3, h: p3.h * 0.22 }, text: "XOẠT!" });',
  )
  expect(cuts).toHaveLength(1)
  expect(cuts[0]!.note).toMatch(
    /Its panel's outline cuts the letters\. Move it to x \d{1,4}, y \d{1,4} to keep it inside/,
  )
}, 30_000)

it("screens a silhouette in source coordinates and leaves reverse-wound holes clear", async () => {
  const { draw } = await canvas()
  const d = "M0 0H80V80H0Z M20 20V60H60V20Z"
  const layers = await draw([{ d, tone: { kind: "dots", pitch: 10, width: 6 }, name: "Sky" }], {
    viewBox: [0, 0, 80, 80],
    box: { x: 0, y: 0, w: 160, h: 160 },
  })
  let count = 0
  for (const layer of layers) {
    if (layer.type !== "shape" || layer.geometry?.kind !== "path") throw Error("expected editable tone")
    expect(layer.name).toBe("Sky")
    const { x, y, w, h } = layer.box!
    for (const s of doom.pathSegments(layer.geometry.d)) {
      if (s.kind === "move") count++
      if (s.kind !== "close")
        expect(Math.max(Math.abs(s.to.x * w + x - 76), Math.abs(s.to.y * h + y - 76))).toBeGreaterThan(40)
    }
  }
  expect(count).toBe(48)
})

it("fades the weight across hatch rows and tapers speed lines toward their ends", async () => {
  const { draw } = await canvas()
  const d = "M0 0h100v30H0Z"
  const layers = await draw(
    ["hatch", "speed", "crosshatch"].map((kind) => ({ d, tone: { kind, pitch: 10, width: 6, endWidth: 2 } })),
  )
  const [hatch, speed, ...cross] = layers.map((layer) => {
    if (layer.type !== "shape" || layer.geometry?.kind !== "path") throw Error("expected path")
    return doom
      .pathSegments(layer.geometry.d)
      .map((s) =>
        s.kind === "close"
          ? s
          : { kind: s.kind, to: { x: Math.round(s.to.x * layer.box!.w), y: Math.round(s.to.y * layer.box!.h) } },
      )
  })
  expect(hatch?.filter((s) => s.kind === "move")).toHaveLength(3)
  expect(hatch?.slice(0, 3)).toMatchObject([{ to: { x: 0, y: 0 } }, { to: { x: 100, y: 0 } }, { to: { x: 100, y: 6 } }])
  expect(hatch?.at(-2)).toMatchObject({ to: { x: 0, y: 24 } })
  expect(speed?.slice(0, 4)).toMatchObject([
    { to: { x: 0, y: 0 } },
    { to: { x: 100, y: 3 } },
    { to: { x: 0, y: 6 } },
    { kind: "close" },
  ])
  expect(cross.flat().filter((s) => s.kind === "move")).toHaveLength(13)
})

it("keeps angled textures inside a curved boundary with repeatable grain", async () => {
  const { draw } = await canvas()
  const paths = [
    { d: "M0 0h100v100H0Z", fill: "background" },
    ...["stipple", "diamonds", "dashes", "hatch"].map((kind) => ({
      d: "M5 50a45 45 0 1 1 90 0a45 45 0 1 1-90 0Z",
      tone: { kind, angle: 37, pitch: 8, width: 2 },
      name: kind,
    })),
  ]
  const once = await draw(paths)
  expect(once.map((n) => n.type === "shape" && n.geometry)).toEqual(
    (await draw(paths)).map((n) => n.type === "shape" && n.geometry),
  )
  for (const layer of once.slice(1)) {
    if (layer.type !== "shape" || layer.geometry?.kind !== "path") throw Error("expected path")
    const { x, y, w, h } = layer.box!
    for (const s of doom.pathSegments(layer.geometry.d)) {
      if (s.kind !== "close") expect(Math.hypot(x + s.to.x * w - 50, y + s.to.y * h - 50)).toBeLessThanOrEqual(45.01)
    }
  }
})

it("refuses invalid or unbounded tone before saving any ink", async () => {
  const { run, view } = await canvas()
  const tone = { kind: "dots", pitch: 8, width: 3 }
  const d = "M0 0h80v80H0Z"
  for (const patch of [
    { d: "M0 0L80 80" },
    { d: "M0 0H80M20 20h10v10Z" },
    { target: "old" },
    { stroke: "text" },
    { tone: null },
    ...[
      { kind: "typo" },
      { pitch: 0 },
      { width: 9 },
      { endWidth: -1 },
      { angle: "45" },
      { density: 1 },
      { pitch: 0.001, width: 0.0005 },
    ].map((extra) => ({ tone: { ...tone, ...extra } })),
  ]) {
    const before = view()
    const result = await run("draw({parent,paths:[{d:'M0 0H1'}," + JSON.stringify({ d, tone, ...patch }) + "]})")
    expect(result.fields).toMatchObject({ ok: false, field: "paths[1].tone" })
    expect(view()).toBe(before)
  }
})

it("paints the two directions of a translucent crosshatch separately across the whole area", async () => {
  const { draw } = await canvas()
  const layers = await draw([{ d: "M0 0H400V400H0Z", tone: { kind: "crosshatch", pitch: 4, width: 1 }, opacity: 0.5 }])
  let horizontal = 0,
    vertical = 0
  for (const layer of layers) {
    if (layer.type !== "shape" || layer.geometry?.kind !== "path") throw Error("expected path")
    const rows = doom.pathSegments(layer.geometry.d).filter((s) => s.kind === "move")
    const across = rows.every((s) => s.kind === "move" && s.to.x === 0)
    if (across) horizontal += rows.length
    else {
      expect(rows.every((s) => s.kind === "move" && s.to.y === 0)).toBe(true)
      vertical += rows.length
    }
  }
  expect([horizontal, vertical]).toEqual([100, 100])
})

it("splits a long compound path between its separate shapes and keeps each hole with its outline", async () => {
  const { draw } = await canvas()
  const stipple = Array.from(
    { length: 2000 },
    (_, k) => `M${40 + (k % 80) * 10.5} ${Math.floor(k / 80) * 10.5}h1.2v1.2h-1.2Z`,
  )
  const rings = Array.from({ length: 300 }, (_, k) => {
    const x = (k % 30) * 40
    const y = 300 + Math.floor(k / 30) * 40
    return `M${x} ${y}h30v30h-30Z M${x + 14.5} ${y + 4}v22h1v-22Z`
  })
  for (const [d, shapes, outlines] of [
    [stipple.join(""), 2000, 1],
    [rings.join(""), 300, 2],
  ] as const) {
    const layers = await draw([{ d, fill: "text" }])
    expect(layers.length).toBeGreaterThan(1)
    let count = 0
    for (const layer of layers) {
      if (layer.type !== "shape" || layer.geometry?.kind !== "path") throw Error("expected a path")
      expect(layer.geometry.d.length).toBeLessThanOrEqual(doom.pathLimit)
      const moves = doom.pathSegments(layer.geometry.d).filter((s) => s.kind === "move").length
      expect(moves % outlines).toBe(0)
      count += moves / outlines
    }
    expect(count).toBe(shapes)
  }
  const { run, view } = await canvas()
  const before = view()
  const shaded = { d: stipple.join(""), fill: { gradient: ["accent1", "accent2"], angle: 90 } }
  expect((await run("draw({parent,paths:[" + JSON.stringify(shaded) + "]})")).fields).toMatchObject({
    ok: false,
    field: "paths[0]",
  })
  expect(view()).toBe(before)
})
