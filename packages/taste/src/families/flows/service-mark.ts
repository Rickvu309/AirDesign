import type { Box } from "@airdesign/doom"
import { type Child, counts, drawBlock, type LayoutFrame } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { textLayer } from "../../parts/index.js"

type Rect = Pick<Box, "x" | "y" | "w" | "h">

export type ServiceWords = {
  readonly name: string
  readonly role: string
  readonly technology: string
  readonly short?: boolean
}
export type ServiceLook = "path" | "plain"

const ink = counts({ ring: 0.46, field: 1 })

const box = ({ x, y, w, h }: Rect) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" } as const

const detailOf = ({ role, technology }: ServiceWords) =>
  [role.trim(), technology.trim()].filter((line) => line !== "").join("\n")

export function serviceSizes(kit: Kit) {
  return {
    tile: kit.number("{sizing.rows.tile}"),
    gap: kit.number("{space.200}"),
    lines: kit.number("{space.050}"),
    symbol: kit.number("{sizing.icon.medium}"),
  }
}

export function serviceText(words: ServiceWords, kit: Kit, width?: number) {
  const name = kit.labelSize(`**${words.name.trim()}**`, words.short === true ? "body2" : "body", width)
  const detail = detailOf(words)
  const rest = detail === "" ? { w: 0, h: 0 } : kit.labelSize(detail, "caption", width)
  const { lines } = serviceSizes(kit)
  return { w: Math.ceil(Math.max(name.w, rest.w)), h: Math.ceil(name.h + (detail === "" ? 0 : lines + rest.h)) }
}

export function serviceFootprint(words: ServiceWords, kit: Kit, textWidth?: number) {
  const { tile, gap } = serviceSizes(kit)
  const text = serviceText(words, kit, textWidth)
  return { w: (tile > 0 ? tile + gap : 0) + text.w, h: Math.max(tile, text.h) }
}

export function serviceTile(name: string, icon: string, look: ServiceLook, kit: Kit, side?: number): Child {
  const sizes = serviceSizes(kit)
  const tile = side ?? sizes.tile
  const symbol = Math.round((tile * sizes.symbol) / sizes.tile)
  const lit = look === "path"
  const glyph = icon.includes("/") ? icon : `lucide/${icon}`
  const packed = !glyph.startsWith("lucide/")
  return drawBlock({
    type: "frame",
    name: `${name} tile`,
    props: {
      box: box({ x: 0, y: 0, w: tile, h: tile }),
      sizing: fixed,
      radius: "{radius.card}",
      fills: [{ kind: "solid", color: { var: lit ? "text" : "background" }, opacity: ink.field }],
      strokes: lit ? [] : [{ kind: "solid", color: { var: "text2" }, opacity: ink.ring }],
      stroke: { weight: "{stroke.thin}", align: "inside", dash: "solid" },
      layout: { mode: "column", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "center-center" },
    },
    children: [
      {
        type: "shape",
        name: `${name} symbol`,
        props: {
          geometry: { kind: "icon", name: glyph },
          box: box({ x: 0, y: 0, w: symbol, h: symbol }),
          sizing: fixed,
          ...(packed
            ? {}
            : {
                strokes: [{ kind: "solid", color: { var: lit ? "background" : "text" } }],
                stroke: { weight: "{stroke.thin}", align: "center", dash: "solid" },
              }),
        },
      },
    ],
  })
}

export function serviceWords(name: string, words: ServiceWords, align: "left" | "center" | "right" = "left"): Child[] {
  const detail = detailOf(words)
  const technology = words.technology.trim()
  const named = textLayer(
    { name: `${name} name`, text: `**${words.name.trim()}**`, emphasis: "default", align },
    {
      style: words.short === true ? "body2" : "body",
    },
  )
  if (detail === "") return [drawBlock(named)]
  const said = textLayer({ name: `${name} words`, text: detail, emphasis: "default", align }, { style: "caption" })
  const written = said.props?.text
  if (typeof written !== "object" || technology === "") return [drawBlock(named), drawBlock(said)]
  const start = written.chars.length - technology.length
  const spans = [
    ...(start > 0 ? [{ end: start }] : []),
    { end: written.chars.length, color: { var: "text2" as const } },
  ]
  return [drawBlock(named), drawBlock({ ...said, props: { ...said.props, text: { ...written, spans } } })]
}

