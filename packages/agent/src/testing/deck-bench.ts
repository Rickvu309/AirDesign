import * as doom from "@airdesign/doom"
import { offeredStyles } from "@airdesign/taste"

import { callTool, type Session } from "../call-tool.js"
import type { DeckHost } from "../deck-host.js"
import { exampleAccent } from "../example-art.js"
import { brandImages } from "./brand-logos.js"
import type { DeckBrief } from "./deck-briefs.js"
import { memoryDecks } from "./memory-decks.js"
import { evalDeckId } from "./score.js"

export const physicsCodes: ReadonlySet<string> = new Set([
  "overflow",
  "overlap",
  "off-slide",
  "low-contrast",
  "missing-image",
  "low-resolution",
  "broken-word",
  "placeholder",
  "line-crosses-text",
  "rule-crosses-text",
  "line-crossing",
  "line-behind-box",
])

export type Telemetry = {
  readonly turns?: number
  readonly toolCalls?: number
  readonly ops?: number
  readonly ms?: number
  readonly inputTokens?: number
  readonly outputTokens?: number
  readonly cost?: number
}

type Counts = Readonly<Record<string, number>>

export type Defects = {
  readonly checked: boolean
  readonly physics: Counts
  readonly advisory: Counts
  readonly hard: number
  readonly soft: number
}

export type Variety = {
  readonly slides: number
  readonly layouts: number
  readonly repeats: number
  readonly sizes: { readonly min: number; readonly max: number; readonly ratio: number; readonly steps: number }
  readonly coverage: number
  readonly blank: number
  readonly native: number
  readonly linked: number
}

export type Survival = {
  readonly text: boolean
  readonly restyle: boolean
  readonly resize: boolean
  readonly undo: boolean
  readonly export: boolean
  readonly notes: readonly string[]
}

export type BriefFit = {
  readonly slides: boolean
  readonly facts: number
  readonly missing: readonly string[]
}

export type DeckScore = {
  readonly defects: Defects
  readonly variety: Variety
  readonly survival: Survival
  readonly brief?: BriefFit
  readonly telemetry: Telemetry
}

export type ExportSlide = {
  readonly id: string
  readonly nodes: readonly doom.Resolved[]
  readonly background: readonly doom.ResolvedPaint[]
}

type FontMeasure = NonNullable<DeckHost["measure"]>

export type BenchOptions = {
  readonly measure: FontMeasure
  readonly brief?: DeckBrief
  readonly telemetry?: Telemetry
  readonly style?: string
  readonly images?: Images
  readonly pdf?: (
    slides: readonly ExportSlide[],
    size: { readonly w: number; readonly h: number },
  ) => Promise<Uint8Array>
}

type Found = {
  readonly findings?: readonly { readonly code: string }[]
  readonly more?: Counts
  readonly note?: string
}

const partly = /unchecked|unknown/

type Images = NonNullable<DeckHost["images"]>

const sized =
  (images: Images): Images =>
  async (deck, names) =>
    new Map(
      [...(await images(deck, names))].map(([name, image]) => [
        name,
        image.ok && (image.width === undefined || image.height === undefined)
          ? { ok: false, refusal: "unreachable" as const }
          : image,
      ]),
    )

type Call = ReturnType<typeof opened>["call"]

type Reads = { readonly images: Images; readonly measure: FontMeasure }

function opened(fold: doom.Doom, { images, measure }: Reads) {
  const host = {
    ...memoryDecks(() => fold, new Map([[evalDeckId, fold]])),
    images: sized(images),
    measure,
  }
  let calls = 0
  const session: Session = { agent: "bench", mint: () => `bench${String((calls += 1))}` }
  const call = (tool: string, raw: Record<string, unknown>) => {
    session.once = `once${String((calls += 1))}`
    return callTool(tool, { deck: evalDeckId, ...raw }, session, host)
  }
  const now = () => host.decks.get(evalDeckId as never) ?? fold
  return { call, now }
}

const tally = (codes: readonly (readonly [string, number])[]) => {
  const counts: Record<string, number> = {}
  for (const [code, count] of codes) counts[code] = (counts[code] ?? 0) + count
  return counts
}

const sum = (counts: Counts) => Object.values(counts).reduce((total, count) => total + count, 0)

export function splitDefects(codes: Counts, checked = true): Defects {
  const entries = Object.entries(codes)
  const physics = tally(entries.filter(([code]) => physicsCodes.has(code)))
  const advisory = tally(entries.filter(([code]) => !physicsCodes.has(code)))
  return { checked, physics, advisory, hard: sum(physics), soft: sum(advisory) }
}

