import type { TextStyleName } from "@airdesign/doom"
import { type Child, type Place, type TemplateNode, drawBlock, noPadding, originBox, quote } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { textLayer } from "../../parts/index.js"

export type ServiceForm = "spacious" | "compact" | "poster" | "beside" | "row"
type ServiceState = "path" | "plain" | "offline" | "failed" | "marked"

type ServiceWords = {
  readonly name: string
  readonly does: string
  readonly technology: string
  readonly icon: string
}

type Look = {
  readonly tile: number
  readonly name: TextStyleName
  readonly bold: boolean
  readonly role: TextStyleName
  readonly gap: number
}

const inks = {
  plain: "{opacity.zoneService.plain}",
  marked: "{opacity.zoneService.marked}",
  offline: "{opacity.zoneService.offline}",
  failed: "{opacity.zoneService.offline}",
} as const

export function serviceLook(kit: Kit, form: ServiceForm, width = Number.POSITIVE_INFINITY): Look {
  if (form === "spacious")
    return {
      tile: kit.number("{sizing.zoneService.tile}"),
      name: "heading",
      bold: false,
      role: "body2",
      gap: kit.number("{space.150}"),
    }
  if (form === "poster")
    return {
      tile: kit.number("{sizing.zoneService.compactTile}"),
      name: width < kit.number("{sizing.zoneService.narrow}") ? "body2" : "body",
      bold: true,
      role: "body2",
      gap: kit.number("{space.100}"),
    }
  const tile = kit.number(
    form === "compact"
      ? "{sizing.zoneService.compactTile}"
      : form === "row"
        ? "{sizing.zoneService.rowTile}"
        : "{sizing.zoneService.besideTile}",
  )
  const gap = kit.number(form === "compact" ? "{space.100}" : "{space.200}")
  const beside = form === "beside" || form === "row"
  const room = beside ? width - tile - gap : width
  const stepped = kit.number("{sizing.zoneService.step}") > 0
  const least = beside && room < kit.number("{sizing.zoneService.narrowest}")
  return {
    tile,
    name: least
      ? "caption"
      : room < kit.number("{sizing.zoneService.narrow}")
        ? "body2"
        : stepped && room >= kit.number("{sizing.zoneService.headingRoom}")
          ? "heading"
          : "body",
    bold: true,
    role: stepped && !least ? "body2" : "caption",
    gap,
  }
}

const grown = (place: Place): Place => {
  const { sizing, box } = place
  if (typeof sizing !== "object" || sizing.h !== "fixed" || typeof box !== "object" || place.absolute === true)
    return {}
  return { sizing: { ...sizing, h: "hug", minH: box.h } }
}

const packed = (icon: string) => icon.includes("/") && !icon.startsWith("lucide/")

export function serviceHeight(kit: Kit, words: ServiceWords, form: ServiceForm, width: number): number {
  const look = serviceLook(kit, form, width)
  const beside = form === "beside" || form === "row"
  const textWidth = beside ? width - look.tile - look.gap : width
  const name = kit.labelSize(look.bold ? `**${words.name.trim()}**` : words.name.trim(), look.name, textWidth).h
  const [role, technology] = [words.does.trim(), words.technology.trim()]
  const said =
    (role === "" ? 0 : kit.labelSize(role, look.role, textWidth).h) +
    (technology === "" ? 0 : kit.labelSize(technology, "caption", textWidth).h)
  if (beside) return Math.max(look.tile, name + said)
  return look.tile + look.gap + name + said
}

const shades = {
  path: "text",
  offline: "background",
  failed: "background2",
  plain: "background",
  marked: "background",
} as const

function tileOf(kit: Kit, name: string, icon: string, state: ServiceState, side: number): TemplateNode {
  const trimmed = icon.trim()
  const symbol = Math.round(
    side * kit.number(packed(trimmed) ? "{sizing.zoneService.packSymbol}" : "{sizing.zoneService.symbol}"),
  )
  const ink = state === "path" ? "background" : state === "plain" || state === "marked" ? "text" : "text2"
  const mark: TemplateNode[] =
    trimmed === ""
      ? []
      : [
          drawBlock({
            type: "shape",
            name: `${name} icon`,
            props: {
              geometry: { kind: "icon", name: trimmed.includes("/") ? trimmed : `lucide/${trimmed}` },
              box: originBox(symbol, symbol),
              sizing: { w: "fixed", h: "fixed" },
              strokes: [{ kind: "solid", color: { var: ink } }],
              ...(packed(trimmed) ? {} : { stroke: { weight: "{stroke.icon}", align: "center", dash: "solid" } }),
            },
          }) as TemplateNode,
        ]
  return {
    type: "frame",
    name,
    props: {
      box: originBox(side, side),
      sizing: { w: "fixed", h: "fixed" },
      radius: "{radius.card}",
      fills: [{ kind: "solid", color: { var: shades[state] } }],
      strokes:
        state === "path"
          ? []
          : [{ kind: "solid", color: { var: state === "marked" ? "accent1" : "text2" }, opacity: inks[state] }],
      stroke: { weight: state === "marked" ? "{stroke.regular}" : "{stroke.thin}", align: "inside", dash: "solid" },
      layout: { mode: "column", gap: 0, padding: noPadding, align: "center-center" },
    },
    children: mark,
  }
}