export function serviceMark(
  {
    name,
    words,
    icon,
    look,
    rect,
    ground = false,
    flip = false,
  }: {
    readonly name: string
    readonly words: ServiceWords
    readonly icon: string
    readonly look: ServiceLook
    readonly rect: Rect
    readonly ground?: boolean
    readonly flip?: boolean
  },
  kit: Kit,
): Child {
  const { gap, lines } = serviceSizes(kit)
  const inset = ground ? kit.number("{space.300}") : 0
  const frame: LayoutFrame = {
    type: "frame",
    name,
    props: {
      box: box(rect),
      sizing: fixed,
      layout: { mode: "row", gap, padding: { t: 0, r: inset, b: 0, l: inset }, align: "center-left" },
    },
    children: [
      ...(serviceSizes(kit).tile > 0 && !flip ? [serviceTile(name, icon, look, kit)] : []),
      {
        type: "frame",
        name: `${name} text`,
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: {
            mode: "column",
            gap: lines,
            padding: { t: 0, r: 0, b: 0, l: 0 },
            align: flip ? "top-right" : "top-left",
          },
        },
        children: serviceWords(name, words, flip ? "right" : "left"),
      },
      ...(serviceSizes(kit).tile > 0 && flip ? [serviceTile(name, icon, look, kit)] : []),
    ],
  }
  return ground
    ? drawBlock({
        ...frame,
        props: {
          ...frame.props,
          radius: "{radius.card}",
          fills: [{ kind: "solid", color: { var: "background2" } }],
        },
      })
    : frame
}

const symbols: readonly (readonly [RegExp, string])[] = [
  [/\bbus\b|\bkafka\b|\bqueue\b|\btopic\b|\bstream\b|\bevents?\b|\bbroker\b/iu, "workflow"],
  [/\bstore\b|\bdatabase\b|\bdb\b|\bsql\b|\bledger\b|\bpostgres|\bmysql\b|\baurora\b|\bdynamo/iu, "database"],
  [/\bcache\b|\bredis\b|\bmemcache/iu, "zap"],
  [/\bweb\s*app\b|\bweb\b|\bspa\b|\breact\b|\bportal\b|\bbrowser\b|\bfrontend\b/iu, "monitor"],
  [/\bmobile\b|\bios\b|\bandroid\b|\bapp\b/iu, "smartphone"],
  [/\bworker\b|\bjob\b|\bbatch\b|\bscheduler\b|\bcron\b/iu, "cog"],
  [/\bemail\b|\bmail\b|\bsmtp\b|\brelay\b|\bnotif/iu, "mail"],
  [/\bidentity\b|\bauth\b|\blogin\b|\bsso\b|\boauth\b|\bcognito\b/iu, "key-round"],
  [/\bpay|\bbilling\b|\binvoice|\bcharge/iu, "credit-card"],
  [/\bfile\b|\bs3\b|\bbucket\b|\bblob\b|\bobject\b/iu, "folder"],
  [/\bapi\b|\bgateway\b|\bservice\b|\bserver\b|\bbackend\b/iu, "server"],
  [/\bcomponent\b|\bmodule\b|\bclass\b/iu, "box"],
  [/\bsystem\b|\bexternal\b/iu, "globe"],
]

export function functionalSymbol(given: string, type: string, ...clues: readonly string[]) {
  const icon = given.trim()
  if (icon !== "" && (!icon.includes("/") || icon.startsWith("lucide/"))) return icon
  if (/^(person|actor|user)$/iu.test(type.trim())) return "user"
  const words = [...clues, type].join(" ")
  return symbols.find(([pattern]) => pattern.test(words))?.[1] ?? "box"
}

export function tabSize(label: string, detail: string, kit: Kit) {
  const inset = kit.number("{space.300}")
  const words = kit.labelSize(tabText(label, detail), "label")
  return { w: Math.ceil(words.w + 2 * inset), h: kit.number("{space.600}") + kit.number("{space.050}") }
}

const tabText = (label: string, detail: string) =>
  detail.trim() === "" ? label.trim() : `${label.trim()}   ${detail.trim()}`

export function tabbedField(
  {
    name,
    label,
    detail = "",
    rect,
    children,
  }: {
    readonly name: string
    readonly label: string
    readonly detail?: string
    readonly rect: Rect
    readonly children: readonly Child[]
  },
  kit: Kit,
): Child {
  const tab = tabSize(label, detail, kit)
  const inset = kit.number("{space.300}")
  const said = tabText(label, detail)
  const heading = textLayer(
    { name: `${name} tab`, text: said, emphasis: "default" },
    { style: "label", alignV: "center" },
  )
  const written = heading.props?.text
  const spans =
    typeof written === "object" && detail.trim() !== ""
      ? [
          { end: label.trim().length, color: { var: "text2" as const }, bold: true },
          { end: said.length, color: { var: "text2" as const }, bold: false },
        ]
      : [{ end: said.length, color: { var: "text2" as const }, bold: true }]
  const paint = [{ kind: "solid" as const, color: { var: "background2" as const } }]
  return drawBlock({
    type: "frame",
    name,
    props: {
      box: box({ x: rect.x, y: rect.y + tab.h, w: rect.w, h: rect.h - tab.h }),
      sizing: fixed,
      layout: { mode: "none" },
      radius: "{radius.card}",
      fills: paint,
    },
    children: [
      {
        ...heading,
        props: {
          ...heading.props,
          box: box({ x: 0, y: -tab.h, w: tab.w, h: tab.h }),
          sizing: fixed,
          radius: "{radius.card}",
          fills: paint,
          ...(typeof written === "object"
            ? { text: { ...written, spans, padding: { t: 0, r: inset, b: 0, l: inset }, alignV: "center" } }
            : {}),
        },
      },
      ...children,
    ],
  })
}
