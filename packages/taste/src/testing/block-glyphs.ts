import * as doom from "@airdesign/doom"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { TemplateNode } from "../tree/index.js"
import { blocksByNeed } from "../catalog/block-list.js"
import type { Need } from "../variables/index.js"
import { resolvedTree } from "../catalog/index.js"
import { formats, styles, variablesOf } from "../index.js"
import { kitFor } from "../parts/index.js"
import coverage from "./block-font-coverage.js"
import { sampleOf } from "./samples.js"

type Faces = Readonly<Record<string, Readonly<Record<number, { normal: number; italic: number }>>>>

const faces: Faces = coverage.faces
const codePoints = coverage.codePoints.map((lines) => {
  const points = new Set<number>()
  for (const range of lines.join(" ").split(" ")) {
    const [first, last = first] = range.split("-")
    const start = Number.parseInt(first ?? "", 16)
    const end = Number.parseInt(last ?? "", 16)
    for (let point = start; point <= end; point++) points.add(point)
  }
  return points
})
const measure = doom.measureWith({})
const facesOf = ({ fonts, textStyles }: doom.Theme) =>
  JSON.stringify([
    fonts,
    Object.entries(textStyles).map(([role, { size: _size, lineHeight: _line, tracking: _tracking, ...face }]) => [
      role,
      face,
    ]),
  ])

const themes = [
  ...new Map(
    styles
      .flatMap(({ id, theme, variants }) => [
        ...variants.map(({ name, theme }) => ({ style: `${id}/${name}`, theme })),
        { style: id, theme },
      ])
      .map((look) => [facesOf(look.theme), look]),
  ).values(),
]

function textTrees(nodes: readonly TemplateNode[]): TemplateNode[] {
  return nodes.flatMap(({ type, name, props, children = [] }) => {
    const layers = textTrees(children)
    const text = props?.text
    if (text === undefined && layers.length === 0) return []
    return [{ type, name, ...(text === undefined ? {} : { props: { text } }), children: layers }]
  })
}

function* paintedRuns(fold: doom.Doom, theme: doom.Theme): Generator<{ role: string; run: doom.ResolvedRun }> {
  for (const node of fold.nodes.values()) {
    const text = doom.propOf(node, "text")
    if (text === undefined) continue
    for (const line of measure(text, theme, null).lines) {
      for (const run of line.runs) {
        yield { role: text.style, run }
        if (text.overflow === "ellipsis") yield { role: text.style, run: { ...run, text: "…" } }
      }
      if (line.label !== undefined) yield { role: text.style, run: line.label.run }
    }
  }
}

const symbolsAt = faces["Noto Sans Symbols 2"]?.[400]?.normal
const symbols = symbolsAt === undefined ? undefined : codePoints[symbolsAt]
const drawsAsSymbol = (char: string, point: number) =>
  /\p{Extended_Pictographic}|\p{So}/u.test(char) && symbols?.has(point) === true

function* missingGlyphs({ font, bold, italic, text }: doom.ResolvedRun) {
  const { family, weight } = doom.paintedFace(font, bold ? 700 : 400, undefined)
  const slant = italic ? "italic" : "normal"
  const index = faces[family]?.[weight]?.[slant]
  const points = index === undefined ? undefined : codePoints[index]
  for (const char of new Set(text.normalize("NFC"))) {
    if (/\p{Default_Ignorable_Code_Point}/u.test(char)) continue
    const point = char.codePointAt(0) ?? 0
    if (points?.has(point) || (points !== undefined && drawsAsSymbol(char, point))) continue
    const code = point.toString(16).toUpperCase().padStart(4, "0")
    const reason = points === undefined ? "has no coverage data for" : "cannot draw"
    yield `${family} ${weight} ${slant} ${reason} ${JSON.stringify(char)} (U+${code})`
  }
}

const cases = themes.flatMap(({ style, theme }) =>
  formats.map(({ name: format, size }) => ({ style, theme, format, size })),
)

export function testBlockGlyphs(need: Need) {
  const blocks: readonly (typeof blocksByNeed)[Need][number][] = blocksByNeed[need]
  describe.each(blocks)("$name", (definition) => {
    const { name, forms } = definition
    const sample = sampleOf(name)
    const inputs = Object.keys(sample).length === 0 ? [{}] : [{}, sample]
    const runs: { at: string; run: doom.ResolvedRun }[] = []
    for (const deck of cases) {
      beforeAll(() => {
        const { style, theme, format, size } = deck
        const kit = kitFor(definition, { variables: variablesOf(theme, size) })
        const frames = inputs.flatMap((props) =>
          forms.flatMap((form) => textTrees([definition.build(props, kit, form).frame])),
        )
        for (const frame of frames) {
          const child = resolvedTree(name, frame, { theme, size })
          const { doom: fold } = doom.doomFromTree({ theme, size, slides: [{ children: [child] }] })
          for (const { role, run } of paintedRuns(fold, theme))
            runs.push({ at: `${name} / ${style} / ${format} / ${role}`, run })
        }
      })
    }
    afterAll(() => {
      runs.length = 0
    })
    it("draws default and sample text with covered glyphs", () => {
      const missing = new Set<string>()
      for (const { at, run } of runs) {
        for (const glyph of missingGlyphs(run)) missing.add(`${at}: ${glyph}`)
      }
      expect([...missing]).toEqual([])
    })
  })
}
