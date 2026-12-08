import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block, rebuildOf } from "../../../catalog/index.js"
import { lineProblems } from "../../../line-problems.js"
import { problemRules } from "../../../problem-rules.js"
import { styles } from "../../../variables/index.js"
import { dataPipelinePoster } from "./testing/poster-sample.js"
import { formats } from "../../../variables/index.js"

const [wide, standard] = formats
const measure = doom.measureWith({})
const poster = dataPipelinePoster as {
  readonly elements: readonly {
    readonly name: string
    readonly layer: string
    readonly type: string
    readonly does: string
  }[]
  readonly links: readonly {
    readonly from: string
    readonly to: string
    readonly says: string
    readonly over: string
  }[]
}

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function laid(props: Readonly<Record<string, unknown>>, theme = styles[0]!.theme, size = wide!.size) {
  const deck = { theme, size }
  const grown = doom.doomFromTree({ ...deck, slides: [{ children: [block("data-pipeline", props, deck)] }] })
  const slide = grown.slides[0]!
  const layers = doom.resolveSlide(grown.doom, slide, measure)
  return { grown, slide, layers }
}

type Placed = {
  readonly name: string
  readonly box: Box
  readonly points: readonly { readonly x: number; readonly y: number }[]
  readonly chars: string | undefined
}

function flat({ grown, layers }: ReturnType<typeof laid>): readonly Placed[] {
  const walk = (layer: doom.Resolved, x: number, y: number): readonly Placed[] => {
    const node = grown.doom.nodes.get(layer.id as doom.NodeId)
    const box = { x: x + layer.box.x, y: y + layer.box.y, w: layer.box.w, h: layer.box.h }
    const points =
      layer.geometry?.kind === "line" ? layer.geometry.points.map((at) => ({ x: box.x + at.x, y: box.y + at.y })) : []
    const placed = { name: doom.propOf(node, "name") ?? "", box, points, chars: doom.propOf(node, "text")?.chars }
    return [placed, ...layer.children.flatMap((child) => walk(child, box.x, box.y))]
  }
  return layers.flatMap((layer) => walk(layer, 0, 0))
}

const boxesOf = (drawn: ReturnType<typeof laid>, test: (name: string) => boolean) =>
  flat(drawn).filter(({ name }) => test(name))

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
const contrast = (a: string, b: string) => {
  const [light, dark] = [luminance(a), luminance(b)].toSorted((x, y) => y - x)
  return (light! + 0.05) / (dark! + 0.05)
}

const inside = (a: Box, b: Box) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

