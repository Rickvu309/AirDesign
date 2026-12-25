import type { Doom, Props, Resolved, Theme, Variables } from "@airdesign/doom"
import {
  BlockPropertyError,
  type Schema,
  type Values,
  layerMade,
  noteKey,
  noted,
  oneDrawing,
  readProps,
  sentRefusal,
  withinBudget,
} from "../../tree/index.js"
import { checkLayout, type LayoutFrame, type PartNode, type TemplateNode } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import type { Family } from "./families.js"
import type { Need } from "../../variables/index.js"
import type { JobEvidence } from "./slide-jobs.js"
import type { Spacing } from "./near-fit.js"

type Measure = `{${string}}`
export type Minimum = { readonly w: Measure | number; readonly h?: Measure | number }
export type Room = Partial<Pick<Props["box"], "w" | "h">>
export type Laid = { readonly doom: Doom; readonly drawn: Resolved; readonly variables: Variables }
type Flat = readonly [number, number]
export type SketchPaint = { readonly color: string; readonly opacity?: number; readonly weight: number }
export type CubeSketch = {
  readonly cubes: readonly { readonly at: readonly [number, number, number]; readonly tone: string }[]
  readonly view: {
    readonly centre: readonly [number, number, number]
    readonly turn: number
    readonly tilt: number
    readonly away: number
    readonly scale: number
    readonly dx: number
    readonly dy: number
  }
  readonly shear: number
  readonly seam: SketchPaint
  readonly shadow: SketchPaint
  readonly tones: Readonly<Record<string, readonly string[]>>
}
export type Sketch = {
  readonly cubes?: CubeSketch
  readonly bitmap?: {
    readonly pixels: Uint8ClampedArray
    readonly width: number
    readonly height: number
    readonly x: number
    readonly y: number
    readonly w: number
    readonly h: number
  }
  readonly pieces: readonly {
    readonly fill?: SketchPaint
    readonly stroke?: SketchPaint
    readonly paths: readonly {
      readonly start: Flat
      readonly closed: boolean
      readonly commands: readonly { readonly to: Flat; readonly via?: readonly [Flat, Flat] }[]
    }[]
  }[]
  readonly camera: { readonly azimuth: number; readonly elevation: number }
  readonly apart: number
}
type Frame = { readonly w: number; readonly h: number; readonly rough?: boolean; readonly drawn?: unknown }
type Quality = "drag" | "view" | "print"

type VariantPreset = {
  readonly variant: string
  readonly field: string
  readonly props: Readonly<Record<string, unknown>>
}

function withDefaults(
  raw: unknown,
  renamed: Readonly<Record<string, string>> = {},
  presets: readonly VariantPreset[],
): unknown {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return raw
  const given: Record<string, unknown> = { ...raw }
  for (const [old, current] of Object.entries(renamed)) {
    if (!Object.hasOwn(given, old)) continue
    if (!Object.hasOwn(given, current)) given[current] = given[old]
    delete given[old]
  }
  const preset = presets.find(({ field, variant }) => given[field] === variant)
  return preset === undefined ? given : { ...preset.props, ...given }
}

export type BlockSpec<S extends Schema, F extends string> = {
  readonly name: string
  readonly evidence: JobEvidence
  readonly family?: Family
  readonly purpose: string
  readonly checkLines?: true
  readonly labelsApart?: true
  readonly guidance?: string
  readonly layout: "plot" | "grid" | "graph" | "sequence"
  readonly fills?: "slide" | "margins"
  readonly minimum: Minimum | Readonly<Record<F, Minimum>> | ((props: Values<S>, form: F, kit: Kit) => Minimum)
  readonly props: S
  readonly checkInput?: (raw: unknown) => void
  readonly savedDefaults?: Partial<Values<S>>
  readonly renamed?: Readonly<Record<string, keyof S & string>>
  readonly partBindings?: Readonly<Partial<Record<`part.${string}`, string>>>
  readonly variants: readonly string[]
  readonly variantDefaults?: Readonly<Partial<Record<string, Partial<Values<S>>>>>
  readonly forms?: readonly [F, ...F[]]
  readonly formOf?: (props: Values<S>) => string | undefined
  readonly fitWidth?: true
  readonly fitHeight?: true
  readonly leastWhenNarrow?: true
  readonly growsToMinimum?: true
  readonly fill?: (props: Values<S>, kit: Kit) => readonly Kit[]
  readonly prints?: (stored: Readonly<Record<string, unknown>>) => boolean
  readonly build: (
    props: Values<S>,
    kit: Kit,
    form: F,
    width?: number,
    height?: number,
    unprinted?: boolean,
  ) => LayoutFrame | PartNode
  readonly advice?: string
  readonly fitNotes?: readonly string[]
  readonly bodyWidthAdvice?: { readonly field: keyof S & string; readonly note: string }
  readonly fit?: (laid: Laid) => void
  readonly clash?: (laid: Laid) => string | undefined
  readonly spacing?: Spacing
  readonly sketch?: (props: Values<S>, kit: Kit, theme: Theme, frame: Frame) => Sketch
  readonly draw?: (props: Values<S>, quality: Quality) => unknown
  readonly keep?: (drawn: unknown) => void
}