async function defectsIn(call: Call): Promise<Defects> {
  const answer = await call("airdesign_execute", { script: "findings()" })
  if (!answer.ok) return splitDefects({}, false)
  const found = answer.fields.result as Found
  const codes = tally([
    ...(found.findings ?? []).map(({ code }) => [code, 1] as const),
    ...Object.entries(found.more ?? {}),
  ])
  return splitDefects(codes, !partly.test(found.note ?? ""))
}

const cells = { across: 48, down: 27 }

function covered(boxes: readonly Rect[], size: { readonly w: number; readonly h: number }): number {
  let hit = 0
  for (let row = 0; row < cells.down; row += 1)
    for (let column = 0; column < cells.across; column += 1) {
      const x = ((column + 0.5) * size.w) / cells.across
      const y = ((row + 0.5) * size.h) / cells.down
      if (boxes.some((each) => x >= each.x && x < each.x + each.w && y >= each.y && y < each.y + each.h)) hit += 1
    }
  return hit / (cells.across * cells.down)
}

const grid = { across: 6, down: 4 }

function fingerprintOf(nodes: readonly Placed[], size: { readonly w: number; readonly h: number }): string {
  const at = (value: number, whole: number, steps: number) =>
    Math.max(0, Math.min(steps, Math.round((value / whole) * steps)))
  return nodes
    .map(({ box, kind }) =>
      [
        kind,
        at(box.x, size.w, grid.across),
        at(box.y, size.h, grid.down),
        at(box.w, size.w, grid.across),
        at(box.h, size.h, grid.down),
      ].join(""),
    )
    .toSorted()
    .join("|")
}

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

type Placed = { readonly box: Rect; readonly kind: string }

function paintedIn(nodes: readonly doom.Resolved[], parent: doom.PlacedBox | null): readonly Placed[] {
  return nodes.flatMap((node) => {
    if (node.opacity <= 0) return []
    const at = doom.placeBox(node.id as doom.NodeId, node.box, parent)
    const { left, top, right, bottom } = at.bounds
    const line = node.geometry?.kind === "line"
    const words = node.text?.lines.some((each) => each.runs.some((run) => run.text.trim() !== "")) === true
    const paint = [...(line ? [] : node.fills), ...(node.stroke === null ? [] : node.strokes)].some(
      (each) => each.opacity > 0,
    )
    const kind = line ? "l" : words ? "t" : "b"
    return [
      ...(words || paint || doom.ownsArt(node.geometry)
        ? [{ box: { x: left, y: top, w: right - left, h: bottom - top }, kind }]
        : []),
      ...paintedIn(node.children, at),
    ]
  })
}

function sizesIn(nodes: readonly doom.Resolved[]): readonly number[] {
  return nodes.flatMap((node) => [
    ...(node.text?.lines.flatMap((line) => line.runs.filter((run) => run.text.trim() !== "").map((run) => run.size)) ??
      []),
    ...sizesIn(node.children),
  ])
}

function varietyOf(fold: doom.Doom, measure: doom.Measure): Variety {
  const { size } = doom.deckOf(fold)
  const slides = doom.slidesOf(fold)
  const prints: string[] = []
  const sizes = new Set<number>()
  let coverage = 0
  let blank = 0
  let native = 0
  let linked = 0
  for (const { id } of slides) {
    const nodes = doom.resolveSlide(fold, id, measure)
    const painted = paintedIn(nodes, null)
    prints.push(fingerprintOf(painted, size))
    for (const each of sizesIn(nodes)) sizes.add(Math.round(each))
    const share = covered(
      painted.map(({ box }) => box),
      size,
    )
    coverage += share
    if (share === 0) blank += 1
    for (const child of fold.children.get(id) ?? []) {
      if (doom.propOf(fold.nodes.get(child), "origin") === undefined) native += 1
      else linked += 1
    }
  }
  const sorted = [...sizes].toSorted((a, b) => a - b)
  const min = sorted[0] ?? 0
  const max = sorted.at(-1) ?? 0
  return {
    slides: slides.length,
    layouts: new Set(prints).size,
    repeats: prints.filter((print, at) => at > 0 && print === prints[at - 1]).length,
    sizes: { min, max, ratio: min === 0 ? 0 : max / min, steps: sorted.length },
    coverage: slides.length === 0 ? 0 : coverage / slides.length,
    blank,
    native,
    linked,
  }
}

const textOf = (fold: doom.Doom, id: doom.NodeId) => doom.propOf(fold.nodes.get(id), "text")?.chars

function visible(fold: doom.Doom, id: doom.NodeId): readonly doom.NodeId[] {
  const node = fold.nodes.get(id)
  if (doom.propOf(node, "hidden") === true || doom.propOf(node, "opacity") === 0) return []
  return [id, ...(fold.children.get(id) ?? []).flatMap((child) => visible(fold, child))]
}

