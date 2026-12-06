import { readdirSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { guide, guides, needs, piece, pieces, problemRules, style, styles, variablesOf } from "./index.js"
import { pieceFromFile } from "./pieces.js"
import { testTheme } from "@airdesign/doom/testing"

type Text = { readonly chars: string; readonly spans: readonly { readonly end: number }[] }
type Spot = { readonly x: number; readonly y: number }

const piecesDir = fileURLToPath(new URL("../files/procedures/kit", import.meta.url))
const files = readdirSync(piecesDir)
  .filter((file) => file.endsWith(".json"))
  .map((file) => file.slice(0, -5))
  .sort()

const wide = { w: 1920, h: 1080 }
const neutral = variablesOf(style("neutral")!.theme, wide)

const layerNames = (node: doom.TreeNode): readonly string[] => [
  ...(node.name === undefined ? [] : [node.name]),
  ...(node.children ?? []).flatMap(layerNames),
]

const keysIn = (value: unknown): readonly string[] =>
  typeof value !== "object" || value === null
    ? []
    : Array.isArray(value)
      ? value.flatMap(keysIn)
      : Object.entries(value).flatMap(([key, inner]) => [key, ...keysIn(inner)])

describe("kit pieces", () => {
  it("holds only slide templates", () => {
    expect(files).toEqual([
      "cloud-zone",
      "co-brand-header",
      "cover",
      "logo-cover",
      "logo-strip",
      "partner-wall",
      "service-card",
    ])
  })

  it("resolves each concrete kit path the guides name", () => {
    const named = guides().flatMap((entry) =>
      [...entry.markdown.matchAll(/\bkit\/[a-z0-9-]+(?:\/[a-z0-9-]+)*(?![a-z0-9/-])/g)].map(([path]) => path),
    )
    expect(named).toContain("kit/cover")
    const templates = new Set(pieces().map(({ name }) => `kit/${name}`))
    for (const path of new Set(named)) {
      expect(templates.has(path) || guide(path) !== undefined, path).toBe(true)
    }
  })

  it("lists every piece file and opens each one with its size", () => {
    expect(files.length).toBeGreaterThan(0)
    expect(pieces().map((each) => each.name)).toEqual(files)
    for (const name of files) {
      const opened = piece(name, neutral)
      const box = (opened?.tree.props as { box?: { w: number; h: number } } | undefined)?.box
      expect(opened?.size).toEqual({ w: box?.w, h: box?.h })
    }
  })

  it("grows each piece into layers Doom accepts", () => {
    for (const { name } of pieces())
      expect(() =>
        doom.doomFromTree({ theme: testTheme, slides: [{ children: [piece(name, neutral)!.tree] }] }),
      ).not.toThrow()
  })

  it("holds names that every style resolves, each set only in its scope, when the piece is copied", () => {
    for (const { theme } of styles)
      for (const { name } of pieces()) {
        const tree = JSON.stringify(piece(name, variablesOf(theme, wide))!.tree)
        expect(tree, name).not.toMatch(/"\{[^{}"]+\}"/)
      }
  })

  it("refuses a name set outside its scope, naming the piece, field and name", () => {
    const tree = { props: { box: { w: 0, h: 0 }, layout: { gap: "{radius.card}" } } }
    expect(() => pieceFromFile("cover", tree, neutral)).toThrow(
      "kit/cover layout.gap: radius.card may set radius, not gap",
    )
  })

  it("refuses a number kept in the piece's own parameters, since every number lives in a variable", () => {
    const mark = { type: "shape", name: "Mark", props: { box: { w: "{parameters.markWidth}" } } }
    const tree = { parameters: { markWidth: 96 }, props: { box: { w: 0, h: 0 } }, children: [mark] }
    expect(() => pieceFromFile("cover", tree, neutral)).toThrow(
      "kit/cover box.w: parameters.markWidth belongs to no category",
    )
  })

  it("binds the cover's accent mark to its sizing names, so a style switch can resize it", () => {
    const mark = piece("cover", neutral)!.tree.children![0]!.props as Partial<doom.Props>
    expect(mark).toMatchObject({
      box: { w: neutral["sizing.accent.w"], h: neutral["sizing.accent.h"] },
      bound: { "box.w": "sizing.accent.w", "box.h": "sizing.accent.h" },
    })
  })

  it("refuses a piece that names a variable the deck does not have", () => {
    const tree = { props: { box: { w: 0, h: 0 }, layout: { gap: "{space.100}" } } }
    expect(() => pieceFromFile("cover", tree, {})).toThrow("kit/cover names space.100, which is not defined")
  })

  it("names only theme colours and text styles, so a piece follows any deck's theme", () => {
    for (const name of files) {
      const raw = readFileSync(`${piecesDir}/${name}.json`, "utf8")
      expect(raw, name).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
      expect(keysIn(JSON.parse(raw)), name).not.toContain("font")
    }
  })

  it("lists the structural pieces in the kit guide, and each names only layers its piece holds", () => {
    const lines = (guides().find((entry) => entry.name === "kit")?.markdown ?? "").split("\n").flatMap((line) => {
      const named = /^- `kit\/([a-z0-9-]+)`/.exec(line)
      return named === null || Object.hasOwn(needs, named[1]!) ? [] : [{ name: named[1]!, line }]
    })
    expect(files).toEqual(lines.map((each) => each.name).sort())
    for (const { name, line } of lines) {
      const layers = [...line.matchAll(/`([A-Z][A-Za-z0-9 ]*)`/g)].map((m) => m[1]!)
      expect(layers.length, name).toBeGreaterThan(0)
      expect(
        layers.filter((layer) => !layerNames(piece(name, neutral)!.tree).includes(layer)),
        name,
      ).toEqual([])
    }
  })

  it("opens nothing outside the pieces", () => {
    expect(piece("missing", neutral)).toBeUndefined()
    expect(piece("../package", neutral)).toBeUndefined()
    expect(piece("/etc/passwd", neutral)).toBeUndefined()
    expect(piece("", neutral)).toBeUndefined()
  })
})

