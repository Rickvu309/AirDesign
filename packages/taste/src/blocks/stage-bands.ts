import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { labelIn, stageLayout, type StageLayout, type StageLayoutInput } from "./stage-layout.js"
import { besideHeight, cardRoom, iconBeside, labelled, labelledCaption, labelledWords, marked } from "./card-labels.js"
import { keysFor, type ZonePart } from "./zone-layout.js"
import { laneArrow, type ZoneLink } from "./zone-links.js"

type Box = StageLayout["cards"] extends ReadonlyMap<string, infer B> ? B : never

export type StageBandsInput = StageLayoutInput & {
  readonly above: ZonePart
  readonly below: ZonePart
  readonly reply?: (link: ZoneLink) => boolean
}

type Handoff = {
  readonly link: ZoneLink
  readonly band: "above" | "below"
  readonly card: string
  readonly down: boolean
}

const box = (x: number, y: number, w: number, h: number): Box => ({
  x,
  y,
  w,
  h,
  rotation: 0,
  flipH: false,
  flipV: false,
})

function slots(handoffs: readonly Handoff[], left: number, right: number) {
  const step = (right - left) / handoffs.length
  return handoffs.map((handoff, at) => ({ ...handoff, x: left + step * (at + 1 / 2), room: step }))
}