export function serviceCard(
  kit: Kit,
  {
    key,
    words,
    state,
    form,
    place,
    attach,
    tile: side,
    textWidth,
  }: {
    readonly key: string
    readonly words: ServiceWords
    readonly state: ServiceState
    readonly form: ServiceForm
    readonly place: Place
    readonly attach: "tile" | "card"
    readonly tile?: number
    readonly textWidth?: number
  },
): Child & TemplateNode {
  const { box } = place
  const look = serviceLook(
    kit,
    form,
    textWidth ?? (typeof box === "object" && typeof box.w === "number" ? box.w : undefined),
  )
  const beside = form === "beside" || form === "row"
  const align = beside ? "left" : "center"
  const quiet = state === "offline" || state === "failed" ? "muted" : "default"
  const [role, technology] = [words.does.trim(), words.technology.trim()]
  const text: TemplateNode[] = [
    textLayer(
      { name: `${key} name`, text: words.name.trim(), emphasis: quiet, align },
      { style: look.name, bold: look.bold },
    ),
    ...(role === ""
      ? []
      : [
          textLayer(
            { name: `${key} role`, text: role, emphasis: state === "marked" ? "emphasised" : quiet, align },
            { style: look.role, bold: state === "marked" },
          ),
        ]),
    ...(technology === ""
      ? []
      : [textLayer({ name: `${key} technology`, text: technology, emphasis: "muted", align }, { style: "caption" })]),
  ]
  const tile = tileOf(kit, attach === "tile" ? key : `${key} tile`, words.icon, state, side ?? look.tile)
  const outer = attach === "tile" ? `${key} component` : key
  if (beside) {
    const row = {
      type: "frame",
      name: attach === "tile" ? outer : key,
      props: {
        ...(attach === "tile" ? { ...place, ...grown(place) } : { sizing: { w: "fill", h: "fill" } }),
        strokes: [{ kind: "solid", color: { var: "background" }, opacity: 0 }],
        stroke: { weight: 0, align: "inside", dash: "solid" },
        layout: { mode: "row", gap: look.gap, padding: noPadding, align: "center-left" },
      },
      children: [
        tile,
        {
          type: "frame",
          name: `${key} words`,
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "column", gap: 0, padding: noPadding, align: "top-left" },
          },
          children: text,
        },
      ],
    } satisfies TemplateNode
    if (attach === "tile") return drawBlock(row)
    return drawBlock({
      type: "frame",
      name: `${key} component`,
      props: { ...place, ...grown(place), layout: { mode: "column", gap: 0, padding: noPadding, align: "top-left" } },
      children: [row],
    })
  }
  return drawBlock({
    type: "frame",
    name: outer,
    props: {
      ...place,
      ...grown(place),
      layout: { mode: "column", gap: 0, padding: noPadding, align: "top-center" },
    },
    children: [
      tile,
      {
        type: "frame",
        name: `${key} words`,
        props: {
          ...(textWidth === undefined
            ? { sizing: { w: "fill", h: "hug" } }
            : { box: originBox(textWidth, 0), sizing: { w: "fixed", h: "hug" } }),
          layout: { mode: "column", gap: 0, padding: { ...noPadding, t: look.gap }, align: "top-center" },
        },
        children: text,
      },
    ],
  })
}

export function wordsFit(
  kit: Kit,
  field: string,
  parts: readonly {
    readonly name: string
    readonly type?: string
    readonly technology?: string
    readonly does?: string
  }[],
  refuse: (field: string, note: string) => never,
): void {
  const most = kit.number("{sizing.zoneService.words}")
  for (const part of parts)
    for (const key of ["name", "type", "technology", "does"] as const) {
      const words = (part[key] ?? "").trim()
      if (words.length > most)
        refuse(
          field,
          `shorten ${key} of ${quote(part.name.trim().slice(0, most))} to ${String(most)} characters or fewer so it fits its card`,
        )
    }
}

export function statusMark(name: string, icon: string, side: number): TemplateNode {
  return drawBlock({
    type: "shape",
    name,
    props: {
      geometry: { kind: "icon", name: icon.includes("/") ? icon : `lucide/${icon}` },
      box: originBox(side, side),
      sizing: { w: "fixed", h: "fixed" },
      strokes: [{ kind: "solid", color: { var: "text2" } }],
      stroke: { weight: "{stroke.thin}", align: "center", dash: "solid" },
    },
  }) as TemplateNode
}