const placed: Readonly<Record<string, readonly Spot[]>> = {
  cover: [{ x: 120, y: 320 }],
  "logo-cover": [{ x: 120, y: 80 }],
  "co-brand-header": [{ x: 120, y: 80 }],
  "partner-wall": [{ x: 120, y: 280 }],
  "logo-strip": [{ x: 120, y: 920 }],
  "service-card": [{ x: 120, y: 280 }],
  "cloud-zone": [{ x: 120, y: 280 }],
}

const doubled = (text: Text): Text => {
  const chars = text.chars
    .split("\n")
    .map((line) => `${line} ${line}`)
    .join("\n")
  return {
    ...text,
    chars,
    spans: text.spans.map((span) => (span.end === text.chars.length ? { ...span, end: chars.length } : span)),
  }
}

const longer = (node: doom.TreeNode): doom.TreeNode => {
  const props = node.props as { text?: Text } | undefined
  return {
    ...node,
    ...(props?.text === undefined ? {} : { props: { ...props, text: doubled(props.text) } as never }),
    children: node.children?.map(longer) ?? [],
  }
}

const at = (tree: doom.TreeNode, spot: Spot): doom.TreeNode => {
  const props = tree.props as { box: Record<string, unknown> }
  return { ...tree, props: { ...props, box: { ...props.box, ...spot } } as never }
}

const runSizes = (all: readonly doom.Resolved[]): readonly number[] =>
  all.flatMap((each) => [
    ...(each.text?.lines.flatMap((line) => line.runs.filter((run) => run.text.trim() !== "").map((run) => run.size)) ??
      []),
    ...runSizes(each.children),
  ])

describe("every piece in every library theme", () => {
  const estimate = doom.measureWith({})
  const themes = ["consulting", "editorial", "midnight", "neutral", "technical"]

  it("places each piece where a slide uses it", () => {
    expect(Object.keys(placed).sort()).toEqual(files)
  })

  for (const words of ["sample", "twice as long"] as const)
    it(`lays out with ${words} words: nothing spills, overlaps, leaves the slide or reads under 24 px`, () => {
      for (const theme of themes)
        for (const each of pieces()) {
          const drawn = piece(each.name, variablesOf(style(theme)!.theme, wide))!.tree
          const tree = words === "sample" ? drawn : longer(drawn)
          const grown = doom.doomFromTree({
            theme: style(theme)!.theme,
            slides: [{ children: placed[each.name]!.map((spot) => at(tree, spot)) }],
          })
          const slide = grown.slides[0]!
          const where = `${each.name} in ${theme}`
          const problems = doom.layoutProblems(grown.doom, [slide], estimate, problemRules)
          expect(
            problems.filter((problem) => words === "sample" || problem.code !== "lone-word"),
            where,
          ).toEqual([])
          expect(Math.min(...runSizes(doom.resolveSlide(grown.doom, slide, estimate))), where).toBeGreaterThanOrEqual(
            24,
          )
        }
    })
})
