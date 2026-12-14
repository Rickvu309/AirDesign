import { channels, contrastRatio, numberVariable, textFromMarkdown, type Theme, type Variables } from "@airdesign/doom"
import type { Child, LayoutFrame, TemplateNode } from "../tree/index.js"
import {
  asPart,
  counts,
  fixedFacts,
  keepNumberUnits,
  layerMade,
  partNamesOf,
  type PartNode,
  spendBuild,
} from "../tree/index.js"
import { deckStyle, labelMeasure, newDeckTheme } from "../variables/index.js"
import { formats, variablesOf } from "../variables/index.js"
import type { Group, Kit } from "./define-part.js"
import type { directNameWidth, legendNames, seriesKeyEntryWidth } from "./legend/part.js"

export type Part = {
  readonly name: string
  readonly props: Readonly<Record<string, { readonly options?: readonly unknown[] }>>
  readonly group: Group
  readonly tier: "simple" | "compound"
  readonly holds?: true
  readonly build: (props: unknown, kit: Kit, content?: readonly Child[], owner?: string) => TemplateNode
}

const { measuredTexts } = counts({ measuredTexts: 20000 })
const measured = new WeakMap<Theme, Map<string, ReturnType<typeof labelMeasure>>>()

function measuredLabel(theme: Theme, key: string, measure: () => ReturnType<typeof labelMeasure>) {
  const known = measured.get(theme) ?? new Map<string, ReturnType<typeof labelMeasure>>()
  measured.set(theme, known)
  const seen = known.get(key)
  if (seen !== undefined) return seen
  if (known.size >= measuredTexts) known.clear()
  const size = measure()
  known.set(key, size)
  return size
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export function partKits({
  parts,
  namesForLegend,
  nameWidth,
  keyEntryWidth,
  checkLayout,
}: {
  parts: readonly Part[]
  namesForLegend: typeof legendNames
  nameWidth: typeof directNameWidth
  keyEntryWidth: typeof seriesKeyEntryWidth
  checkLayout: (node: LayoutFrame | PartNode) => void
}) {
  const registered = new Map(parts.map((part) => [part.name, part]))

  return function kitFor(
    owner: { readonly name: string; readonly tier?: Part["tier"] },
    {
      theme = newDeckTheme,
      variables = variablesOf(theme, formats[0]!.size),
      used = () => {},
      squeeze = {},
    }: {
      readonly theme?: Theme
      readonly variables?: Variables
      readonly used?: (part: string, owner: string, props: unknown) => void
      readonly squeeze?: Readonly<Record<string, number>>
    } = {},
  ): Kit {
    return {
      get lightOnDark() {
        const { background, text } = theme.colors
        return contrastRatio(channels(background), [0, 0, 0]) < contrastRatio(channels(text), [0, 0, 0])
      },
      get icons() {
        return deckStyle(theme).icons
      },
      legendNames(entries, groups, sampleSize, fallback) {
        return namesForLegend(this, entries, groups, sampleSize, fallback)
      },
      directNameWidth(text) {
        return nameWidth(this, text)
      },
      seriesKeyEntryWidth(text) {
        return keyEntryWidth(this, text)
      },
      labelSize: (text, style = "caption", width, size) => {
        spendBuild((text.length + fixedFacts.measureCallChars) * fixedFacts.measureCharSteps)
        return measuredLabel(theme, `${style}\u0000${String(width)}\u0000${String(size)}\u0000${text}`, () => {
          const parsed = textFromMarkdown(text, style)
          const sized =
            size === undefined
              ? parsed
              : {
                  ...parsed,
                  spans: (parsed.spans.length === 0 ? [{ end: parsed.chars.length }] : parsed.spans).map((span) => ({
                    ...span,
                    size,
                  })),
                }
          return labelMeasure(sized, theme, width ?? null)
        })
      },
      number: (reference) => numberVariable(variables, reference.slice(1, -1)),
      tight: (reference) => squeeze[reference.slice(1, -1)] ?? numberVariable(variables, reference.slice(1, -1)),
      space: (reference) => squeeze[reference.slice(1, -1)] ?? reference,
      part(name, props = {}, { children, layout, ...at } = {}) {
        if (owner.tier === "simple") throw new Error(`${owner.name}: a simple part draws only layers`)
        const part = registered.get(name)
        if (part === undefined) throw new Error(`${owner.name}: unknown part ${name}`)
        if (name === "swatch" && owner.name !== "legend") throw new Error(`${owner.name}: place swatch through legend`)
        if (owner.tier === "compound" && part.tier !== "simple")
          throw new Error(`${owner.name}: use a simple part in place of ${name}`)
        const holds = children !== undefined || layout !== undefined
        if (holds && part.group !== "container" && part.holds !== true)
          throw new Error(`${owner.name}: ${name} holds no content`)
        const placed = { ...at, ...(layout === undefined ? {} : { layout }) }
        checkLayout({ type: "frame", name, props: placed, children: children ?? [] })
        used(name, owner.name, props)
        layerMade()
        const node = part.build(props, kitFor(part, { theme, variables, used }), children, owner.name)
        if (holds && part.holds === true && node.type !== "frame")
          throw new Error(`${owner.name}: ${name} holds no content in this treatment`)
        if (layout !== undefined && node.props?.layout !== undefined)
          throw new Error(`${owner.name}: ${name} lays out its own content`)
        const own = node.props?.plot
        const plot = isRecord(own) && isRecord(placed.plot) ? { plot: { ...own, ...placed.plot } } : {}
        const built = keepNumberUnits({ ...node, props: { ...node.props, ...placed, ...plot } })
        return asPart(built, [name, ...partNamesOf(node)])
      },
    }
  }
}
