import * as doom from "@airdesign/doom"
import { type SlideStart, slideStartWrites, slideStarts } from "../templates/slide-starts.js"
import { childrenOf, type TemplateNode } from "../tree/index.js"
import { BlockPropertyError } from "../tree/index.js"
import { slideLineProblems } from "../catalog/slide-line-problems.js"
import { blockDefinitions, resolvedTree } from "../catalog/index.js"
import { accentBars } from "../accent-bars.js"
import { iconProblems } from "../icon-problems.js"
import { markProblems } from "../mark-problems.js"
import { kitFor, parts } from "../parts/index.js"
import { piece, pieces } from "../pieces.js"
import { placementRules } from "../placement-rules.js"
import { problemRules } from "../problem-rules.js"
import { startContent } from "../start-content.js"
import { startRules } from "../start-rules.js"
import { styles } from "../variables/index.js"
import { type Format, formats, variablesOf } from "../variables/index.js"
import { blockOnSlide, drawnSlide, onSlide, ownCode, sheetVariantsOf } from "./cards.js"
import { partSamples } from "./part-samples/index.js"
import type { PartSample, SampleNode } from "./part-samples/sample.js"
import { sampleOf } from "./samples.js"

export type UnitKind = "block" | "part" | "kit" | "start"
export type Unit = { readonly id: string; readonly kind: UnitKind; readonly name: string }
export type Look = { readonly id: string; readonly theme: doom.Theme; readonly format: Format }
export type Finding = { readonly code: string; readonly message: string; readonly at?: string }
export type Drawing = { readonly data: unknown; readonly findings: readonly Finding[] }

const unit = (kind: UnitKind, name: string): Unit => ({ id: `${kind}/${name}`, kind, name })
const starts: readonly SlideStart[] = [...slideStarts, "titleOnly"]

export function units(): readonly Unit[] {
  return [
    ...[...blockDefinitions.keys()].map((name) => unit("block", name)),
    ...parts.map(({ name }) => unit("part", name)),
    ...pieces().map(({ name }) => unit("kit", name)),
    ...starts.map((name) => unit("start", name)),
  ]
}

export function looks(): readonly Look[] {
  const themes = styles.flatMap(({ id, theme, variants }) => [
    { id, theme },
    ...variants.map((variant) => ({ id: `${id}.${variant.name}`, theme: variant.theme })),
  ])
  return themes.flatMap(({ id, theme }) => formats.map((format) => ({ id: `${id}.${format.name}`, theme, format })))
}

export const samplesOf = ({ kind, name }: Unit): readonly (string | undefined)[] =>
  kind === "block" ? sheetVariantsOf(name) : [undefined]

const layerNames = new Proxy({}, { get: (_, name) => name })
const plain = (value: unknown): unknown =>
  typeof value === "function"
    ? plain((value as (names: object) => unknown)(layerNames))
    : Array.isArray(value)
      ? value.map(plain)
      : typeof value === "object" && value !== null
        ? Object.fromEntries(Object.entries(value).map(([key, each]) => [key, plain(each)]))
        : value

type Drawn = ReturnType<typeof onSlide>

function findingsOf({ fold, slide, layers }: Drawn, measure: doom.Measure): readonly Finding[] {
  const nameOf = (id: doom.NodeId) => doom.propOf(fold.nodes.get(id), "name") ?? ""
  const problems: readonly { readonly code: string; readonly node?: doom.NodeId; readonly with?: doom.NodeId }[] = [
    ...doom.slideLayoutProblems(fold, slide, layers, measure, problemRules),
    ...slideLineProblems(fold, layers),
    ...iconProblems(fold, [slide]),
    ...accentBars(layers, doom.deckOf(fold).theme, doom.deckOf(fold).size),
    ...markProblems(
      fold,
      doom.descendantsOf(fold, slide).flatMap(({ id: node }) => {
        const value = doom.propOf(fold.nodes.get(node), "text")
        return value === undefined ? [] : [{ node, prop: "text" as const, value }]
      }),
    ),
  ]
  return problems.map(({ code, node, with: other, ...rest }) => ({
    code,
    message: JSON.stringify({ ...rest, ...(other === undefined ? {} : { with: nameOf(other) }) }),
    ...(node === undefined ? {} : { at: nameOf(node) }),
  }))
}

const drawingOf = (drawn: Drawn, measure: doom.Measure): Drawing => ({
  data: plain(drawn.drawing),
  findings: findingsOf(drawn, measure),
})

const placedByParent = new Set(["plot", "graph", "cell"])

const scoped = (node: SampleNode, prefix: string): SampleNode => {
  const geometry = node.props?.["geometry"] as
    | { readonly kind: string; readonly start: { readonly node?: string }; readonly end: { readonly node?: string } }
    | undefined
  const end = (at: { readonly node?: string }) => (at.node === undefined ? at : { ...at, node: prefix + at.node })
  return {
    ...node,
    name: prefix + node.name,
    ...(geometry?.kind === "line"
      ? { props: { ...node.props, geometry: { ...geometry, start: end(geometry.start), end: end(geometry.end) } } }
      : {}),
    ...(node.children === undefined ? {} : { children: node.children.map((child) => scoped(child, prefix)) }),
  }
}

const standIn = (name: string, x: number): TemplateNode => ({
  type: "shape",
  name,
  props: {
    absolute: true,
    box: { x, y: 0, w: 16, h: 24, rotation: 0, flipH: false, flipV: false },
    sizing: { w: "fixed", h: "fixed" },
    geometry: { kind: "rect" },
    fills: [{ kind: "solid", color: { var: "background" } }],
  },
})

