import { numberText } from "./judge-part-catalog.mjs"
import { layoutFor } from "./judge-part-layouts.mjs"

const textCases = ["Long text", "Empty text", "Number text"]

export const titleOf = (name) => name[0].toUpperCase() + name.slice(1).replaceAll("-", " ")
export const nested = function* (node) {
  yield node
  for (const child of node.children ?? []) yield* nested(child)
}
const wordsOf = (node) => [...nested(node)].flatMap(({ props }) => props?.text?.chars ?? [])
const picturesOf = (node) =>
  [...nested(node)].filter(({ props }) => props?.fills?.some(({ kind }) => kind === "image")).length
export const hasPaint = (node) =>
  [...nested(node)].some(
    ({ props }) =>
      props?.fills?.length || props?.strokes?.length || props?.text?.chars?.trim() || props?.geometry?.kind === "icon",
  )
const letterCount = (text) => text.trim().length

function canShowOnPage({ props }) {
  const spans = props?.text?.spans
  return !spans?.length || props.fills?.length > 0 || spans.some(({ color }) => color?.var !== "background")
}

export function partCases(part, specimens) {
  const samples = specimens
    .filter(({ node }) => canShowOnPage(node))
    .map((sample) => {
      const words = wordsOf(sample.node)
      const longest = Math.max(0, ...words.map(letterCount))
      const prose = Math.max(0, ...words.map((text) => (text.match(/\p{L}/gu) ?? []).length))
      const emphasis = sample.props.emphasis ?? "default"
      const digits = Math.max(0, ...words.filter((text) => numberText.test(text.trim())).map(letterCount))
      const empty = sample.empty ?? (words.some((text) => text.trim() === "") || sample.props.ticks?.length === 0)
      return { ...sample, words, longest, prose, emphasis, digits, empty, pictures: picturesOf(sample.node) }
    })
  const ordinary = samples.filter(({ hard, node }) => hard === undefined && hasPaint(node))
  const { explicitHardCases, explicitNumberCase, plotAxis: isAxis } = layoutFor(part.name)
  const hard = (title, matches) =>
    samples.filter((sample) =>
      explicitHardCases
        ? sample.hard === title
        : (sample.hard === undefined || sample.hard === title) && matches(sample),
    )
  const definitions = [
    ...[...new Set(["default", ...part.variants])].map((emphasis) => [
      titleOf(emphasis),
      ordinary.filter((sample) => sample.emphasis === emphasis),
    ]),
    [
      "Long text",
      hard("Long text", (sample) =>
        isAxis
          ? sample.hard === "Long text" && sample.props.side === undefined && sample.digits > 0
          : sample.longest >= 28 || sample.digits >= 12,
      ),
    ],
    ["Empty text", hard("Empty text", ({ empty }) => empty)],
    [
      "Number text",
      hard("Number text", (sample) =>
        explicitNumberCase
          ? sample.hard === "Number text"
          : sample.digits > 0 && (!isAxis || sample.props.side === undefined),
      ),
    ],
  ]
  return definitions.flatMap(([title, candidates]) => {
    const hardAxis = isAxis && textCases.includes(title)
    const preferred = candidates.filter((sample) => !hardAxis || sample.hard === title)
    const emphasisRow = !textCases.includes(title)
    const content = (sample) =>
      (sample.words.length || isAxis || part.group === "container") && title !== "Empty text" && sample.longest === 0
        ? 2
        : part.group === "text" && emphasisRow && sample.digits
          ? 1
          : 0
    const rank = (sample) => [
      content(sample),
      isAxis && title === "Default" && (sample.block !== "pareto" || sample.props.side !== undefined) ? 1 : 0,
      isAxis && title === "Muted" && (!sample.props.gridlines || sample.props.gridlines === "none") ? 1 : 0,
      -sample.pictures,
      title === "Number text" ? -Math.min(sample.digits, 12) : sample.words.length,
      title === "Long text" && !isAxis ? -Math.min(sample.prose, 35) : 0,
      Math.abs(sample.longest - (title === "Long text" ? 42 : 12)),
    ]
    const ranked = preferred.toSorted((a, b) => {
      const left = rank(a)
      const right = rank(b)
      const index = left.findIndex((score, index) => score !== right[index])
      return index < 0 ? 0 : left[index] - right[index]
    })
    return ranked.length ? [{ title, samples: ranked }] : []
  })
}
