import type { Box } from "@airdesign/doom"
import { type Child, drawBlock, type LayoutFrame } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { textLayer } from "../../parts/index.js"

type Rect = Pick<Box, "x" | "y" | "w" | "h">

export type ServiceWords = {
  readonly name: string
  readonly role: string
  readonly technology: string
  readonly short?: boolean
  readonly level?: number
}
type ServiceLook = "path" | "plain"

const box = ({ x, y, w, h }: Rect) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" } as const

export function serviceSizes(kit: Kit, stacked = false) {
  const tile = kit.number("{sizing.rows.tile}")
  return {
    tile: stacked && tile > 0 ? kit.number("{sizing.rows.stackedTile}") : tile,
    gap: kit.number("{space.200}"),
    lines: kit.number("{space.050}"),
  }
}

const nameStyle = ({ short, level = 0 }: ServiceWords) => (short === true ? "body2" : level > 1 ? "heading" : "body")
const roleStyle = ({ short, level = 0 }: ServiceWords) => (short !== true && level > 0 ? "body2" : "caption")

function serviceText(words: ServiceWords, kit: Kit, width?: number) {
  const name = kit.labelSize(`**${words.name.trim()}**`, nameStyle(words), width)
  const role = words.role.trim()
  const technology = words.technology.trim()
  const roleSize = role === "" ? { w: 0, h: 0 } : kit.labelSize(role, roleStyle(words), width)
  const techSize = technology === "" ? { w: 0, h: 0 } : kit.labelSize(technology, "caption", width)
  const parts = [name, ...(role === "" ? [] : [roleSize]), ...(technology === "" ? [] : [techSize])]
  const { lines } = serviceSizes(kit)
  return {
    w: Math.ceil(Math.max(...parts.map(({ w }) => w))),
    h: Math.ceil(parts.slice(1).reduce((sum, { h }) => sum + lines + h, parts[0]?.h ?? 0)),
  }
}

export function serviceFootprint(words: ServiceWords, kit: Kit, textWidth?: number, stacked = false) {
  const { tile, gap } = serviceSizes(kit, stacked)
  const text = serviceText(words, kit, textWidth)
  if (stacked) return { w: Math.max(tile, text.w), h: (tile > 0 ? tile + gap : 0) + text.h }
  return { w: (tile > 0 ? tile + gap : 0) + text.w, h: Math.max(tile, text.h) }
}

function serviceTile(name: string, icon: string, look: ServiceLook, kit: Kit, side?: number, owns = false): Child {
  const sizes = serviceSizes(kit)
  const tile = side ?? sizes.tile
  const lit = look === "path"
  const glyph = icon.includes("/") ? icon : `lucide/${icon}`
  const packed = !glyph.startsWith("lucide/")
  const symbol = Math.round(tile * kit.number(packed ? "{sizing.rows.packSymbol}" : "{sizing.rows.symbol}"))
  return drawBlock({
    type: "frame",
    name: owns ? name : `${name} tile`,
    props: {
      box: box({ x: 0, y: 0, w: tile, h: tile }),
      sizing: fixed,
      radius: "{radius.card}",
      fills: [
        {
          kind: "solid",
          color: { var: lit ? "text" : "background" },
          opacity: kit.number("{sizing.rows.fieldOpacity}"),
        },
      ],
      strokes: lit
        ? []
        : [{ kind: "solid", color: { var: "text2" }, opacity: kit.number("{sizing.rows.ringOpacity}") }],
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
            ? { strokes: [{ kind: "solid", color: { var: lit ? "background" : "text" } }] }
            : {
                strokes: [{ kind: "solid", color: { var: lit ? "background" : "text" } }],
                stroke: { weight: "{stroke.thin}", align: "center", dash: "solid" },
              }),
        },
      },
    ],
  })
}

