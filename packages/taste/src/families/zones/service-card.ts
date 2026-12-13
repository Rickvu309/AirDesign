import type { TextStyleName } from "@airdesign/doom"
import { type Child, type Place, type TemplateNode, drawBlock, noPadding, originBox } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { textLayer } from "../../parts/index.js"

export type ServiceForm = "spacious" | "compact" | "beside"
export type ServiceState = "path" | "plain" | "offline" | "failed"

export type ServiceWords = {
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
  const tile = kit.number(form === "compact" ? "{sizing.zoneService.compactTile}" : "{sizing.zoneService.besideTile}")
  const gap = kit.number(form === "compact" ? "{space.100}" : "{space.200}")
  const room = form === "beside" ? width - tile - gap : width
  return {
    tile,
    name:
      form === "beside" && room < kit.number("{sizing.zoneService.narrowest}")
        ? "caption"
        : room < kit.number("{sizing.zoneService.narrow}")
          ? "body2"
          : "body",
    bold: true,
    role: "caption",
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

export const lines = ({ does, technology }: ServiceWords) =>
  [does.trim(), technology.trim()].filter((line) => line !== "")

export function serviceHeight(kit: Kit, words: ServiceWords, form: ServiceForm, width: number): number {
  const look = serviceLook(kit, form, width)
  const textWidth = form === "beside" && words.icon.trim() !== "" ? width - look.tile - look.gap : width
  const name = kit.labelSize(look.bold ? `**${words.name.trim()}**` : words.name.trim(), look.name, textWidth).h
  const [role, technology] = [words.does.trim(), words.technology.trim()]
  const said =
    (role === "" ? 0 : kit.labelSize(role, look.role, textWidth).h) +
    (technology === "" ? 0 : kit.labelSize(technology, "caption", textWidth).h)
  if (form === "beside") return Math.max(words.icon.trim() === "" ? 0 : look.tile, name + said)
  return look.tile + look.gap + name + said
}

const shades = { path: "text", offline: "background", failed: "background2", plain: "background" } as const

function tileOf(kit: Kit, name: string, icon: string, state: ServiceState, side: number): TemplateNode {
  const trimmed = icon.trim()
  const symbol = Math.round(
    side * kit.number(packed(trimmed) ? "{sizing.zoneService.packSymbol}" : "{sizing.zoneService.symbol}"),
  )
  const ink = state === "path" ? "background" : state === "plain" ? "text" : "text2"
  const mark: TemplateNode[] =
    trimmed === ""
      ? []
      : [
          {
            type: "shape",
            name: `${name} icon`,
            props: {
              geometry: { kind: "icon", name: trimmed.includes("/") ? trimmed : `lucide/${trimmed}` },
              box: originBox(symbol, symbol),
              sizing: { w: "fixed", h: "fixed" },
              strokes: [{ kind: "solid", color: { var: ink } }],
              ...(packed(trimmed) ? {} : { stroke: { weight: "{stroke.icon}", align: "center", dash: "solid" } }),
            },
          },
        ]
  return {
    type: "frame",
    name,
    props: {
      box: originBox(side, side),
      sizing: { w: "fixed", h: "fixed" },
      radius: "{radius.card}",
      fills: [{ kind: "solid", color: { var: shades[state] } }],
      strokes: state === "path" ? [] : [{ kind: "solid", color: { var: "text2" }, opacity: inks[state] }],
      stroke: { weight: "{stroke.thin}", align: "inside", dash: "solid" },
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
  }: {
    readonly key: string
    readonly words: ServiceWords
    readonly state: ServiceState
    readonly form: ServiceForm
    readonly place: Place
    readonly attach: "tile" | "card"
    readonly tile?: number
  },
): Child & TemplateNode {
  const { box } = place
  const look = serviceLook(kit, form, typeof box === "object" && typeof box.w === "number" ? box.w : undefined)
  const beside = form === "beside"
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
      : [textLayer({ name: `${key} role`, text: role, emphasis: quiet, align }, { style: look.role })]),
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
        ...(words.icon.trim() === "" ? [] : [tile]),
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
          sizing: { w: "fill", h: "hug" },
          layout: { mode: "column", gap: 0, padding: { ...noPadding, t: look.gap }, align: "top-center" },
        },
        children: text,
      },
    ],
  })
}