const shownLayers = (fold: doom.Doom) => doom.slidesOf(fold).flatMap(({ id }) => visible(fold, id))

const deckWords = (fold: doom.Doom) =>
  shownLayers(fold)
    .map((id) => textOf(fold, id) ?? "")
    .join("\n")

const contentOf = (fold: doom.Doom) =>
  doom.slidesOf(fold).map(({ id }) =>
    doom.descendantsOf(fold, id).map((node) => {
      const { rev: _rev, ...rest } = fold.nodes.get(node.id)!
      return [rest, fold.children.get(node.id) ?? []]
    }),
  )

const layersOf = (fold: doom.Doom) =>
  doom.slidesOf(fold).reduce((total, { id }) => total + doom.descendantsOf(fold, id).length, 0)

const firstText = (fold: doom.Doom) =>
  shownLayers(fold).find(
    (id) => (textOf(fold, id) ?? "").trim() !== "" && doom.propOf(fold.nodes.get(id), "origin") === undefined,
  )

const edited = "Edited by the bench"

type Check = { readonly pass: boolean; readonly note?: string }

const failed = (note: string): Check => ({ pass: false, note })

const kept: Check = { pass: true }

async function held(name: string, call: Call, base: Defects): Promise<Check> {
  const after = await defectsIn(call)
  if (base.checked && !after.checked) return failed(`${name}: findings went unchecked`)
  const added = Object.entries(after.physics).flatMap(([code, count]) =>
    count > (base.physics[code] ?? 0) ? [code] : [],
  )
  return added.length === 0 ? kept : failed(`${name}: new physics defects ${added.join(", ")}`)
}

type Bench = { readonly reads: Reads; readonly base: Defects }

async function textSurvives(fold: doom.Doom, { reads, base }: Bench): Promise<Check> {
  const target = firstText(fold)
  if (target === undefined) return failed("text: no text layer to edit")
  const { call, now } = opened(fold, reads)
  const answer = await call("airdesign_execute", {
    script: `update({ target: ${JSON.stringify(target)}, text: ${JSON.stringify(edited)} })`,
  })
  if (!answer.ok) return failed(`text: refused ${String(answer.fields.refusal)}`)
  if (textOf(now(), target) !== edited) return failed("text: the edit did not land")
  if (layersOf(now()) !== layersOf(fold)) return failed("text: layers changed")
  return held("text", call, base)
}

const looks = () => [
  ...offeredStyles.flatMap(({ id, variants }) => [
    { style: id },
    ...variants.map(({ name }) => ({ style: id, variant: name })),
  ]),
  { colors: { accent1: exampleAccent } },
]

async function restyleSurvives(fold: doom.Doom, asked: string | undefined, { reads, base }: Bench): Promise<Check> {
  const { theme } = doom.deckOf(fold)
  const tried: readonly object[] = asked === undefined ? looks() : [{ style: asked }]
  let note = "restyle: no style changed the theme"
  for (const look of tried) {
    const { call, now } = opened(fold, reads)
    const answer = await call("airdesign_execute", { script: `variables(${JSON.stringify(look)})` })
    if (!answer.ok) note = `restyle: refused ${String(answer.fields.refusal)}`
    else if (layersOf(now()) !== layersOf(fold)) return failed("restyle: layers changed")
    else if (!doom.sameValue(doom.deckOf(now()).theme, theme)) return held("restyle", call, base)
  }
  return failed(note)
}

type Size = { readonly w: number; readonly h: number }

async function resizeSurvives(fold: doom.Doom, there: Size, back: Size, { reads, base }: Bench): Promise<Check> {
  const { call, now } = opened(fold, reads)
  for (const { w, h } of [there, back]) {
    const size = { w, h }
    const answer = await call("airdesign_execute", { script: `variables({ size: ${JSON.stringify(size)} })` })
    if (!answer.ok) return failed(`resize: refused ${String(answer.fields.refusal)}`)
    const landed = doom.deckOf(now()).size
    if (landed.w !== w || landed.h !== h) return failed("resize: the size did not change")
    if (layersOf(now()) !== layersOf(fold)) return failed("resize: layers changed")
    const after = await held(`resize to ${String(size.w)}x${String(size.h)}`, call, base)
    if (!after.pass) return after
  }
  return deckWords(now()) === deckWords(fold) ? kept : failed("resize: words changed on the way back")
}

