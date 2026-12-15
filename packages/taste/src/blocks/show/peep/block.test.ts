import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import {
  block,
  formats,
  placementRules,
  rebuildOf,
  refitBlocks,
  roomOfLayer,
  startRules,
  styles,
  variablesOf,
} from "../../../index.js"
import { measure, placed, rootOf } from "../../../testing/hand-edits.js"

const neutral = styles.find(({ id }) => id === "neutral")!.theme
const size = formats[0]!.size
const pathLimit = 4000

type Node = {
  readonly name?: string
  readonly props?: {
    readonly geometry?: { readonly d?: string; readonly more?: readonly string[]; readonly fillRule?: string }
    readonly fills?: readonly { readonly color?: string }[]
    readonly box?: {
      readonly x: number
      readonly y: number
      readonly w: number
      readonly h: number
      readonly flipH?: boolean
    }
    readonly absolute?: boolean
    readonly clip?: boolean
  }
  readonly children?: readonly Node[]
}

const tree = (props: object, room: { readonly w: number; readonly h: number } = { w: 400, h: 520 }) =>
  block("peep", props, { theme: neutral, size, room }) as Node

function walk(node: Node): readonly Node[] {
  return [node, ...(node.children ?? []).flatMap(walk)]
}

const shapes = (props: object, room?: { readonly w: number; readonly h: number }) =>
  walk(tree(props, room)).filter((node) => node.props?.geometry !== undefined)

const colours = (nodes: readonly Node[]) => nodes.flatMap((node) => node.props?.fills?.map((fill) => fill.color) ?? [])

const tone = (name: string) => String(variablesOf(neutral, size)[name]).toLowerCase()

const pathToken = /([A-Za-z])|(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/g

function pathPoints(d: string) {
  const points: { x: number; y: number }[] = []
  let command = ""
  let cx = 0
  let cy = 0
  let sx = 0
  let sy = 0
  let args: number[] = []
  const run = () => {
    const relative = command === command.toLowerCase()
    const op = command.toLowerCase()
    if (op === "m" || op === "l") {
      for (let index = 0; index + 1 < args.length; index += 2) {
        const x = relative ? cx + args[index]! : args[index]!
        const y = relative ? cy + args[index + 1]! : args[index + 1]!
        points.push({ x, y })
        cx = x
        cy = y
        if (op === "m" && index === 0) {
          sx = x
          sy = y
        }
      }
    } else if (op === "c") {
      for (let index = 0; index + 5 < args.length; index += 6) {
        const ox = relative ? cx : 0
        const oy = relative ? cy : 0
        points.push({ x: ox + args[index]!, y: oy + args[index + 1]! })
        points.push({ x: ox + args[index + 2]!, y: oy + args[index + 3]! })
        cx = ox + args[index + 4]!
        cy = oy + args[index + 5]!
        points.push({ x: cx, y: cy })
      }
    } else if (op === "z") {
      cx = sx
      cy = sy
    }
  }
  for (const match of d.matchAll(pathToken)) {
    if (match[1] !== undefined) {
      if (command !== "") run()
      command = match[1]
      args = []
      continue
    }
    if (match[2] !== undefined) args.push(Number(match[2]))
  }
  if (command !== "") run()
  return points
}

function spanOf(points: readonly { readonly x: number; readonly y: number }[]) {
  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  return { x: minX, y: minY, w: Math.max(...xs) - minX, h: Math.max(...ys) - minY }
}

function inkOf(props: object, room: { readonly w: number; readonly h: number }) {
  const grown = doom.doomFromTree({
    theme: neutral,
    size,
    slides: [{ children: [block("peep", props, { theme: neutral, size, room })] }],
  })
  const points: { x: number; y: number }[] = []
  const frames: { x: number; y: number; w: number; h: number }[] = []
  let peep = { x: 0, y: 0, w: 0, h: 0 }
  const visit = (nodes: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of nodes) {
      const own = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const name = doom.propOf(grown.doom.nodes.get(node.id as doom.NodeId)!, "name") ?? ""
      if (name === "Peep") peep = own
      const geometry = node.geometry
      if (geometry?.kind === "path") {
        frames.push(own)
        for (const point of pathPoints(geometry.d)) {
          const x = node.box.flipH ? own.w - point.x : point.x
          points.push({ x: own.x + x, y: own.y + point.y })
        }
      }
      visit(node.children, own)
    }
  }
  visit(doom.resolveSlide(grown.doom, grown.slides[0]!, measure), { x: 0, y: 0 })
  return { points, peep, frames }
}

