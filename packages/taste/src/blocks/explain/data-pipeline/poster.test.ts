import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block, rebuildOf } from "../../../catalog/index.js"
import { lineProblems } from "../../../line-problems.js"
import { problemRules } from "../../../problem-rules.js"
import { styles } from "../../../variables/index.js"
import { dataPipelinePoster } from "./testing/poster-sample.js"
import { formats } from "../../../variables/index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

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

  it("draws no step number, Steps list or key, and writes each link's action on its own line, its words once when a gutter shares them", () => {
    const drawn = laid(poster)
    const names = flat(drawn).map(({ name }) => name)
    expect(names.filter((name) => / step \d+$|^Step \d+|^Steps$|^Key/.test(name))).toEqual([])
    for (const { from, to, says, over } of poster.links) {
      const [line] = boxesOf(drawn, (name) => name === `${from} to ${to}`)
      const words = (line?.chars ?? "").replaceAll("\u00a0", " ").replaceAll("\n", " ")
      expect(words, `${from} to ${to}`).toContain(over)
      expect(words.includes(says) || poster.links.filter((link) => link.says === says).length > 1, says).toBe(true)
    }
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

  it("draws every part as a square tile with its words below it in every style", () => {
    for (const { theme } of styles) {
      const drawn = laid(poster, theme)
      for (const { name } of poster.elements) {
        const [words] = boxesOf(drawn, (each) => each === `${name} words`)
        const [tile] = boxesOf(drawn, (each) => each === name)
        expect(words, name).toBeDefined()
        if (tile === undefined || tile.box.h === words!.box.h) continue
        expect(tile.box.w, name).toBe(tile.box.h)
        expect(words!.box.y, name).toBeGreaterThanOrEqual(tile.box.y + tile.box.h)
      }
    }
  })

  it("lights both routes from orders_clean to the daily outputs and leaves the funnel neutral", () => {
    const drawn = laid(poster)
    const nodes = [...drawn.grown.doom.nodes.values()]
    const stroke = (name: string) =>
      (
        doom.propOf(
          nodes.find((node) => doom.propOf(node, "name") === name)!,
          "strokes",
        )?.[0] as { readonly color?: { readonly var?: string } } | undefined
      )?.color?.var
    for (const name of [
      "orders_clean to Sales join",
      "orders_clean to Stock balance",
      "Sales join to sales_daily",
      "Stock balance to stock_daily",
    ])
      expect(stroke(name), name).toBe("accent1")
    for (const name of ["Sales join to funnel_daily", "clicks_unique to Sales join", "stock_clean to Stock balance"])
      expect(stroke(name), name).not.toBe("accent1")
  })

  it("says a kind and technology every part in a stage shares once, under the stage heading", () => {
    const drawn = laid(poster)
    const notes = boxesOf(drawn, (name) => name.endsWith(" note")).map(({ name, chars }) => [name, chars])
    expect(Object.fromEntries(notes)).toEqual({
      "Bronze intake note": "Dataset, Amazon S3",
      "Quality checks note": "Job, Glue",
      "Silver storage note": "Dataset, Amazon S3",
      "Business rules note": "Job, Glue",
      "Gold storage note": "Dataset, Amazon S3",
    })
    const technology = boxesOf(drawn, (name) => name.endsWith(" technology")).map(({ chars }) => chars)
    expect(technology.filter((chars) => /Amazon S3|Glue|Dataset|Job/.test(chars ?? ""))).toEqual([])
  })

  it("keeps the slide for the default sample and picks the poster in auto beyond the slide caps", () => {
    const slide = laid({})
    expect(doom.propOf(doom.childrenOf(slide.grown.doom, slide.slide)[0]!, "origin")?.form).toBeUndefined()
    const small = notedDraw("data-pipeline", { ...poster, size: "slide" })
    expect(small.notes).toContainEqual(expect.objectContaining({ note: expect.stringContaining("auto or poster") }))
    expect(small.refused).toMatch(/^elements: .*need \d+ px/)
    const forced = laid({ size: "poster" })
    expect(doom.propOf(doom.childrenOf(forced.grown.doom, forced.slide)[0]!, "origin")?.form).toBe("poster")
  })

  it("notes a system larger than the poster and refuses it by the px it lacks", () => {
    const past = expect.objectContaining({
      code: "block-count",
      note: expect.stringContaining("Split it by stage or by dataset family"),
    })
    const sixth = {
      ...poster,
      elements: [
        ...poster.elements,
        { name: "sales_report", layer: "Reports", type: "Dataset", technology: "Amazon S3", does: "Sales report" },
      ],
    }
    const wideFlow = notedDraw("data-pipeline", sixth)
    expect(wideFlow.notes).toContainEqual(past)
    expect(wideFlow.refused).toMatch(/^links: .*0 px lane, too narrow for a label/)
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
    expect(notedDraw("data-pipeline", many).refused).toMatch(
      /^elements: .*need \d+ px of height.*split it by stage .* or by dataset family/,
    )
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
