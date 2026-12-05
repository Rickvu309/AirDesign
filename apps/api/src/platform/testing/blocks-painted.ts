import * as doom from "@airdesign/doom"
import { blocks, formats, problemRules, styles, variablesOf, type Need } from "@airdesign/taste"
import { numberUnitPairs } from "@airdesign/taste/testing"
import { expect, it } from "vitest"
import { blockPainter, looksOf, resolvedTexts, type ResolvedText } from "./painted-block.js"

const paint = blockPainter()
const estimate = doom.measureWith({})
const looks = looksOf(styles)

type Dimensions = Pick<doom.Props["box"], "w" | "h">
type Block = ReturnType<typeof blocks>[number]

type Finding = {
  readonly at: string
  readonly text: string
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

const message = ({ at, text }: Finding) => `${at}: ${text}`

async function findingsAt({
  name,
  theme,
  format,
  label,
  room = {},
  input = {},
}: {
  name: string
  theme: doom.Theme
  format: (typeof formats)[number]
  label: string
  room?: Partial<Dimensions>
  input?: unknown
}) {
  const { fold, slide, measure, painted, texts } = await paint({ name, theme, size: format.size, room, input })
  const box = painted[0]!.box
  const at = `${label} at ${String(box.w)} × ${String(box.h)} px`
  const planned = new Map(
    resolvedTexts(doom.resolveSlide(fold, slide, estimate), fold).map(({ id, lines }) => [id, lines.length]),
  )
  const byId = new Map(texts.map((text) => [text.id, text]))
  const nameOf = (id: doom.NodeId) => doom.propOf(fold.nodes.get(id), "name") ?? id
  const lineCounts = texts.flatMap(({ id, chars, lines }) => {
    const count = planned.get(id)
    if (count === undefined) throw new Error(`${at}: no planned lines for ${JSON.stringify(chars)}`)
    return count >= lines.length
      ? []
      : [`${JSON.stringify(chars)}: planned ${String(count)}, painted ${String(lines.length)} (${shown(lines, chars)})`]
  })
  const layoutProblems = doom.slideLayoutProblems(fold, slide, painted, measure, problemRules).map((problem) => {
    const text = byId.get(problem.node)
    if (problem.code === "broken-word") return `breaks ${problem.word}`
    if (problem.code === "lone-word" && text !== undefined) return `leaves ${shown(text.lines, text.chars)}`
    return `${nameOf(problem.node)} ${problem.code}${"with" in problem ? ` with ${nameOf(problem.with)}` : ""}`
  })
  const amountProblems = texts.flatMap((text) =>
    splitAmounts(text).map((pair) => `splits ${JSON.stringify(pair)} (${shown(text.lines, text.chars)})`),
  )
  const findings = [...lineCounts, ...layoutProblems, ...amountProblems].map((text) => ({ at, text }))
  return { box, findings }
}

const decks = looks.flatMap(({ style, theme }) =>
  formats.map((format) => {
    const variables = variablesOf(theme, format.size)
    const listed = new Map(blocks(variables, theme).map((entry) => [entry.name, entry]))
    return { style, theme, format, variables, listed }
  }),
)

async function sweep(name: string, announce: (message: string) => Promise<unknown>): Promise<readonly string[]> {
  const findings: string[] = []
  for (const { style, theme, format, variables, listed } of decks) {
    const entry: Block | undefined = listed.get(name)
    if (entry === undefined) throw new Error(`${name} is not listed`)
    const region = entry.fills === "slide" ? "layout.slide" : "layout.region.body"
    const room = { w: Number(variables[`${region}.w`]), h: Number(variables[`${region}.h`]) }
    const selections = [{ variant: "defaults", props: {}, minimum: entry.minimum }, ...entry.variantMinimums]
    for (const { variant, props, minimum } of selections) {
      const label = `${name} (${variant}) / ${style} / ${format.name}`
      const draw = async (size: string, box: Partial<Dimensions> = {}) => {
        const context = `${label} / ${size}`
        try {
          const painted = await findingsAt({ name, theme, format, label: context, room: box, input: props })
          findings.push(...painted.findings.map(message))
          if (painted.box.w > room.w || painted.box.h > room.h)
            findings.push(`${context}: ${String(painted.box.w)} × ${String(painted.box.h)} px exceeds slide room`)
          return painted.box
        } catch (error) {
          findings.push(`${context}: ${String(error)}`)
          return undefined
        }
      }
      const own = await draw("default")
      await draw("minimum", minimum)
      if (own === undefined) continue
      const wanted = { w: own.w * 1.5, h: own.h * 1.5 }
      const capped = wanted.w > room.w || wanted.h > room.h
      const large = await draw(capped ? "1.5x (capped by slide room)" : "1.5x", {
        w: Math.min(wanted.w, room.w),
        h: Math.min(wanted.h, room.h),
      })
      if (capped && large !== undefined)
        await announce(`${label} / 1.5x capped at ${String(large.w)} × ${String(large.h)} px`)
    }
  }
  return findings
}

const filesByNeed: Record<Need, number> = { compare: 5, explain: 8, plan: 5, prove: 6, show: 4, state: 2 }
const maxBlocksPerFile = 12

export function testPaintedBlocks(need: Need, file = 1): void {
  const cases = blocks().filter((entry) => entry.need === need)
  const files = filesByNeed[need]
  if (cases.length > files * maxBlocksPerFile) throw new Error(`Split the painted ${need} sweep into more files`)
  it.for(cases.filter((_, index) => (index % files) + 1 === file))(
    "paints $name and each named variant at minimum, default and one-and-a-half size with offline fonts",
    { timeout: 60_000 },
    async ({ name }, { annotate }) => {
      expect(await sweep(name, annotate)).toEqual([])
    },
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
    const findings: Finding[] = []
    for (const { style, theme } of looks) {
      const format = formats[0]!
      const label = `positioning-map / ${style} / ${format.name}`
      findings.push(...(await findingsAt({ name: "positioning-map", theme, format, label, input: props })).findings)
    }
    expect(findings.filter(({ text }) => text.startsWith("splits ")).map(message)).toEqual([])
  })
}
