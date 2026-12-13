import type { ColorVar } from "@airdesign/doom"

import {
  type Child,
  type Emphasis,
  type TemplateNode,
  columnFrame,
  noPadding,
  originBox,
  rowFrame,
} from "../../tree/index.js"
import { textLayer } from "../text-layer.js"

type Ref = `{${string}}`

type Look = {
  readonly [
    key in "height" | "inset" | "status" | "statusInset" | "statusGap" | "statusWeight" | "field" | "radius"
  ]: Ref
} & {
  readonly network: {
    readonly [key in "weight" | "opacity" | "inset" | "label" | "labelInset" | "labelGap" | "lift"]: Ref
  }
}

const inks: Readonly<Record<Emphasis, ColorVar>> = { default: "text", emphasised: "accent1", muted: "text2" }
const paper = [{ kind: "solid", color: { var: "background2" } }] as const

export function tabbedGroup(
  { name, emphasis, icon }: { readonly name: string; readonly emphasis: Emphasis; readonly icon: string },
  { height, inset, status, statusInset, statusGap, statusWeight, field, radius }: Look,
  content: readonly Child[],
): TemplateNode {
  const ink = { var: inks[emphasis] }
  const marked = icon !== ""
  const label = textLayer(
    { name: `${name} name`, text: name, emphasis: "default" },
    { style: "label", color: ink, hug: true },
  )
  const mark: TemplateNode = {
    type: "shape",
    name: `${name} icon`,
    props: {
      geometry: { kind: "icon", name: icon.includes("/") ? icon : `lucide/${icon}` },
      box: originBox(status, status),
      sizing: { w: "fixed", h: "fixed" },
      strokes: [{ kind: "solid", color: ink }],
      stroke: { weight: statusWeight, align: "center", dash: "solid" },
    },
  }
  const tab = rowFrame(
    `${name} tab`,
    {
      box: originBox(0, height),
      sizing: { w: "hug", h: "fixed" },
      gap: statusGap,
      padding: { t: 0, r: inset, b: 0, l: marked ? statusInset : inset },
      align: "center-left",
    },
    [...(marked ? [mark] : []), label],
  )
  const body = columnFrame(
    `${name} field`,
    { sizing: { w: "fill", h: "hug" }, padding: { t: field, r: field, b: field, l: field }, align: "top-left" },
    content,
  )
  return columnFrame(name, { sizing: { w: "hug", h: "hug" }, align: "top-left" }, [
    { ...tab, props: { ...tab.props, fills: paper, radius: [radius, radius, 0, 0] } },
    { ...body, props: { ...body.props, fills: paper, radius: [0, radius, radius, radius] } },
  ])
}

export function networkGroup(name: string, { network }: Look, content: readonly Child[]): TemplateNode {
  const { weight, opacity, inset, label, labelInset, labelGap, lift } = network
  const ink = [{ kind: "solid", color: { var: "text2" }, opacity }] as const
  const ruled = (sides: {
    readonly t?: typeof weight
    readonly r?: typeof weight
    readonly b?: typeof weight
    readonly l?: typeof weight
  }) => ({ strokes: ink, stroke: { weight, align: "inside", dash: "solid", sides } }) as const
  const corner = (suffix: string, w: "fixed" | "fill", side: "l" | "r") =>
    columnFrame(
      `${name} ${suffix}`,
      { box: originBox(labelInset, label), sizing: { w, h: "fill" }, padding: { ...noPadding, t: lift } },
      [
        {
          type: "frame",
          name: `${name} ${suffix} rule`,
          props: { sizing: { w: "fill", h: "fill" }, ...ruled({ t: weight, [side]: weight }) },
        },
      ],
    )
  const words = textLayer(
    { name: `${name} name`, text: name, emphasis: "default" },
    { style: "label", color: { var: "text2" }, hug: true, alignV: "center" },
  )
  const written = words.props?.text
  if (typeof written !== "object") throw new Error("boundary: its name draws as text")
  const top = rowFrame(
    `${name} top`,
    { box: originBox(0, label), sizing: { w: "fill", h: "fixed" }, align: "top-left" },
    [
      corner("corner", "fixed", "l"),
      {
        ...words,
        props: {
          ...words.props,
          sizing: { w: "hug", h: "fill" },
          text: { ...written, resize: "fixed", padding: { t: 0, r: labelGap, b: 0, l: labelGap } },
        },
      },
      corner("rest", "fill", "r"),
    ],
  )
  const edge = columnFrame(
    `${name} edge`,
    { sizing: { w: "fill", h: "hug" }, padding: { t: inset, r: inset, b: inset, l: inset }, align: "top-left" },
    content,
  )
  return columnFrame(name, { sizing: { w: "hug", h: "hug" }, align: "top-left" }, [
    top,
    { ...edge, props: { ...edge.props, ...ruled({ r: weight, b: weight, l: weight }) } },
  ])
}
