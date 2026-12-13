import { type Child, drawBlock, fixedFacts, noPadding, originBox, type TemplateNode } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { textLayer } from "../../../parts/index.js"
import {
  laneArrow,
  routeLook,
  serviceCard,
  serviceHeight,
  type ServiceForm,
  type ZoneLink,
  type ZonePart,
} from "../../../families/zones/index.js"

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const at = (x: number, y: number, w: number, h: number) => ({
  box: { ...originBox(w, h), x, y },
  sizing: { w: "fixed", h: "fixed" } as const,
  absolute: true,
})

const wordsOf = (part: ZonePart) => {
  const technology = part.technology.trim()
  const name = part.name.trim()
  return {
    name,
    does: part.does.trim() === "" ? part.type.trim() : part.does.trim(),
    technology: technology !== "" && name.toLowerCase().includes(technology.toLowerCase()) ? "" : technology,
    icon: part.icon?.trim() ?? "",
  }
}

export function hubSlide(
  {
    columns,
    layers,
    links,
    path,
    keyFor,
    width,
    height,
  }: {
    readonly columns: readonly (readonly ZonePart[])[]
    readonly layers: readonly string[]
    readonly links: readonly ZoneLink[]
    readonly path: readonly string[]
    readonly keyFor: (name: string) => string
    readonly width: number
    readonly height: number
  },
  kit: Kit,
): (TemplateNode & Child) | undefined {
  const most = Math.max(...columns.map((column) => column.length))
  const tab = kit.number("{sizing.zoneService.tab}")
  const pad = kit.number("{space.300}")
  const clear = kit.number("{sizing.zoneService.channel}")
  const spread = kit.number("{sizing.zoneService.portSpread}")
  const parts = columns.flat()
  const lone = (part: ZonePart) => columns.find((column) => column.includes(part))!.length === 1 && most > 1
  const top = tab + pad
  const room = height - top - pad
  const said = Math.max(
    0,
    ...links
      .flatMap((link) => [link.says?.trim() ?? "", link.over.trim()])
      .map((words) => kit.labelSize(`**${words}**`, "label").w),
  )
  const need = Math.ceil(said) + kit.number("{space.500}")
  const count = new Set(layers).size
  const sized = (level: number) => {
    const crowded = level > 0
    const rows = level > 1
    const form: ServiceForm = rows ? "beside" : crowded ? "compact" : "spacious"
    const member = kit.number(
      rows
        ? "{sizing.zoneService.besideTile}"
        : crowded
          ? "{sizing.zoneService.compactTile}"
          : "{sizing.zoneService.tile}",
    )
    const hub = kit.number(crowded ? "{sizing.zoneService.compactHub}" : "{sizing.zoneService.hub}")
    const beside = rows ? member + kit.number("{space.200}") : 0
    const textWide = Math.max(
      ...parts.map((part) => {
        const words = wordsOf(part)
        return Math.ceil(
          Math.max(
            kit.labelSize(words.name, crowded ? "body" : "heading").w,
            kit.labelSize(words.does, crowded ? "caption" : "body2").w,
            kit.labelSize(words.technology, "caption").w,
          ),
        )
      }),
    )
    const gutter = Math.max(
      need,
      Math.round(
        kit.labelSize(parts[0]!.name.trim(), crowded ? "body" : "heading").h *
          kit.number("{sizing.zoneService.gutter}"),
      ),
    )
    const fieldW = Math.min(
      Math.max(member, textWide + beside) + pad + pad,
      Math.floor((width - need * (count - 1)) / count),
    )
    const roomyW = Math.max(fieldW, Math.floor((width - gutter * (count - 1)) / count))
    const cardW = roomyW - pad - pad
    const sideOf = (part: ZonePart) => (lone(part) ? hub : member)
    const cardOf = (part: ZonePart) =>
      lone(part)
        ? serviceHeight(kit, wordsOf(part), crowded ? "compact" : "spacious", cardW) -
          kit.number(crowded ? "{sizing.zoneService.compactTile}" : "{sizing.zoneService.tile}") +
          hub
        : serviceHeight(kit, wordsOf(part), form, cardW)
    const cardH = Math.max(...parts.filter((part) => !lone(part)).map(cardOf), 0)
    return { crowded, rows, form, member, hub, fieldW: roomyW, cardW, sideOf, cardOf, cardH }
  }
  const fits = (sizes: ReturnType<typeof sized>) => sizes.cardH * most <= room
  const [roomy, crowded1] = [sized(most > 2 ? 1 : 0), sized(1)]
  const { crowded, rows, form, hub, fieldW, cardW, sideOf, cardOf, cardH } = fits(roomy)
    ? roomy
    : fits(crowded1)
      ? crowded1
      : sized(2)
  const lineRoom = rows ? cardW - kit.number("{sizing.zoneService.besideTile}") - kit.number("{space.200}") : cardW
  const longest = Math.max(
    ...parts.flatMap((part) =>
      part.name
        .trim()
        .split(/\s+/)
        .map((word) => kit.labelSize(word, crowded ? "body" : "heading").w),
    ),
  )
  if (longest > lineRoom) return undefined
  const pitch = count > 1 ? (width - fieldW) / (count - 1) : 0
  const centerOf = (rank: number) => Math.round(fieldW / 2 + rank * pitch)
  const tiles = new Map<string, Box>()
  const cards = new Map<string, Box>()
  columns.forEach((column, rank) => {
    const slot = room / column.length
    column.forEach((part, row) => {
      const side = sideOf(part)
      const h = lone(part) ? cardOf(part) : cardH
      const y = Math.round(top + row * slot + (slot - h) / 2)
      const w = lone(part) ? fieldW : cardW
      const x = centerOf(rank) - Math.round(w / 2)
      cards.set(part.name.trim(), { x, y, w, h })
      tiles.set(
        part.name.trim(),
        rows && !lone(part) ? { x, y, w: cardW, h } : { x: centerOf(rank) - side / 2, y, w: side, h: side },
      )
    })
  })
  const widest = columns.find((column) => column.length === most)!
  const mid =
    (tiles.get(widest[0]!.name.trim())!.y +
      tiles.get(widest.at(-1)!.name.trim())!.y +
      tiles.get(widest.at(-1)!.name.trim())!.h) /
    2
  for (const part of parts.filter(lone)) {
    const tile = tiles.get(part.name.trim())!
    const card = cards.get(part.name.trim())!
    const shift = Math.round(mid - tile.h / 2) - tile.y
    tiles.set(part.name.trim(), { ...tile, y: tile.y + shift })
    cards.set(part.name.trim(), { ...card, y: card.y + shift })
  }
  const byName = new Map(parts.map((part) => [part.name.trim(), part]))
  const rankOf = (name: string) => columns.findIndex((column) => column.some((part) => part.name.trim() === name))
  const lit = (link: ZoneLink) => path.slice(1).some((to, index) => path[index] === link.from && to === link.to)
  const portsOf = (name: string, outward: boolean) =>
    links
      .filter((link) => (outward ? link.from.trim() === name : link.to.trim() === name))
      .toSorted(
        (one, two) =>
          tiles.get((outward ? one.to : one.from).trim())!.y - tiles.get((outward ? two.to : two.from).trim())!.y,
      )
  const along = (name: string, link: ZoneLink, outward: boolean) => {
    const used = portsOf(name, outward)
    const tile = tiles.get(name)!
    if (used.length < 2) return fixedFacts.half
    const index = used.indexOf(link)
    const offset = (index - (used.length - 1) / 2) * Math.min(spread, tile.h / used.length)
    return fixedFacts.half + offset / tile.h
  }
  const fieldOf = (rank: number) => ({ left: centerOf(rank) - fieldW / 2, right: centerOf(rank) + fieldW / 2 })
  const lines = links.map((link) => {
    const [from, to] = [link.from.trim(), link.to.trim()]
    const [a, b] = [tiles.get(from)!, tiles.get(to)!]
    const endAlong = along(to, link, false)
    const endY = b.y + b.h * endAlong
    const drawnAlong = along(from, link, true)
    const startAlong = Math.abs(a.y + a.h * drawnAlong - endY) < 1 ? (endY - a.y) / a.h : drawnAlong
    const startX = a.x + a.w
    const startY = a.y + a.h * startAlong
    const endX = b.x
    const [fromRank, toRank] = [rankOf(from), rankOf(to)]
    const label = [link.says?.trim() ?? "", link.over.trim()].filter(Boolean).join("\n")
    const arrow = kit.part("arrow", {
      name: `${keyFor(from)} to ${keyFor(to)}`,
      from: keyFor(from),
      to: keyFor(to),
      label,
      direction: "right",
      treatment: "path",
      ...(lit(link) ? { emphasis: "emphasised" } : {}),
    })
    const sourceAlone = lone(byName.get(from)!)
    const [sent, met] = [cards.get(from)!, cards.get(to)!]
    const room = Math.ceil(said) + pad + pad
    const channel = sourceAlone
      ? Math.max(startX + pad, Math.min(Math.max(startX + clear, sent.x + sent.w + pad), fieldOf(toRank).left - room))
      : lone(byName.get(to)!)
        ? Math.min(endX - pad, Math.max(Math.min(endX - clear, met.x - pad), fieldOf(fromRank).right + room))
        : fieldOf(toRank).left - pad
    const level = Math.abs(startY - endY) < 1
    const first = level ? endX - startX : channel - startX
    const rise = level ? 0 : Math.abs(endY - startY)
    const last = level ? 0 : endX - channel
    const total = first + rise + last
    const labelX = level
      ? (fieldOf(fromRank).right + fieldOf(toRank).left) / 2
      : sourceAlone
        ? (channel + fieldOf(toRank).left) / 2
        : (fieldOf(fromRank).right + channel) / 2
    const labelAt = Math.min(
      1,
      Math.max(0, sourceAlone && !level ? (first + rise + (labelX - channel)) / total : (labelX - startX) / total),
    )
    return routeLook(
      laneArrow(arrow, level ? [] : [{ axis: "x", at: channel }], { from: startAlong, to: endAlong, labelAt }),
      lit(link),
    )
  })
  const children: Child[] = []
  columns.forEach((column, rank) => {
    const placed = column.map((part) => {
      const card = cards.get(part.name.trim())!
      const dx = fieldOf(rank).left
      const dy = tab
      return serviceCard(kit, {
        key: keyFor(part.name),
        words: wordsOf(part),
        state: path.includes(part.name.trim()) ? "path" : "plain",
        form: lone(part) ? (crowded ? "compact" : "spacious") : form,
        place: at(card.x - dx, card.y - dy, card.w, card.h),
        attach: rows && !lone(part) ? "card" : "tile",
        ...(lone(part) ? { tile: hub, textWidth: cardW } : {}),
      })
    })
    const bare = column.length === 1 && most > 1
    const name = keyFor(layers[rank]!)
    const label = textLayer(
      { name: `${name} name`, text: name, emphasis: "muted" },
      { style: "label", alignV: "center", hug: true },
    )
    children.push(
      ...(bare
        ? []
        : [
            drawBlock({
              type: "frame",
              name: `${name} tab`,
              props: {
                ...at(fieldOf(rank).left, 0, Math.ceil(kit.labelSize(name, "label").w) + pad + pad + 2, tab),
                sizing: { w: "hug", h: "fixed" },
                radius: ["{radius.card}", "{radius.card}", 0, 0],
                fills: [{ kind: "solid", color: { var: "background2" } }],
                layout: { mode: "row", gap: 0, padding: { ...noPadding, l: pad, r: pad }, align: "center-left" },
              },
              children: [label],
            }),
          ]),
      drawBlock({
        type: "frame",
        name,
        props: {
          ...at(fieldOf(rank).left, tab, fieldW, height - tab),
          radius: bare ? 0 : [0, "{radius.card}", "{radius.card}", "{radius.card}"],
          fills: bare ? [] : [{ kind: "solid", color: { var: "background2" } }],
        },
        children: placed as TemplateNode[],
      }),
    )
  })
  return drawBlock({
    type: "frame",
    name: "System",
    props: { box: originBox(width, height), sizing: { w: "fixed", h: "fixed" } },
    children: [...children, ...lines] as TemplateNode[],
  }) as TemplateNode & Child
}