function laid(props: object, room: { readonly w: number; readonly h: number }) {
  const grown = doom.doomFromTree({
    theme: neutral,
    size,
    slides: [{ children: [block("peep", props, { theme: neutral, size, room })] }],
  })
  const boxes = new Map<string, { readonly x: number; readonly y: number; readonly w: number; readonly h: number }>()
  const visit = (nodes: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of nodes) {
      const own = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const name = doom.propOf(grown.doom.nodes.get(node.id as doom.NodeId)!, "name") ?? ""
      if (!boxes.has(name)) boxes.set(name, own)
      visit(node.children, own)
    }
  }
  visit(doom.resolveSlide(grown.doom, grown.slides[0]!, measure), { x: 0, y: 0 })
  return { boxes, resolved: doom.resolveSlide(grown.doom, grown.slides[0]!, measure) }
}

describe("a peep", () => {
  it("draws a standing person with two legs, short hair and a smile when nothing is chosen", () => {
    const drawn = shapes({})
    const body = (pose: string) => shapes({ pose }).find((node) => node.name === "Body")?.props?.geometry?.d
    expect(drawn.find((node) => node.name === "Body")?.props?.geometry?.d).toBe(body("stand-easing"))
    expect(body("stand-easing")).not.toBe(body("stand-shirt"))
    const names = drawn.map((node) => node.name)
    expect(names).toContain("Head")
    expect(names).toContain("Face")
    expect(names).toContain("Body")
    expect(names.some((name) => name?.startsWith("Beard"))).toBe(false)
    expect(drawn.some((node) => node.name === "Head" && node.props?.geometry?.fillRule === "evenodd")).toBe(true)
    const paint = colours(drawn)
    expect(paint).toContain(tone("color.peep.skin.warm"))
    expect(paint).toContain(tone("color.peep.hair.brown"))
    expect(paint).toContain(tone("color.peep.clothes.coral"))
    expect(paint).toContain(tone("color.peep.ink"))
    for (const node of drawn) {
      const geometry = node.props?.geometry
      expect((geometry?.d ?? "").length).toBeLessThanOrEqual(pathLimit)
      for (const span of geometry?.more ?? []) expect(span.length).toBeLessThanOrEqual(pathLimit)
    }
  })

  it("treats bust, standing and sitting as the named poses", () => {
    const body = (pose: string) => shapes({ pose }).find((node) => node.name === "Body")?.props?.geometry?.d
    expect(body("bust")).toBe(body("bust-tee"))
    expect(body("standing")).toBe(body("stand-easing"))
    expect(body("sitting")).toBe(body("sit-mid"))
    expect(body("standing")).not.toBe(body("bust"))
    expect(body("stand-shirt")).not.toBe(body("standing"))
  })

  it("refuses a part it does not have", () => {
    expect(() => tree({ pose: "nope" })).toThrow(/pose/)
    expect(() => tree({ hair: "nope" })).toThrow(/hair/)
    expect(() => tree({ face: "nope" })).toThrow(/face/)
  })

  it("paints skin, hair, clothes and ink, and a colour script recolours the clothes", () => {
    const plain = colours(shapes({ ink: "black" }))
    expect(plain).toContain(tone("color.script.black"))
    expect(plain).not.toContain(tone("color.peep.ink"))
    const lit = colours(shapes({ light: "fire" }))
    expect(lit).toContain(tone("color.script.fire.base"))
    expect(lit).not.toContain(tone("color.peep.clothes.coral"))
    expect(lit).toContain(tone("color.peep.skin.warm"))
    expect(lit).toContain(tone("color.peep.hair.brown"))
  })

  it("draws a beard, glasses and a bald head without hair paint", () => {
    const cast = shapes({ hair: "bald", beard: "goatee", accessory: "glasses-4" })
    const paint = colours(cast.filter((node) => node.name?.startsWith("Head")))
    expect(paint).toContain(tone("color.peep.skin.warm"))
    expect(paint).not.toContain(tone("color.peep.hair.brown"))
    expect(cast.some((node) => node.name === "Beard")).toBe(true)
    expect(colours(cast.filter((node) => node.name?.startsWith("Accessory")))).toContain(tone("color.peep.paper"))
  })

  it("mirrors each shape across the person", () => {
    const side = (flip: string) => shapes({ flip }).find((node) => node.name === "Head")?.props?.box
    const left = side("no")!
    const right = side("yes")!
    expect(right.flipH).toBe(true)
    expect(left.flipH).toBe(false)
    expect(right.x).not.toBe(left.x)
    expect(shapes({ flip: "yes" }).every((node) => node.props?.box?.flipH === true)).toBe(true)
  })

  it("fits every pose inside a square, a wide and a tall box, standing and sitting on the bottom", () => {
    const rooms = [
      { w: 480, h: 480 },
      { w: 720, h: 240 },
      { w: 200, h: 640 },
    ]
    const casts: readonly { readonly props: object; readonly anchor: "bottom" | "middle" }[] = [
      { props: {}, anchor: "bottom" },
      { props: { pose: "stand-shirt" }, anchor: "bottom" },
      { props: { pose: "sit-mid" }, anchor: "bottom" },
      { props: { pose: "sit-bike" }, anchor: "bottom" },
      { props: { pose: "sit-bike", flip: "yes" }, anchor: "bottom" },
      { props: { pose: "sit-wheelchair" }, anchor: "bottom" },
      { props: { pose: "bust-tee" }, anchor: "middle" },
      { props: { pose: "stand-easing", hair: "afro", accessory: "glasses-4" }, anchor: "bottom" },
    ]
    for (const room of rooms) {
      for (const cast of casts) {
        const { points, peep, frames } = inkOf(cast.props, room)
        expect(points.length).toBeGreaterThan(10)
        for (const frame of frames) {
          expect(frame.x).toBeGreaterThanOrEqual(-1)
          expect(frame.y).toBeGreaterThanOrEqual(-1)
          expect(frame.x + frame.w).toBeLessThanOrEqual(room.w + 1)
          expect(frame.y + frame.h).toBeLessThanOrEqual(room.h + 1)
        }
        let minX = Infinity
        let minY = Infinity
        let maxX = -Infinity
        let maxY = -Infinity
        for (const point of points) {
          expect(point.x).toBeGreaterThanOrEqual(-1)
          expect(point.y).toBeGreaterThanOrEqual(-1)
          expect(point.x).toBeLessThanOrEqual(room.w + 1)
          expect(point.y).toBeLessThanOrEqual(room.h + 1)
          minX = Math.min(minX, point.x)
          minY = Math.min(minY, point.y)
          maxX = Math.max(maxX, point.x)
          maxY = Math.max(maxY, point.y)
        }
        expect(Math.abs((minX + maxX) / 2 - room.w / 2)).toBeLessThan(2)
        if (cast.anchor === "bottom") expect(Math.abs(maxY - room.h)).toBeLessThan(2)
        else expect(Math.abs((minY + maxY) / 2 - room.h / 2)).toBeLessThan(2)
        expect(Math.max((maxX - minX) / room.w, (maxY - minY) / room.h)).toBeGreaterThan(0.95)
        expect(minX).toBeGreaterThanOrEqual(peep.x - 1)
        expect(minY).toBeGreaterThanOrEqual(peep.y - 1)
        expect(maxX).toBeLessThanOrEqual(peep.x + peep.w + 1)
        expect(maxY).toBeLessThanOrEqual(peep.y + peep.h + 1)
      }
    }
    const standing = inkOf({}, { w: 480, h: 480 })
    const span = spanOf(standing.points)
    expect(span.w / span.h).toBeGreaterThan(0.2)
    expect(span.w / span.h).toBeLessThan(0.55)
  })

  it("resolves the flat colours", () => {
    const paints = laid({}, { w: 400, h: 520 }).resolved.flatMap(function visit(node: doom.Resolved): string[] {
      const fill = node.fills[0]
      return [...(fill?.kind === "solid" ? [fill.color] : []), ...node.children.flatMap(visit)]
    })
    expect(paints).toContain(tone("color.peep.skin.warm"))
    expect(paints).toContain(tone("color.peep.hair.brown"))
    expect(paints).toContain(tone("color.peep.clothes.coral"))
    expect(paints).toContain(tone("color.peep.ink"))
  })
})

