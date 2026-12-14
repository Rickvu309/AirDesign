import type { TextStyleName } from "@airdesign/doom"

import {
  BlockPropertyError,
  type emphasis,
  PartPropertyError,
  type Schema,
  type Values,
  readProps,
} from "../tree/index.js"
import {
  checkLayout,
  type Child,
  type LayoutFrame,
  type PartNode,
  type Place,
  type TemplateNode,
} from "../tree/index.js"

import type { LegendEntry, LegendGroups, LegendPlacement, LegendSampleSize } from "./legend/part.js"
import type { IconPolicy } from "../variables/index.js"

type PartSchema = Schema & { readonly emphasis: typeof emphasis }

export type Group = "text" | "container" | "mark" | "scale" | "connector" | "annotation" | "wayfinding" | "media"

type LayerKit = {
  readonly number: (reference: `{${string}}`) => number
}

export type Kit = LayerKit & {
  readonly lightOnDark: boolean
  readonly tight: (reference: `{${string}}`) => number
  readonly space: <R extends `{${string}}`>(reference: R) => R | number
  readonly icons: IconPolicy
  readonly legendNames: (
    entries: readonly LegendEntry[],
    groups: LegendGroups,
    sampleSize?: LegendSampleSize,
    fallback?: () => PartNode | LayoutFrame,
  ) => LegendPlacement
  readonly directNameWidth: (text: string) => number
  readonly seriesKeyEntryWidth: (text: string) => number
  readonly labelSize: (
    text: string,
    style?: TextStyleName,
    width?: number,
    size?: number,
  ) => { readonly w: number; readonly h: number }
  readonly part: (name: string, props?: Readonly<Record<string, unknown>>, place?: Place) => PartNode
}

type Details<S extends PartSchema, Settings> = {
  readonly name: string
  readonly group: Group
  readonly props: S
  readonly variants: readonly string[]
  readonly settings: Settings
}

type Simple<S extends PartSchema, Settings> = Details<S, Settings> & {
  readonly tier: "simple"
  readonly holds?: true
  readonly build: (
    props: Values<S>,
    settings: Settings,
    content: readonly Child[],
    kit: LayerKit,
    owner?: string,
  ) => TemplateNode
}

type Compound<S extends PartSchema, Settings> = Details<S, Settings> & {
  readonly tier: "compound"
  readonly holds?: true
  readonly build: (props: Values<S>, settings: Settings, kit: Kit, content: readonly Child[]) => LayoutFrame | PartNode
}

function partProps<S extends PartSchema>(name: string, schema: S, raw: unknown): Values<S> {
  try {
    return readProps(name, schema, raw, false)
  } catch (error) {
    if (!(error instanceof BlockPropertyError)) throw error
    const given = typeof raw === "object" && raw !== null ? (raw as Readonly<Record<string, unknown>>) : {}
    throw new PartPropertyError(error, given[error.field.split(/[.[]/u)[0]!])
  }
}

export function definePart<const S extends PartSchema, const Settings>(
  definition: Simple<S, Settings> | Compound<S, Settings>,
) {
  return {
    ...definition,
    build(raw: unknown, kit: Kit, content: readonly Child[] = [], owner?: string) {
      const props = partProps(definition.name, definition.props, raw)
      if (definition.tier === "simple")
        return definition.build(props, definition.settings, content, { number: kit.number }, owner)
      const tree = definition.build(props, definition.settings, kit, content)
      checkLayout(tree)
      return tree
    },
  }
}