async function undoSurvives(fold: doom.Doom, { reads }: Bench): Promise<Check> {
  const target = firstText(fold)
  if (target === undefined) return failed("undo: no text layer to edit")
  const { call, now } = opened(fold, reads)
  const before = contentOf(fold)
  const answer = await call("airdesign_execute", {
    script: `update({ target: ${JSON.stringify(target)}, text: ${JSON.stringify(edited)} })`,
  })
  if (!answer.ok) return failed(`undo: edit refused ${String(answer.fields.refusal)}`)
  const after = contentOf(now())
  const runId = answer.fields.runId
  if (!(await call("airdesign_undo_run", { runId })).ok) return failed("undo: refused")
  if (!doom.sameValue(contentOf(now()), before)) return failed("undo: the deck did not return to where it was")
  if (!(await call("airdesign_undo_run", { runId, redo: true })).ok) return failed("redo: refused")
  if (!doom.sameValue(contentOf(now()), after)) return failed("redo: the edit did not come back")
  return { pass: true }
}

const finite = (value: number) => Number.isFinite(value)

function resolvedHolds(nodes: readonly doom.Resolved[]): boolean {
  return nodes.every(
    ({ box, text, children }) =>
      [box.x, box.y, box.w, box.h].every(finite) &&
      (text?.lines.every((line) => line.runs.every((run) => finite(run.size) && run.size > 0)) ?? true) &&
      resolvedHolds(children),
  )
}

const pdfMagic = [0x25, 0x50, 0x44, 0x46]

async function exportSurvives(fold: doom.Doom, measure: doom.Measure, pdf: BenchOptions["pdf"]): Promise<Check> {
  const slides: ExportSlide[] = []
  for (const { id } of doom.slidesOf(fold)) {
    const { layers } = doom.resolveSlideChecked(fold, id, measure, doom.solveLayout(fold, id, measure))
    if (layers === "stopped") return failed(`export: slide ${id} stopped resolving`)
    if (!resolvedHolds(layers)) return failed(`export: slide ${id} resolves to a broken box or text`)
    slides.push({ id, nodes: layers, background: doom.slideBackground(fold, id) })
  }
  if (pdf === undefined) return { pass: true }
  const bytes = await pdf(slides, doom.deckOf(fold).size)
  return pdfMagic.every((byte, at) => bytes[at] === byte) ? { pass: true } : failed("export: not a PDF")
}

async function guarded(name: string, check: () => Promise<Check>): Promise<Check> {
  try {
    return await check()
  } catch (error) {
    return failed(`${name}: threw ${error instanceof Error ? error.message : String(error)}`)
  }
}

const wide = { w: 1920, h: 1080 }
const standard = { w: 1440, h: 1080 }

async function survivalOf(
  fold: doom.Doom,
  bench: Bench,
  measure: doom.Measure,
  { style, pdf }: Pick<BenchOptions, "style" | "pdf">,
): Promise<Survival> {
  const { size } = doom.deckOf(fold)
  const other = size.w === wide.w && size.h === wide.h ? standard : wide
  const checks = [
    await guarded("text", () => textSurvives(fold, bench)),
    await guarded("restyle", () => restyleSurvives(fold, style, bench)),
    await guarded("resize", () => resizeSurvives(fold, other, size, bench)),
    await guarded("undo", () => undoSurvives(fold, bench)),
    await guarded("export", () => exportSurvives(fold, measure, pdf)),
  ]
  const [text, restyle, resize, undo, exported] = checks.map(({ pass }) => pass)
  return {
    text: text!,
    restyle: restyle!,
    resize: resize!,
    undo: undo!,
    export: exported!,
    notes: checks.flatMap(({ note }) => (note === undefined ? [] : [note])),
  }
}

const factIn = (words: string, fact: string) =>
  new RegExp(
    `(?<![\\p{L}\\p{N}])(?<!\\p{N}[.,])${fact.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])(?![.,]\\p{N})`,
    "iu",
  ).test(words)

export function briefFitOf(fold: doom.Doom, brief: DeckBrief): BriefFit {
  const count = doom.slidesOf(fold).length
  const words = deckWords(fold)
  const missing = brief.facts.filter((fact) => !factIn(words, fact))
  return {
    slides: count >= brief.slides.min && count <= brief.slides.max,
    facts: brief.facts.length === 0 ? 1 : (brief.facts.length - missing.length) / brief.facts.length,
    missing,
  }
}

export async function benchDeck(fold: doom.Doom, options: BenchOptions): Promise<DeckScore> {
  const measured = await options.measure([fold])
  if (typeof measured === "string") throw new Error(`The deck's text could not be measured: ${measured}`)
  const reads = { images: options.images ?? brandImages, measure: options.measure }
  const defects = await defectsIn(opened(fold, reads).call)
  return {
    defects,
    variety: varietyOf(fold, measured.measure),
    survival: await survivalOf(fold, { reads, base: defects }, measured.measure, options),
    ...(options.brief === undefined ? {} : { brief: briefFitOf(fold, options.brief) }),
    telemetry: options.telemetry ?? {},
  }
}