describe("undo of a peep", () => {
  it("puts the hair back", () => {
    const start = placed("peep", {}, { w: 400, h: 520 })
    const paths = (fold: doom.Doom) =>
      doom.resolveSlide(fold, doom.slidesOf(fold)[0]!.id, measure).flatMap(function visit(
        node: doom.Resolved,
      ): string[] {
        return [...(node.geometry?.kind === "path" ? [node.geometry.d] : []), ...node.children.flatMap(visit)]
      })
    const before = paths(start)
    const root = rootOf(start)
    const { theme, size: deckSize } = doom.deckOf(start)
    const { base, next } = rebuildOf(
      doom.propOf(root, "origin")!,
      { hair: "afro" },
      {
        theme,
        size: deckSize,
        room: roomOfLayer(root),
      },
    )
    const compiled = doom.intentWrites(start, [{ op: "rebuild", target: root.id, base, next }], {
      mint: () => doom.nodeId("peep:1"),
      placement: placementRules,
      starts: startRules,
      measure,
    })
    if (doom.isRefusal(compiled)) throw new Error(JSON.stringify(compiled))
    const made = doom.land(start, compiled.writes, {
      author: { kind: "person", id: "quan" },
      once: "peep-hair",
      measure,
      starts: startRules,
      variables: variablesOf,
      refit: refitBlocks,
    })
    if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
    expect(paths(made.after)).not.toEqual(before)
    const back = doom.undo(
      made.after,
      { before: start, step: { ...made.edit, rev: made.after.rev } },
      {
        author: { kind: "person", id: "quan" },
        once: "peep-undo",
        measure,
        owned: new Set([made.after.rev]),
        variables: variablesOf,
      },
    )
    if (doom.isRefusal(back)) throw new Error(JSON.stringify(back))
    expect(paths(back.after)).toEqual(before)
  })
})
