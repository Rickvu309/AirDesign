import {
  type Child,
  columnFrame,
  drawBlock,
  noPadding,
  originBox,
  rowFrame,
  type TemplateNode,
} from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { textLayer } from "../../parts/index.js"

const paper = [{ kind: "solid", color: { var: "background2" } }] as const

function tabOf(
  kit: Kit,
  name: string,
  height: number,
  paint: readonly (typeof paper)[number][],
  width = Number.POSITIVE_INFINITY,
): TemplateNode {
  const room = Math.floor((width - Math.ceil(kit.labelSize(name, "label").w)) / 2)
  const pad = Math.max(0, Math.min(kit.number("{space.300}"), room))
  return {
    type: "frame",
    name: `${name} tab`,
    props: {
      box: originBox(0, height),
      sizing: { w: "hug", h: "fixed" },
      radius: ["{radius.card}", "{radius.card}", 0, 0],
      fills: paint,
      layout: { mode: "row", gap: 0, padding: { ...noPadding, l: pad, r: pad }, align: "center-left" },
    },
    children: [
      textLayer(
        { name: `${name} name`, text: name, emphasis: "muted" },
        { style: "label", alignV: "center", hug: true },
      ),
    ],
  }
}

export function tabbedField(
  kit: Kit,
  {
    name,
    width,
    content,
    bare,
  }: { readonly name: string; readonly width: number; readonly content: Child; readonly bare: boolean },
): Child {
  const pad = kit.number("{space.300}")
  const tab = kit.number("{sizing.zoneService.tab}")
  const paint = bare ? [] : paper
  return drawBlock({
    type: "frame",
    name,
    props: {
      box: originBox(width, 0),
      sizing: { w: "fixed", h: "hug" },
      layout: { mode: "column", gap: 0, padding: noPadding, align: "top-left" },
    },
    children: [
      ...(bare ? [] : [tabOf(kit, name, tab, paint, width)]),
      {
        type: "frame",
        name: `${name} field`,
        props: {
          sizing: { w: "fill", h: "hug" },
          radius: bare ? 0 : [0, "{radius.card}", "{radius.card}", "{radius.card}"],
          fills: paint,
          layout: {
            mode: "column",
            gap: 0,
            padding: { ...noPadding, t: bare ? tab + pad : pad, b: pad },
            align: "top-center",
          },
        },
        children: [content as TemplateNode],
      },
    ],
  })
}

type Held = {
  readonly name: string
  readonly width: number
  readonly head: number
  readonly inset: number
  readonly content: Child
  readonly place: object
}

export function zoneField(kit: Kit, { name, width, head, inset, content, place }: Held): Child {
  const tab = kit.number("{sizing.zoneService.tab}")
  return drawBlock({
    type: "frame",
    name,
    props: {
      ...place,
      box: originBox(width, 0),
      sizing: { w: "fixed", h: "hug" },
      layout: { mode: "column", gap: 0, padding: noPadding, align: "top-left" },
    },
    children: [
      tabOf(kit, name, tab, paper, width),
      {
        type: "frame",
        name: `${name} field`,
        props: {
          sizing: { w: "fill", h: "hug" },
          radius: [0, "{radius.card}", "{radius.card}", "{radius.card}"],
          fills: paper,
          layout: {
            mode: "column",
            gap: 0,
            padding: { t: Math.max(0, head - tab), r: inset, b: inset, l: inset },
            align: "top-left",
          },
        },
        children: [content as TemplateNode],
      },
    ],
  })
}

export function zonePerimeter(kit: Kit, { name, width, head, inset, content, place }: Held): Child {
  const label = kit.number("{sizing.zoneService.edgeLabel}")
  const lift = kit.number("{sizing.zoneService.edgeLift}")
  const corner = kit.number("{sizing.zoneService.edgeInset}")
  const gap = kit.number("{sizing.zoneService.edgeGap}")
  const ink = [{ kind: "solid", color: { var: "text2" }, opacity: "{opacity.zoneService.boundary}" }] as const
  const weight = "{stroke.thin}"
  const ruled = (sides: { readonly [side in "t" | "r" | "b" | "l"]?: typeof weight }) =>
    ({ strokes: ink, stroke: { weight, align: "inside", dash: "solid", sides } }) as const
  const end = (suffix: string, w: "fixed" | "fill", side: "l" | "r") =>
    columnFrame(
      `${name} ${suffix}`,
      { box: originBox(corner, label), sizing: { w, h: "fill" }, padding: { ...noPadding, t: lift } },
      [
        {
          type: "frame",
          name: `${name} ${suffix} rule`,
          props: { sizing: { w: "fill", h: "fill" }, ...ruled({ t: weight, [side]: weight }) },
        } satisfies TemplateNode,
      ],
    )
  const words = textLayer(
    { name: `${name} name`, text: name, emphasis: "muted" },
    { style: "label", alignV: "center", hug: true },
  )
  const written = words.props?.text
  if (typeof written !== "object") throw new Error("zone perimeter: its name draws as text")
  const top = rowFrame(`${name} top`, { box: originBox(0, label), sizing: { w: "fill", h: "fixed" } }, [
    end("corner", "fixed", "l"),
    {
      ...words,
      props: {
        ...words.props,
        sizing: { w: "hug", h: "fill" },
        text: { ...written, resize: "fixed", padding: { t: 0, r: gap, b: 0, l: gap } },
      },
    },
    end("rest", "fill", "r"),
  ])
  const edge = columnFrame(
    `${name} edge`,
    {
      sizing: { w: "fill", h: "hug" },
      padding: { t: Math.max(0, head - label), r: inset, b: inset, l: inset },
      align: "top-left",
    },
    [content as TemplateNode],
  )
  return drawBlock(
    columnFrame(name, { ...place, box: originBox(width, 0), sizing: { w: "fixed", h: "hug" }, align: "top-left" }, [
      top,
      { ...edge, props: { ...edge.props, ...ruled({ r: weight, b: weight, l: weight }) } },
    ]),
  )
}