function serviceWords(name: string, words: ServiceWords, align: "left" | "center" | "right" = "left"): Child[] {
  const technology = words.technology.trim()
  const role = words.role.trim()
  const named = textLayer(
    { name: `${name} name`, text: `**${words.name.trim()}**`, emphasis: "default", align },
    { style: nameStyle(words) },
  )
  const roled = textLayer(
    { name: `${name} words`, text: role, emphasis: "default", align },
    { style: roleStyle(words) },
  )
  const teched = textLayer(
    { name: `${name} technology`, text: technology, emphasis: "muted", align },
    { style: "caption" },
  )
  return [named, ...(role === "" ? [] : [roled]), ...(technology === "" ? [] : [teched])].map((layer) =>
    drawBlock(layer),
  )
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
    stacked = false,
  }: {
    readonly name: string
    readonly words: ServiceWords
    readonly icon: string
    readonly look: ServiceLook
    readonly rect: Rect
    readonly ground?: boolean
    readonly flip?: boolean
    readonly stacked?: boolean
  },
  kit: Kit,
): Child {
  const { gap, lines, tile } = serviceSizes(kit, stacked)
  const inset = ground ? kit.number("{space.300}") : 0
  const align = stacked ? "center" : flip ? "right" : "left"
  const symbol = tile > 0 ? [serviceTile(name, icon, look, kit, tile, !ground)] : []
  const frame: LayoutFrame = {
    type: "frame",
    name: ground ? name : `${name} card`,
    props: {
      box: box(rect),
      sizing: fixed,
      layout: {
        mode: stacked ? "column" : "row",
        gap,
        padding: { t: 0, r: inset, b: 0, l: inset },
        align: stacked ? "top-center" : "center-left",
      },
    },
    children: [
      ...(flip ? [] : symbol),
      {
        type: "frame",
        name: ground || tile > 0 ? `${name} text` : name,
        props: {
          sizing: { w: "fill", h: ground || tile > 0 ? "hug" : "fill" },
          layout: {
            mode: "column",
            gap: lines,
            padding: { t: 0, r: 0, b: 0, l: 0 },
            align:
              ground || tile > 0
                ? stacked
                  ? "top-center"
                  : flip
                    ? "top-right"
                    : "top-left"
                : stacked
                  ? "center-center"
                  : flip
                    ? "center-right"
                    : "center-left",
          },
        },
        children: serviceWords(name, words, align),
      },
      ...(flip ? symbol : []),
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
  if (icon !== "") return icon
  if (/^(person|actor|user)$/iu.test(type.trim())) return "user"
  const words = [...clues, type].join(" ")
  return symbols.find(([pattern]) => pattern.test(words))?.[1] ?? "box"
}

export function tabSize(label: string, detail: string, kit: Kit) {
  const inset = kit.number("{space.300}")
  const words = kit.labelSize(`**${label.trim()}**${detail.trim() === "" ? "" : `   ${detail.trim()}`}`, "label")
  return {
    w: Math.ceil(words.w * kit.number("{sizing.rows.tabSlack}") + 2 * inset + kit.number("{space.100}")),
    h: kit.number("{space.600}") + kit.number("{space.050}"),
  }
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
    at = 0,
  }: {
    readonly name: string
    readonly label: string
    readonly detail?: string
    readonly rect: Rect
    readonly children: readonly Child[]
    readonly at?: number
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
          box: box({ x: at, y: -tab.h, w: tab.w, h: tab.h }),
          sizing: fixed,
          radius: "{radius.card}",
          fills: paint,
          ...(typeof written === "object"
            ? {
                text: {
                  ...written,
                  spans,
                  resize: "fixed",
                  padding: { t: 0, r: inset, b: 0, l: inset },
                  alignV: "center",
                },
              }
            : {}),
        },
      },
      ...children,
    ],
  })
}

type Pair = { readonly from: string; readonly to: string }

export function resolvedPath(path: readonly string[], links: readonly Pair[]): readonly string[] {
  const pairs = links.map(({ from, to }) => ({ from: from.trim(), to: to.trim() }))
  const ends = new Set(pairs.flatMap(({ from, to }) => [from, to]))
  const names = path.map((name) => name.trim())
  const joins = (from: string | undefined, to: string | undefined) =>
    from === undefined || to === undefined || pairs.some((pair) => pair.from === from && pair.to === to)
  return names.map((name, at) => {
    if (ends.has(name)) return name
    const [before, after] = [names[at - 1], names[at + 1]]
    const known = (other: string | undefined) => (other === undefined || ends.has(other) ? other : undefined)
    if (known(before) === undefined && known(after) === undefined) return name
    const fits = [...ends].filter(
      (end) => !names.includes(end) && joins(known(before), end) && joins(end, known(after)),
    )
    if (fits.length === 1) return fits[0]!
    const shared = fits.map((end) => wordsOf(end).filter((word) => wordsOf(name).includes(word)).length)
    const most = Math.max(0, ...shared)
    return most > 0 && shared.filter((count) => count === most).length === 1 ? fits[shared.indexOf(most)]! : name
  })
}

const wordsOf = (name: string) =>
  name
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)

export function onPath(path: readonly string[]): (pair: Pair) => boolean {
  const steps = new Set(path.slice(1).map((to, at) => `${path[at]!}\u0000${to}`))
  return ({ from, to }) => steps.has(`${from.trim()}\u0000${to.trim()}`)
}