describe("data-pipeline poster", () => {
  for (const { id, theme } of styles)
    it(`draws the poster sample in ${id} with no layout or line problem and no text under 24 px`, () => {
      const drawn = laid(poster, theme)
      const { grown, slide, layers } = drawn
      const root = doom.childrenOf(grown.doom, slide)[0]!
      expect(doom.propOf(root, "origin")?.form).toBe("poster")
      expect(doom.slideLayoutProblems(grown.doom, slide, layers, measure, problemRules)).toEqual([])
      expect(lineProblems(grown.doom, layers)).toEqual([])
      const crossings = lineProblems(grown.doom, layers, "slide").reduce(
        (count, problem) => count + (problem.code === "line-crossing" ? problem.count : 0),
        0,
      )
      expect(crossings).toBeLessThanOrEqual(9)
      const [page] = boxesOf(drawn, (name) => name === "Data pipeline")
      expect(page!.box.w).toBeLessThanOrEqual(1760)
      expect(page!.box.h).toBeLessThanOrEqual(880)
      const sizesOf = (layer: doom.Resolved): readonly number[] => [
        ...(layer.text?.lines.flatMap((line) => line.runs.map((run) => run.size)) ?? []),
        ...layer.children.flatMap(sizesOf),
      ]
      const sizes = layers.flatMap(sizesOf)
      expect(sizes.length).toBeGreaterThan(50)
      expect(Math.min(...sizes)).toBeGreaterThanOrEqual(24)
    })

  it("numbers every link with a badge in a gutter between stage columns, centred on its own line", () => {
    const drawn = laid(poster)
    const columns = boxesOf(drawn, (name) => poster.elements.some(({ layer }) => layer === name))
    const cards = boxesOf(drawn, (name) => poster.elements.some((part) => part.name === name))
    const badges = boxesOf(drawn, (name) => / step \d+$/.test(name))
    expect(badges).toHaveLength(poster.links.length)
    for (const { name, box } of badges) {
      expect(
        columns.filter((column) => overlaps(column.box, box)),
        name,
      ).toEqual([])
      expect(
        cards.filter((card) => overlaps(card.box, box)),
        name,
      ).toEqual([])
      const { points } = boxesOf(drawn, (each) => each === name.replace(/ step \d+$/, ""))[0]!
      expect(points.length, name).toBeGreaterThan(1)
      const segments = points.slice(1).map((end, index) => [points[index]!, end] as const)
      const centre = { x: box.x + box.w / 2, y: box.y + box.h / 2 }
      const carried = segments.filter(
        ([a, b]) =>
          Math.min(a.x, b.x) - 1 <= centre.x &&
          centre.x <= Math.max(a.x, b.x) + 1 &&
          Math.min(a.y, b.y) - 1 <= centre.y &&
          centre.y <= Math.max(a.y, b.y) + 1,
      )
      expect(carried.length, `${name} sits on its own line`).toBeGreaterThan(0)
    }
    const page = boxesOf(drawn, (name) => name === "Data pipeline")[0]!.box
    for (const { box } of badges) expect(inside(box, page)).toBe(true)
  })

  it("routes every link along its own channels, square and with at most two bends", () => {
    const drawn = laid(poster)
    for (const { from, to } of poster.links) {
      const found = boxesOf(drawn, (name) => name.endsWith(` to ${to}`) && name.startsWith(from))
      expect(found, `${from} to ${to}`).toHaveLength(1)
      const { points } = found[0]!
      expect(points.length).toBeGreaterThanOrEqual(2)
      expect(points.length).toBeLessThanOrEqual(4)
      for (const [index, end] of points.slice(1).entries()) {
        const start = points[index]!
        expect(start.x === end.x || start.y === end.y, `${from} to ${to} is square`).toBe(true)
      }
    }
  })

  it("keeps every card's text the zone poster's inset from the card border in every style", () => {
    const inset = 12
    for (const { theme } of styles) {
      const drawn = laid(poster, theme)
      for (const { name: card } of poster.elements) {
        const [frame] = boxesOf(drawn, (name) => name === card)
        const [label] = boxesOf(drawn, (name) => name === `${card} label`)
        expect(label!.box.x - frame!.box.x, card).toBeGreaterThanOrEqual(inset)
        expect(frame!.box.x + frame!.box.w - (label!.box.x + label!.box.w), card).toBeGreaterThanOrEqual(inset)
      }
    }
  })

  it("names each card's type and outlines every job in a neutral line, with badges in text on the page", () => {
    const drawn = laid(poster)
    const nodes = [...drawn.grown.doom.nodes.values()]
    const names = nodes.map((node) => doom.propOf(node, "name") ?? "")
    const named = (name: string) => nodes[names.indexOf(name)]!
    for (const { name, type } of poster.elements) {
      const words = doom.propOf(named(`${name} label`), "text")?.chars.replaceAll("\u00a0", " ")
      expect(words?.startsWith(type.toUpperCase()), name).toBe(true)
      expect(doom.propOf(named(name), "strokes")?.[0], name).toMatchObject({
        color: { var: type === "Dataset" ? "accent1" : "text2" },
      })
    }
    for (const name of ["Step 1", names.find((each) => / step 1$/.test(each))!])
      expect(doom.propOf(named(name), "fills")?.[0], name).toMatchObject({ color: { var: "text" } })
  })

  it("keys only what is not labelled in place, in marks that hold 3:1 on the page in every style", () => {
    const drawn = laid(poster)
    const keyWords = boxesOf(drawn, (name) => name.startsWith("Key")).flatMap(({ chars }) => (chars ? [chars] : []))
    expect(keyWords.length).toBeGreaterThan(0)
    for (const { type } of poster.elements) expect(keyWords, type).not.toContain(type)
    for (const { theme } of styles) {
      const page = theme.colors.background
      for (const role of ["text", "text2", "accent1"] as const)
        expect(contrast(theme.colors[role], page), role).toBeGreaterThanOrEqual(3)
      expect(contrast(theme.colors.text2, theme.colors.background2), "job outline").toBeGreaterThanOrEqual(3)
    }
  })

  it("states each numbered link as a verb phrase in the Steps panel, never a card's own words", () => {
    const drawn = laid(poster)
    const steps = boxesOf(drawn, (name) => /^Step \d+ description$/.test(name)).map(({ chars }) => chars)
    expect(steps).toEqual(poster.links.map(({ says }) => says))
    const cardWords = poster.elements.flatMap(({ name, does }) => [name, does].map((each) => each.toLowerCase()))
    for (const step of steps) expect(cardWords, step).not.toContain(step!.toLowerCase())
  })

  it("keeps the slide for the default sample and picks the poster in auto beyond the slide caps", () => {
    const slide = laid({})
    expect(doom.propOf(doom.childrenOf(slide.grown.doom, slide.slide)[0]!, "origin")?.form).toBeUndefined()
    expect(() =>
      block("data-pipeline", { ...poster, size: "slide" }, { theme: styles[0]!.theme, size: wide!.size }),
    ).toThrow("use auto or poster")
    const forced = laid({ size: "poster" })
    expect(doom.propOf(doom.childrenOf(forced.grown.doom, forced.slide)[0]!, "origin")?.form).toBe("poster")
  })

  it("refuses a system larger than the poster and says to split it by stage or dataset family", () => {
    const deck = { theme: styles[0]!.theme, size: wide!.size }
    const sixth = {
      ...poster,
      elements: [
        ...poster.elements,
        { name: "sales_report", layer: "Reports", type: "Dataset", technology: "Amazon S3", does: "Sales report" },
      ],
    }
    expect(() => block("data-pipeline", sixth, deck)).toThrow(/split it by stage .* or by dataset family/)
    const many = {
      ...poster,
      elements: [
        ...poster.elements,
        ...[1, 2].map((n) => ({
          name: `extra_${String(n)}`,
          layer: poster.elements[0]!.layer,
          type: "Dataset",
          technology: "Amazon S3",
          does: "Extra rows",
        })),
      ],
    }
    expect(() => block("data-pipeline", many, deck)).toThrow(/split it by stage .* or by dataset family/)
  })

  it("rebuilds in another style exactly as a fresh placement draws it", () => {
    const [first, second] = styles
    const deck = { theme: second!.theme, size: wide!.size }
    const was = block("data-pipeline", poster, { theme: first!.theme, size: wide!.size })
    const { origin } = was.props as { readonly origin: Parameters<typeof rebuildOf>[0] }
    const paint = (tree: ReturnType<typeof block>) => {
      const grown = doom.doomFromTree({ ...deck, slides: [{ children: [tree] }] })
      const strip = (layer: doom.Resolved): unknown => ({
        ...layer,
        id: undefined,
        children: layer.children.map(strip),
      })
      return JSON.stringify(doom.resolveSlide(grown.doom, grown.slides[0]!, measure).map(strip))
    }
    const rebuilt = rebuildOf(origin, {}, { ...deck, room: {} })
    expect(paint(rebuilt.next)).toBe(paint(block("data-pipeline", poster, deck)))
  })

  it("refuses the poster on a 4:3 slide", () => {
    expect(() => block("data-pipeline", poster, { theme: styles[0]!.theme, size: standard!.size })).toThrow(
      /poster needs a wide slide/,
    )
  })
})