export interface BlockDefinition<S extends Schema, F extends string> extends Omit<
  BlockSpec<S, F>,
  "build" | "forms" | "sketch" | "draw"
> {
  sketchOf?(raw: unknown, kit: Kit, theme: Theme, frame: Frame): Sketch
  drawOf?(raw: unknown, quality: Quality): unknown
  propsOf(raw: unknown): Values<S>
  readonly need: Need
  readonly forms: readonly string[]
  readonly variantProps: readonly VariantPreset[]
  fillsOf(raw: unknown, kit: Kit): readonly Kit[]
  minimumOf(form: string, kit: Kit, raw?: unknown): Minimum
  build(
    raw: unknown,
    kit: Kit,
    form?: string,
    width?: number,
    height?: number,
    unprinted?: boolean,
  ): { readonly frame: TemplateNode; readonly props: Values<S>; readonly chosenForm: string | undefined }
}

export function defineBlock<const S extends Schema, const F extends string = "default">(
  definition: BlockSpec<S, F>,
): BlockDefinition<S, F> {
  const forms: readonly string[] = definition.forms ?? ["default"]
  const minimumFor = (form: string, props: Values<S>, kit: Kit): Minimum => {
    const { minimum } = definition
    if (typeof minimum === "function") return minimum(props, form as F, kit)
    return "w" in minimum ? minimum : (minimum as Readonly<Record<string, Minimum>>)[form]!
  }
  let variants: readonly VariantPreset[] | undefined
  const variantProps = () =>
    (variants ??= definition.variants.map((variant) => {
      const selectors = Object.entries(definition.props).filter(([, property]) => property.options?.includes(variant))
      if (selectors.length !== 1) throw new Error(`${definition.name}: variant ${variant} needs one property selector`)
      const [field] = selectors[0]!
      return { variant, field, props: { ...definition.variantDefaults?.[variant], [field]: variant } }
    }))
  let presets: readonly VariantPreset[] | undefined
  const read = (raw: unknown) => {
    definition.checkInput?.(raw)
    return readProps(
      definition.name,
      definition.props,
      withDefaults(
        raw,
        definition.renamed,
        (presets ??= variantProps().filter(({ variant }) => definition.variantDefaults?.[variant] !== undefined)),
      ),
    )
  }
  let defaults: Values<S> | undefined
  const block: Omit<BlockDefinition<S, F>, "need"> = {
    ...definition,
    forms,
    get variantProps() {
      return variantProps()
    },
    ...(definition.sketch === undefined
      ? {}
      : {
          sketchOf: (raw: unknown, kit: Kit, theme: Theme, frame: Frame) =>
            definition.sketch!(read(raw), kit, theme, frame),
        }),
    ...(definition.draw === undefined
      ? {}
      : { drawOf: (raw: unknown, quality: Quality) => definition.draw!(read(raw), quality) }),
    propsOf: read,
    fillsOf(raw: unknown, kit: Kit): readonly Kit[] {
      return definition.fill === undefined ? [] : withinBudget(definition.name, () => definition.fill!(read(raw), kit))
    },
    minimumOf(form: string, kit: Kit, raw?: unknown): Minimum {
      return withinBudget(definition.name, () => {
        const props = raw === undefined ? (defaults ??= read({})) : read(raw)
        return minimumFor(form, props, kit)
      })
    },
    build(raw: unknown, kit: Kit, form = forms[0]!, width?: number, height?: number, unprinted?: boolean) {
      return withinBudget(definition.name, () => oneDrawing(() => built(raw, kit, form, width, height, unprinted)))
    },
  }
  const built = (raw: unknown, kit: Kit, form: string, width?: number, height?: number, unprinted?: boolean) => {
    layerMade()
    const props = read(raw)
    const draw = (given: Values<S>) => definition.build(given, kit, form as F, width, height, unprinted)
    const drawn = noted(noteKey(definition.name, props), () => named(raw, props, draw))
    if (drawn.type !== "frame") throw new Error(`${definition.name}: a block's root is a frame`)
    checkLayout(drawn)
    const { props: placed = {} } = drawn
    const { sizing } = placed
    if (typeof sizing !== "object") throw new Error(`${definition.name}: a block's root sets its sizing`)
    const { w, h } = minimumFor(form, props, kit)
    const least = { minW: sizing.minW ?? w, ...(h === undefined ? {} : { minH: h }) }
    const frame: TemplateNode = { ...drawn, props: { ...placed, sizing: { ...sizing, ...least } } }
    return { frame, props, chosenForm: definition.formOf?.(props) }
  }
  const named = (raw: unknown, props: Values<S>, draw: (given: Values<S>) => LayoutFrame | PartNode) => {
    try {
      return draw(props)
    } catch (error) {
      if (!(error instanceof BlockPropertyError)) throw error
      throw sentRefusal(definition.name, definition.props, raw, props, error, (trial) => {
        try {
          return draw(trial as Values<S>)
        } catch (again) {
          return again
        }
      })
    }
  }
  return block as BlockDefinition<S, F>
}

export function inNeed<const B extends readonly { readonly need: Need }[]>(need: Need, blocks: B): B {
  for (const block of blocks) Object.assign(block, { need })
  return blocks
}
