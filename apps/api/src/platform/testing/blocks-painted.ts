import * as doom from "@airdesign/doom"
import { blocks, formats, problemRules, styles, type Need } from "@airdesign/taste"
import { numberUnitPairs } from "@airdesign/taste/testing"
import { expect, it } from "vitest"
import { blockPainter, looksOf, resolvedTexts, type ResolvedText } from "./painted-block.js"

const paint = blockPainter()
const estimate = doom.measureWith({})
const looks = looksOf(styles)

type Finding = {
  readonly block: string
  readonly style: string
  readonly format: string
  readonly width: number
  readonly text: string
  readonly size: "minimum" | "default"
}

function shown(lines: readonly doom.ResolvedLine[], chars: string): string {
  return lines.map(({ start, end }) => chars.slice(start, end).trimEnd()).join(" / ")
}

function splitAmounts({ chars, lines }: ResolvedText): string[] {
  const starts = lines.slice(1).map(({ start }) => start)
  return Array.from(numberUnitPairs(chars)).flatMap(({ text, from, to }) =>
    starts.some((start) => from <= start && start <= to) ? [text] : [],
  )
}

function message({ block, style, format, width, size, text }: Finding): string {
  return `${block} / ${style} / ${format} / ${String(width)} px (${size}): ${text}`
}

async function findingsAt(
  name: string,
  theme: doom.Theme,
  style: string,
  format: (typeof formats)[number],
  width: number | undefined,
  input: unknown = {},
): Promise<readonly Finding[]> {
  const { fold, slide, actualWidth, measure, texts } = await paint({ name, theme, size: format.size, width, input })
  const size = width === undefined ? "default" : "minimum"
  const finding = { block: name, style, format: format.name, width: actualWidth, size } as const
  const fail = (text: string) => new Error(message({ ...finding, text }))
  const planned = new Map(
    resolvedTexts(doom.resolveSlide(fold, slide, estimate), fold).map(({ id, lines }) => [id, lines.length]),
  )
  const lineCounts = texts.flatMap(({ id, chars, lines }) => {
    const count = planned.get(id)
    if (count === undefined) throw fail(`no planned lines for ${JSON.stringify(chars)}`)
    return count >= lines.length
      ? []
      : [
          {
            ...finding,
            text: `${JSON.stringify(chars)}: planned ${String(count)}, painted ${String(lines.length)} (${shown(lines, chars)})`,
          },
        ]
  })
  const byId = new Map(texts.map((text) => [text.id, text]))
  const wordProblems = doom.layoutProblems(fold, [slide], measure, problemRules).flatMap((problem) => {
    const text = byId.get(problem.node)
    if (text === undefined || (problem.code !== "broken-word" && problem.code !== "lone-word")) return []
    const words = problem.code === "broken-word" ? `breaks ${problem.word}` : `leaves ${shown(text.lines, text.chars)}`
    return [{ ...finding, text: words }]
  })
  const amountProblems = texts.flatMap((text) =>
    splitAmounts(text).map((pair) => ({
      ...finding,
      text: `splits ${JSON.stringify(pair)} (${shown(text.lines, text.chars)})`,
    })),
  )
  return [...lineCounts, ...wordProblems, ...amountProblems]
}

type Block = ReturnType<typeof blocks>[number]

async function sweep({ name, minimum }: Block): Promise<readonly string[]> {
  const findings: Finding[] = []
  for (const { style, theme } of looks)
    for (const format of formats) {
      findings.push(...(await findingsAt(name, theme, style, format, minimum.w)))
      findings.push(...(await findingsAt(name, theme, style, format, undefined)))
    }
  return findings.map(message)
}

const filesByNeed: Record<Need, number> = { compare: 4, explain: 4, plan: 4, prove: 6, show: 4, state: 2 }
const maxBlocksPerFile = 12

export function testPaintedBlocks(need: Need, file = 1): void {
  const cases = blocks().filter((entry) => entry.need === need)
  const files = filesByNeed[need]
  if (cases.length > files * maxBlocksPerFile) throw new Error(`Split the painted ${need} sweep into more files`)
  it.each(cases.filter((_, index) => (index % files) + 1 === file))(
    "paints $name with offline fonts at its minimum and default widths",
    async (entry) => {
      expect(await sweep(entry)).toEqual([])
    },
    60_000,
  )
}

export function testPaintedPositioningMap(): void {
  it("keeps the number and unit together in the positioning map key", async () => {
    const focal = "Cadillac Lyriq (19 kW charge)"
    const props = {
      focal,
      items: [
        [focal, 303, 7],
        ["Mini Countryman SE", 212, 8],
        ["Chevrolet Equinox EV", 307, 9],
        ["Toyota bZ4X", 222, 10],
        ["Tesla Model Y", 311, 11],
        ["Nissan Ariya", 272, 12],
      ],
    }
    const findings = []
    for (const { style, theme } of looks) {
      findings.push(...(await findingsAt("positioning-map", theme, style, formats[0]!, undefined, props)))
    }
    expect(findings.filter(({ text }) => text.startsWith("splits ")).map(message)).toEqual([])
  })
}
