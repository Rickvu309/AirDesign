import { columnFrame, drawBlock, originBox, type Child, type LayoutFrame } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { textLayer } from "../../parts/index.js"
import { posterSizes } from "../zones/index.js"
import { grownKit } from "./stage-fill.js"
import { wordsOf } from "./stage-card.js"
import { laidStages, type StageLayoutInput } from "./stage-layout.js"
import type { ZonePart } from "../zones/index.js"

type Refuse = StageLayoutInput["refuse"]
type Room = { readonly w: number; readonly h: number }

export type PosterHead = {
  readonly name: string
  readonly title: string
  readonly note?: string
  readonly refuse: Refuse
}

type StagePosterInput = Omit<StageLayoutInput, "width" | "height" | "title"> &
  PosterHead & { readonly split: Refuse; readonly terse?: boolean }

type Level = {
  readonly scale: number
  readonly row?: number
  readonly share: number
  readonly small?: true
  readonly tight?: true
}

function posterKit(kit: Kit, { scale, row, share, small, tight }: Level): Kit {
  const tile = Math.round(kit.number("{sizing.stagePoster.tile}") * scale)
  return grownKit(kit, scale, 0, 1, {
    "{sizing.stagePoster.level}": 1,
    ...(row === undefined
      ? { "{sizing.stageService.denseRows}": Number.POSITIVE_INFINITY }
      : { "{sizing.stageService.denseRows}": 1, "{part.node.tile.row}": row }),
    "{sizing.stageService.small}": small === true ? 1 : 0,
    "{sizing.stageService.wordSlack}": tight === true ? 0 : kit.number("{sizing.stagePoster.wordSlack}"),
    "{sizing.stageService.compactColumns}": 0,
    "{sizing.stageService.tile.compact}": tile,
    "{part.node.tile.compact}": tile,
    "{sizing.stageService.spread}": kit.number("{sizing.stagePoster.spread}"),
    "{sizing.stageService.shareStep}": 0,
    "{sizing.stageService.share}": share,
    "{sizing.stageService.rowGap}": kit.number("{sizing.stagePoster.rowGap}"),
    "{sizing.stageService.headRoom}": kit.number("{sizing.stagePoster.headRoom}"),
    "{sizing.stageLayout.bendBerths}": kit.number("{sizing.stagePoster.bendBerths}"),
    "{sizing.stageService.portSpread}": kit.number("{sizing.stagePoster.portSpread}"),
    "{sizing.stageService.portReach}": kit.number("{sizing.stagePoster.portReach}"),
  })
}

function levelsOf(kit: Kit): readonly Level[] {
  const share = kit.number("{sizing.stagePoster.share}")
  const narrow = kit.number("{sizing.stagePoster.share.narrow}")
  const rows = { scale: 1, share }
  return [
    ...[
      kit.number("{sizing.stagePoster.fill.most}"),
      kit.number("{sizing.stagePoster.fill.more}"),
      kit.number("{sizing.stagePoster.fill.base}"),
      kit.number("{sizing.stagePoster.fill.less}"),
      kit.number("{sizing.stagePoster.fill.least}"),
    ].map((scale) => ({ scale, share })),
    {
      scale: kit.number("{sizing.stagePoster.fill.least}"),
      share: kit.number("{sizing.stagePoster.share.least}"),
      tight: true,
    },
    { ...rows, row: kit.number("{sizing.stagePoster.rowTile}"), share: narrow },
    { ...rows, row: kit.number("{part.node.tile.row}"), share: narrow },
    { ...rows, row: kit.number("{part.node.tile.row}"), share: narrow, small: true },
    { ...rows, row: kit.number("{sizing.stagePoster.denseTile}"), share: narrow, small: true },
  ]
}

export function stagePosterFills(kit: Kit): readonly Kit[] {
  return levelsOf(kit)
    .slice(0, -1)
    .map((level) => posterKit(kit, level))
}

