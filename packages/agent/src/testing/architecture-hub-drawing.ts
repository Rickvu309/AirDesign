import { expect } from "vitest"

import { type Drawing, near, type Rect, wellJoined } from "./diagram-drawing.js"

type System = {
  readonly elements: readonly {
    readonly name: string
    readonly layer: string
    readonly type: string
    readonly technology: string
    readonly does: string
    readonly icon?: string
  }[]
  readonly links: readonly {
    readonly from: string
    readonly to: string
    readonly says: string
    readonly over: string
  }[]
  readonly path: readonly string[]
}

const inside = (inner: Rect, outer: Rect) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.w <= outer.x + outer.w &&
  inner.y + inner.h <= outer.y + outer.h

export function hubDrawn(drawing: Drawing, system: System) {
  const tiles = system.elements.map(({ name, icon, does, type, technology }) => {
    const tile = drawing.framed(name)
    expect(drawing.named(`${name} name`).text, name).toBe(name)
    expect(drawing.named(`${name} role`).text, name).toBe(does === "" ? type : does)
    expect(drawing.named(`${name} technology`).text, name).toBe(technology)
    if (icon) expect(inside(drawing.named(`${name} icon`).box, tile.box), `${name} holds its icon`).toBe(true)
    const onPath = system.path.includes(name)
    const face = drawing.hasFrame(`${name} tile`) ? drawing.framed(`${name} tile`) : tile
    expect(face.fill.includes('"text"'), `${name} is lit only on the path`).toBe(onPath)
    return { ...tile, name, color: "", text: "" }
  })
  const named = new Map(tiles.map((tile) => [tile.name, tile]))
  const lines = drawing.lines
  expect(
    drawing.layers.some(({ name }) => name.startsWith("Key")),
    "draws no key",
  ).toBe(false)
  wellJoined(tiles, lines)
  expect(lines.map((line) => `${line.from} ${line.to}`).sort()).toEqual(
    system.links.map(({ from, to }) => `${named.get(from)!.id} ${named.get(to)!.id}`).sort(),
  )
  for (const { from, to, says, over } of system.links) {
    const line = lines.find((each) => each.name === `${from} to ${to}`)!
    expect(line.text, line.name).toBe(`${says}\n${over}`)
    const onPath = system.path.some((step, at) => step === from && system.path[at + 1] === to)
    expect(line.stroke, line.name).toBe(JSON.stringify({ var: onPath ? "accent1" : "text2" }))
    const [start, end] = [line.points[0]!, line.points.at(-1)!]
    const [source, target] = [named.get(from)!.box, named.get(to)!.box]
    expect(near(start.x, source.x + source.w), line.name).toBe(true)
    expect(near(end.x, target.x), line.name).toBe(true)
  }
  const layers = [...new Set(system.elements.map(({ layer }) => layer))]
  const most = Math.max(...layers.map((layer) => system.elements.filter((each) => each.layer === layer).length))
  let reached = -Infinity
  for (const layer of layers) {
    const field = drawing.framed(layer)
    expect(field.box.x, layer).toBeGreaterThan(reached)
    reached = field.box.x + field.box.w
    const held = system.elements.filter((each) => each.layer === layer)
    for (const { name } of held) expect(inside(named.get(name)!.box, field.box), `${name} sits in ${layer}`).toBe(true)
    if (held.length > 1 || most === 1) {
      expect(field.fill, `${layer} is a tinted field`).toBe(JSON.stringify({ var: "background2" }))
      expect(drawing.named(`${layer} name`).text).toBe(layer)
    }
  }
}