export function zoneRegion(kit: Kit, { name, width, head, inset, content, place }: Held): Child {
  const label = kit.number("{sizing.zoneService.edgeLabel}")
  const words = textLayer(
    { name: `${name} name`, text: name, emphasis: "muted" },
    { style: "label", alignV: "center", hug: true },
  )
  return drawBlock(
    columnFrame(name, { ...place, box: originBox(width, 0), sizing: { w: "fixed", h: "hug" }, align: "top-left" }, [
      rowFrame(`${name} heading`, { box: originBox(0, label), sizing: { w: "fill", h: "fixed" } }, [words]),
      {
        type: "frame",
        name: `${name} rule`,
        props: {
          sizing: { w: "fill", h: "hug" },
          strokes: [{ kind: "solid", color: { var: "text2" }, opacity: "{opacity.zoneService.rule}" }],
          stroke: {
            weight: "{stroke.thin}",
            align: "inside",
            dash: "solid",
            sides: { t: "{stroke.thin}" },
          },
          layout: {
            mode: "column",
            gap: 0,
            padding: { t: Math.max(0, head - label), r: inset, b: inset, l: inset },
            align: "top-left",
          },
        },
        children: [content as TemplateNode],
      } satisfies TemplateNode,
    ]),
  )
}

const step = "{sizing.zoneService.step}"
const stack = "{sizing.zoneService.stack}"
const tile = "{sizing.zoneService.tile}"
const widen = "{sizing.zoneService.widen}"
const fieldRoom = "{sizing.zoneService.fieldRoom}"
const stepLines = "{sizing.zoneService.stepLines}"
const fields = "{sizing.zoneService.fields}"
const gaps = ["{gap.group}", "{space.500}", "{sizing.zoneService.rowGap}"]

const leveled = (kit: Kit, set: Readonly<Record<string, number>>, spread: number): Kit => {
  const number = (reference: `{${string}}`) =>
    set[reference] ?? (gaps.includes(reference) ? Math.round(kit.number(reference) * spread) : kit.number(reference))
  return {
    ...kit,
    number,
    space: (reference) => (gaps.includes(reference) && spread < 1 ? number(reference) : kit.space(reference)),
  }
}

const textsOf = (value: unknown): readonly string[] =>
  typeof value === "string"
    ? [value]
    : Array.isArray(value)
      ? value.flatMap(textsOf)
      : typeof value === "object" && value !== null
        ? Object.values(value).flatMap(textsOf)
        : []

export const zoneFallback = (kit: Kit, earlier = true): readonly Kit[] => [
  kit,
  leveled(kit, { [stepLines]: 2 }, kit.number("{sizing.zoneService.tight}")),
  ...(earlier ? [leveled(kit, { [fields]: 0 }, 1)] : []),
]

const longestWord = (props: unknown) =>
  Math.max(0, ...textsOf(props).flatMap((text) => text.split(/\s+/u).map((word) => word.length)))

export function zoneGrowth(kit: Kit, props: unknown): readonly Kit[] {
  const texts = textsOf(props)
  const total = texts.reduce((sum, text) => sum + text.length, 0)
  const widest = Math.max(0, ...texts.map((text) => text.length))
  if (
    longestWord(props) > kit.number("{sizing.zoneService.fillWord}") ||
    widest > kit.number("{sizing.zoneService.words}") ||
    total > kit.number("{sizing.zoneService.fillText}")
  )
    return []
  const wide = kit.number("{sizing.zoneService.spread}")
  const half = (1 + wide) / 2
  const grown = kit.number("{sizing.zoneService.grownTile}")
  const wider = kit.number("{sizing.zoneService.wider}")
  const roomy = (room: number) =>
    leveled(kit, { [stack]: 1, [step]: 1, [tile]: grown, [widen]: wider, [fieldRoom]: room }, half)
  return [
    roomy(kit.number("{sizing.zoneService.fieldRoom.most}")),
    roomy(kit.number("{sizing.zoneService.fieldRoom.more}")),
    leveled(kit, { [stack]: 1, [step]: 1, [tile]: grown, [widen]: wider }, half),
    leveled(kit, { [step]: 1, [widen]: wider }, wide),
    leveled(kit, { [step]: 1, [widen]: wider }, half),
    leveled(kit, { [step]: 1, [widen]: wider }, 1),
  ]
}

export function zoneFills(
  kit: Kit,
  props: unknown,
  { grownFrom = props, earlier = true }: { readonly grownFrom?: unknown; readonly earlier?: boolean } = {},
): readonly Kit[] {
  if (longestWord(props) > kit.number("{sizing.zoneService.fillWord}")) return []
  return [...zoneGrowth(kit, grownFrom), ...zoneFallback(kit, earlier)]
}