export function posterLevel(kit: Kit): Kit {
  return kit.number("{sizing.stagePoster.level}") > 0 ? kit : posterKit(kit, levelsOf(kit).at(-1)!)
}

function tersely(kit: Kit): Kit {
  return { ...kit, number: (reference) => (reference === "{sizing.stageService.terse}" ? 1 : kit.number(reference)) }
}

function sharedWords(input: StageLayoutInput): StageLayoutInput {
  const fielded = new Set(input.field?.stages.map((stage) => stage.trim()) ?? [])
  const shared = (held: readonly ZonePart[], key: "type" | "technology") => {
    const named = new Set(held.map((part) => part[key].trim()))
    const [only = ""] = named
    return held.length > 1 && named.size === 1 ? only : ""
  }
  const notes = new Map<string, { readonly type: string; readonly technology: string }>()
  for (const stage of new Set(input.parts.map(({ layer }) => layer.trim()))) {
    if (fielded.has(stage)) continue
    const held = input.parts.filter(({ layer }) => layer.trim() === stage)
    const kind = shared(held, "type")
    const said = {
      type: wordsOf({ ...held[0]!, type: kind, technology: "" }, stage, "").technology === "" ? "" : kind,
      technology: shared(held, "technology"),
    }
    if (said.type !== "" || said.technology !== "") notes.set(stage, said)
  }
  return {
    ...input,
    notes: new Map(
      [...notes].map(([stage, { type, technology }]) => [stage, [type, technology].filter(Boolean).join(", ")]),
    ),
    parts: input.parts.map((part) => {
      const said = notes.get(part.layer.trim())
      return said === undefined
        ? part
        : { ...part, ...(said.type === "" ? {} : { type: "" }), ...(said.technology === "" ? {} : { technology: "" }) }
    }),
  }
}

export function posterPage(
  { name, title, note = "", refuse }: PosterHead,
  kit: Kit,
  draw: (room: Room) => LayoutFrame,
): LayoutFrame {
  const { page } = posterSizes(kit)
  const gap = kit.number("{space.300}")
  if (kit.number("{layout.slide.w}") < page.w)
    refuse("size", "the poster needs a wide slide (16:9). Switch the deck to wide, or use size slide and split it")
  const lines = [
    { name: "Finding", text: title.trim(), style: "heading" as const, emphasis: "default" as const },
    { name: "Runtime", text: note.trim(), style: "caption" as const, emphasis: "muted" as const },
  ].filter(({ text }) => text !== "")
  const taken = lines.reduce((sum, { text, style }) => sum + Math.ceil(kit.labelSize(text, style, page.w).h) + gap, 0)
  const drawing = draw({ w: page.w, h: page.h - taken })
  const heads: readonly Child[] = lines.map(({ name: layer, text, style, emphasis }) => {
    const node = textLayer({ name: layer, text, emphasis }, { style })
    return drawBlock({ ...node, props: { ...node.props, box: originBox(page.w, 0), sizing: { w: "fixed", h: "hug" } } })
  })
  return columnFrame(
    name,
    {
      box: originBox(page.w, page.h),
      sizing: { w: "fixed", h: "fixed", minW: page.w, minH: page.h },
      gap,
      align: "top-left",
    },
    [...heads, { ...drawing, props: { ...drawing.props, absolute: false } }],
  )
}

export function stagePosterPage(
  { name, title, note, split, terse, ...input }: StagePosterInput,
  kit: Kit,
): LayoutFrame {
  return posterPage({ name, title, ...(note === undefined ? {} : { note }), refuse: input.refuse }, kit, (room) => {
    const { child } = laidStages(
      { ...sharedWords(input), width: room.w },
      terse === true ? tersely(posterLevel(kit)) : posterLevel(kit),
    )
    const { h } = child.props.box
    return h <= room.h ? child : split("elements", `these stages need ${String(h)} px of height: split the flow`)
  })
}
