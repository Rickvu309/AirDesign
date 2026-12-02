import * as doom from "@airdesign/doom"
import { block, blocks, formats, problemRules, styles, type Need } from "@airdesign/taste"
import { expect, it } from "vitest"
import { fontShelf, shelfFolder } from "../../../../../scripts/font-shelf.mjs"
import { loadMeasure } from "../bake-measure.js"
import { FontSource } from "../font-source.js"

const offlineFonts = new FontSource(fontShelf(shelfFolder), async (url) => {
  throw new Error(`Missing offline font asset ${String(url)}`)
})
const estimate = doom.measureWith({})
const looks = styles.flatMap(({ id, theme, variants }) => [
  { style: id, theme },
  ...variants.map(({ name, theme }) => ({ style: `${id}/${name}`, theme })),
])

type ResolvedText = {
  readonly id: doom.NodeId
  readonly chars: string
  readonly lines: readonly doom.ResolvedLine[]
}

type Finding = {
  readonly block: string
  readonly style: string
  readonly format: string
  readonly width: number
  readonly text: string
  readonly size: "minimum" | "default"
}

function propsOf(tree: doom.TreeNode) {
  if (tree.props === undefined || typeof tree.props === "function") throw new Error("A block must have resolved props")
  return tree.props
}

function resolvedTexts(nodes: readonly doom.Resolved[], fold: doom.Doom): readonly ResolvedText[] {
  const found: ResolvedText[] = []
  const visit = (node: doom.Resolved) => {
    const id = doom.readNodeId(node.id)
    if (id === undefined) throw new Error(`Invalid node id ${node.id}`)
    const text = doom.propOf(fold.nodes.get(id), "text")
    if (text !== undefined && node.text !== null) found.push({ id, chars: text.chars, lines: node.text.lines })
    node.children.forEach(visit)
  }
  nodes.forEach(visit)
  return found
}

function shown(lines: readonly doom.ResolvedLine[], chars: string): string {
  return lines.map(({ start, end }) => chars.slice(start, end).trimEnd()).join(" / ")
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
): Promise<readonly Finding[]> {
  const room = width === undefined ? {} : { w: width }
  const tree = block(name, {}, { theme, size: format.size, room })
  const props = propsOf(tree)
  const box = props.box
  if (box === undefined) throw new Error(`${name} has no box`)
  const placed = width === undefined ? tree : { ...tree, props: { ...props, box: { ...box, x: 0, y: 0, w: width } } }
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [placed] }] })
  const [slide] = grown.slides
  if (slide === undefined) throw new Error("The sweep needs a slide")
  const actualWidth = width ?? box.w
  const size = width === undefined ? "default" : "minimum"
  const finding = { block: name, style, format: format.name, width: actualWidth, size } as const
  const fail = (text: string) => new Error(message({ ...finding, text }))
  const measure = await loadMeasure(
    offlineFonts,
    grown.doom,
    (measure) => doom.resolveSlide(grown.doom, slide, (...args) => measure(...args)),
    () => false,
    { requireFonts: true },
  )
  if (measure === "fonts") throw fail("failed to load offline fonts")
  const planned = new Map(
    resolvedTexts(doom.resolveSlide(grown.doom, slide, estimate), grown.doom).map(({ id, lines }) => [
      id,
      lines.length,
    ]),
  )
  const painted = doom.resolveSlide(grown.doom, slide, measure)
  if (painted[0]?.box.w !== actualWidth) throw fail("the block resolved at " + String(painted[0]?.box.w) + " px")
  const texts = resolvedTexts(painted, grown.doom)
  const pending = texts.find(({ lines }) => lines.some((line) => line.pending))
  if (pending !== undefined) throw fail("font still pending for " + pending.chars)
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
  const wordProblems = doom.layoutProblems(grown.doom, grown.slides, measure, problemRules).flatMap((problem) => {
    const text = byId.get(problem.node)
    if (text === undefined || (problem.code !== "broken-word" && problem.code !== "lone-word")) return []
    const words = problem.code === "broken-word" ? `breaks ${problem.word}` : `leaves ${shown(text.lines, text.chars)}`
    return [{ ...finding, text: words }]
  })
  return [...lineCounts, ...wordProblems]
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