export function sampleFrame(sample: PartSample): TemplateNode {
  const node = scoped(sample.node, "Sample ") as TemplateNode
  const props = Object.fromEntries(Object.entries(node.props ?? {}).filter(([key]) => !placedByParent.has(key)))
  const all: TemplateNode[] = []
  const walk = (each: TemplateNode) => {
    all.push(each)
    childrenOf(each).forEach(walk)
  }
  walk(node)
  const named = new Set(all.map(({ name }) => name))
  const missing = [
    ...new Set(
      all.flatMap((each) => {
        const geometry = each.props?.geometry as {
          readonly kind?: string
          readonly start?: object
          readonly end?: object
        }
        return geometry?.kind === "line"
          ? [geometry.start, geometry.end].flatMap((end) =>
              end !== undefined && "node" in end ? [String(end.node)] : [],
            )
          : []
      }),
    ),
  ].filter((name) => !named.has(name))
  return {
    type: "frame",
    name: "Sample",
    props: {
      box: {
        x: "{layout.margin.side}",
        y: "{layout.region.body.y}",
        w: "{layout.region.body.w}",
        h: "{layout.region.body.h}",
        rotation: 0,
        flipH: false,
        flipV: false,
      },
      sizing: { w: "fixed", h: "fixed" },
      layout: { mode: "column", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
    },
    children: [...missing.map((name, at) => standIn(name, at * 320)), { ...node, props }],
  }
}

function drawBlock(name: string, look: Look, sample: string | undefined, measure: doom.Measure): Drawing {
  try {
    return drawingOf(blockOnSlide(name, sampleOf(name, sample), ownCode, look.theme, look.format, measure), measure)
  } catch (error) {
    if (!(error instanceof BlockPropertyError)) throw error
    return {
      data: { refused: { field: error.field, message: error.message } },
      findings: [{ code: "refused", message: error.message, at: error.field }],
    }
  }
}

export function partSamplesOf(name: string, look: Look): readonly PartSample[] {
  const samples = partSamples[name]
  if (samples === undefined) throw new Error(`part/${name} has no samples in packages/taste/src/testing/part-samples`)
  return samples(
    kitFor({ name: "Sample" }, { theme: look.theme, variables: variablesOf(look.theme, look.format.size) }),
  )
}

const partSlides = (name: string, look: Look, measure: doom.Measure) =>
  partSamplesOf(name, look).map((sample) => ({
    where: `${sample.hard ?? "sample"}${sample.column === undefined ? "" : `#${String(sample.column)}`}`,
    drawn: onSlide(
      doom,
      look.theme,
      look.format.size,
      [resolvedTree("Sample", sampleFrame(sample), { theme: look.theme, size: look.format.size })],
      measure,
    ),
  }))

function drawPart(name: string, look: Look, measure: doom.Measure): Drawing {
  const drawn = partSlides(name, look, measure).map(({ where, drawn: each }) => {
    const { data, findings } = drawingOf(each, measure)
    return {
      data: { case: where, ...(data as object) },
      findings: findings.map((found) => ({ ...found, at: `${where}: ${found.at ?? ""}` })),
    }
  })
  return { data: drawn.map(({ data }) => data), findings: drawn.flatMap(({ findings }) => findings) }
}

function kitSlide(name: string, look: Look, measure: doom.Measure): Drawn {
  const found = piece(name, variablesOf(look.theme, look.format.size))
  if (found === undefined) throw new Error(`kit/${name} has no piece file`)
  return onSlide(doom, look.theme, look.format.size, [found.tree], measure)
}

function startSlide(start: SlideStart, look: Look, measure: doom.Measure): Drawn {
  const grown = doom.doomFromTree({ theme: look.theme, size: look.format.size, slides: [{ children: [] }] })
  const slide = grown.slides[0]!
  let next = 0
  const mint = () => doom.nodeId(`start:${String((next += 1))}`)
  const writes = slideStartWrites(grown.doom, slide, mint, start, placementRules, startRules, startContent, measure)
  const author = { kind: "person", id: "sample" } as const
  const applied = doom.applyEdit(grown.doom, {
    once: "sample-start",
    author,
    writes,
    rev: doom.rev(grown.doom.rev + 1),
  })
  if (doom.isRefusal(applied)) throw new Error(`start/${start} refused: ${JSON.stringify(applied)}`)
  return drawnSlide(doom, applied, slide, measure)
}

export function drawUnit({ kind, name }: Unit, look: Look, sample?: string): Drawing {
  const measure = doom.measureWith({})
  if (kind === "block") return drawBlock(name, look, sample, measure)
  if (kind === "part") return drawPart(name, look, measure)
  if (kind === "kit") return drawingOf(kitSlide(name, look, measure), measure)
  return drawingOf(startSlide(name as SlideStart, look, measure), measure)
}

export function unitDecks({ kind, name }: Unit, look: Look, sample?: string): readonly doom.Doom[] {
  const measure = doom.measureWith({})
  if (kind === "block")
    return [blockOnSlide(name, sampleOf(name, sample), ownCode, look.theme, look.format, measure).fold]
  if (kind === "part") return partSlides(name, look, measure).map(({ drawn }) => drawn.fold)
  if (kind === "kit") return [kitSlide(name, look, measure).fold]
  return [startSlide(name as SlideStart, look, measure).fold]
}