export function stageBands(input: StageBandsInput, kit: Kit): Pick<StageLayout, "child"> {
  const { above, below, parts, links, refuse, reply = () => false } = input
  const bands = new Map([
    [above.name.trim(), "above" as const],
    [below.name.trim(), "below" as const],
  ])
  const names = new Set(parts.map(({ name }) => name.trim()))
  const clash = [above, below].find(({ name }) => names.has(name.trim())) ?? (bands.size < 2 ? above : undefined)
  if (clash !== undefined) refuse("elements", `two parts are named "${clash.name}"; give each its own name`)
  const stages = [...new Set(parts.map(({ layer }) => layer.trim()))]
  const stageOf = new Map(parts.map(({ name, layer }) => [name.trim(), stages.indexOf(layer.trim())]))
  const handoffs: Handoff[] = []
  const inner: ZoneLink[] = []
  for (const link of links) {
    const [from, to] = [link.from.trim(), link.to.trim()]
    const band = bands.get(from) ?? bands.get(to)
    if (band === undefined) {
      inner.push(link)
      continue
    }
    const card = bands.has(from) ? to : from
    if (!names.has(card)) refuse("links", `${from} to ${to}: link ${from} to a part in a lane`)
    if ((link.says ?? "").split(/\s+/).filter(Boolean).length < 2)
      refuse("links", `${from} to ${to}: use two words or more in says to name the work or result`)
    if (link.over.trim() === "") refuse("links", `${from} to ${to}: use over to name how it travels`)
    handoffs.push({ link, band, card, down: band === "above" ? bands.has(from) : bands.has(to) })
  }
  const back = inner.find(({ from, to }) => (stageOf.get(to.trim()) ?? 0) < (stageOf.get(from.trim()) ?? 0))
  if (back !== undefined && handoffs.some(({ band }) => band === "below"))
    refuse("links", `${back.from} to ${back.to} would cross the links to ${below.name}: drop it or split the view`)
  const { child, cards, titles } = stageLayout({ ...input, links: inner }, kit)
  const width = child.props.box.w
  const keyFor = keysFor([...parts, above, below], stages)
  const clearance = kit.number("{sizing.stageLayout.labelClearance}")
  const labelRun = kit.number("{sizing.stageLayout.labelRun}")
  const most = kit.number("{sizing.stageLayout.bandLabelLines}")
  const inset = kit.number("{part.node.inset.compact}")
  const cardText = input.cards ?? "bracketed"
  const bandHeight = (part: ZonePart) => {
    if (labelled(cardText))
      return Math.ceil(
        besideHeight(
          labelledCaption(
            part,
            cardRoom(
              kit,
              width,
              marked(part.icon) ? kit.number("{part.node.icon}") + kit.number("{part.node.icon.gap}") : 0,
              inset,
            ),
          ),
          width,
          {
            inset: inset,
            icon: marked(part.icon) ? kit.number("{part.node.icon}") : 0,
            gap: marked(part.icon) ? kit.number("{part.node.icon.gap}") : 0,
          },
          kit,
        ),
      )
    const detail = [part.type, part.technology].filter(Boolean).join(": ")
    const caption = [`**${part.name.trim()}**`, detail === "" ? "" : `[${detail}]`, part.does]
      .filter(Boolean)
      .join("\n")
    const icon = part.icon ? kit.number("{part.node.icon}") + kit.number("{part.node.icon.gap}") : 0
    return Math.ceil(kit.labelSize(caption, "caption", width - 2 * inset).h + 2 * inset + icon)
  }
  const placed = [...cards].flatMap(([name, card]) => {
    const own = (band: "above" | "below") => handoffs.filter((each) => each.card === name && each.band === band)
    const title = titles.findLast((each) => each.x <= card.x)
    const left = Math.max(card.x + clearance, title === undefined ? 0 : title.x + title.w + clearance)
    const right = card.x + card.w - clearance
    if (own("above").length > 0 && right - left < clearance)
      refuse("elements", `shorten the lane name over ${name} to leave room for its handoffs`)
    return [...slots(own("above"), left, right), ...slots(own("below"), card.x + clearance, right)].map((each) => {
      const room = each.room - clearance
      const label =
        labelIn({ says: each.link.says?.trim() ?? "", over: each.link.over.trim() }, room, kit, most, cardText) ??
        refuse(
          "links",
          `shorten says on ${each.link.from} to ${each.link.to} to fit ${String(most)} lines in ${String(Math.max(0, Math.floor(room)))} px. Keep how it travels in over`,
        )
      return { ...each, label, at: card }
    })
  })
  const gapFor = (band: "above" | "below") =>
    Math.ceil(
      Math.max(
        kit.number("{sizing.stageLayout.bandGap}"),
        ...placed.filter((each) => each.band === band).map(({ label }) => kit.labelSize(label).h + 2 * labelRun),
      ),
    )
  const top = bandHeight(above)
  const gapAbove = gapFor("above")
  const systemY = top + gapAbove
  const gapBelow = gapFor("below")
  const bottomY = systemY + child.props.box.h + gapBelow
  const bandBoxes = { above: box(0, 0, width, top), below: box(0, bottomY, width, bandHeight(below)) }
  const bandCard = (part: ZonePart, at: Box) => {
    const beside = labelled(cardText)
    const node = kit.part(
      "node",
      {
        name: keyFor(part.name),
        text: part.name,
        ...(beside
          ? labelledWords(
              part,
              cardRoom(
                kit,
                at.w,
                marked(part.icon) ? kit.number("{part.node.icon}") + kit.number("{part.node.icon.gap}") : 0,
                inset,
              ),
            )
          : { type: part.type, technology: part.technology, does: part.does }),
        icon: part.icon ?? "",
        size: "detail",
        inset: "compact",
        align: beside ? "left" : "center",
        ...input.cardStyle?.(part),
      },
      { box: at, sizing: { w: "fixed", h: "fixed", minH: at.h, maxH: at.h }, absolute: true },
    )
    return beside && marked(part.icon) ? iconBeside(node) : node
  }
  const arrows: Child[] = placed.map(({ link, band, x, label, at, down }) => {
    const card = { ...at, y: at.y + systemY }
    const edge = bandBoxes[band]
    const [start, end] = down === (band === "above") ? [edge, card] : [card, edge]
    const name = `${keyFor(link.from)} to ${keyFor(link.to)}`
    const middle = band === "above" ? top + gapAbove / 2 : systemY + child.props.box.h + gapBelow / 2
    const [near, far] = down ? [start.y + start.h, end.y] : [start.y, end.y + end.h]
    const arrow = kit.part("arrow", {
      name,
      from: keyFor(link.from),
      to: keyFor(link.to),
      direction: down ? "down" : "up",
      label,
      ...(reply(link) ? { message: "reply" as const } : {}),
    })
    return laneArrow(arrow, [{ axis: "x", at: x }], {
      from: (x - start.x) / start.w,
      to: (x - end.x) / end.w,
      labelAt: (middle - near) / (far - near),
    })
  })
  const system: LayoutFrame = {
    ...child,
    props: { ...child.props, box: box(0, systemY, child.props.box.w, child.props.box.h) },
  }
  const frame: LayoutFrame & { readonly props: { readonly box: Box } } = {
    type: "frame",
    name: "Agents",
    props: {
      box: box(0, 0, width, bandBoxes.below.y + bandBoxes.below.h),
      sizing: { w: "fixed", h: "fixed" },
      absolute: false,
      layout: { mode: "none" },
    },
    children: [bandCard(above, bandBoxes.above), system, bandCard(below, bandBoxes.below), ...arrows],
  }
  return { child: frame }
}
