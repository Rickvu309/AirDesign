import { columnFrame, drawBlock, originBox, type Child, type LayoutFrame, type Place } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { keysFor, laneArrow, type ZoneLink, type ZonePart } from "../zones/index.js"
import { serviceLook, sharedVendor, stageCard, textHeightOf, wordsOf } from "./stage-card.js"
import { posterLevel, posterPage, type PosterHead } from "./stage-poster.js"
import type { Cell } from "./stage-wires.js"

type PairedPoster = PosterHead & {
  readonly lead: ZonePart
  readonly agents: readonly ZonePart[]
  readonly store: ZonePart
  readonly links: readonly ZoneLink[]
  readonly lights: (link: ZoneLink) => boolean
  readonly split: PosterHead["refuse"]
}

const fixed = { w: "fixed", h: "fixed" } satisfies Place["sizing"]

function place(x: number, y: number, w: number, h: number) {
  return { box: { x, y, w, h, rotation: 0, flipH: false, flipV: false }, sizing: fixed, absolute: true }
}

const cellOf = (part: ZonePart, stage: number, slot = 0): Cell => ({ stage, row: 0, slot, part })

function rule(name: string, at: { x: number; y: number; w: number; h: number }, lit: boolean): Child {
  return drawBlock({
    type: "shape",
    name,
    props: {
      geometry: { kind: "rect" },
      ...place(at.x, at.y, at.w, at.h),
      fills: [{ kind: "solid", color: { var: lit ? "accent1" : "text2" } }],
    },
  })
}

function said(
  name: string,
  { says, over }: ZoneLink,
  at: { x: number; y: number; w: number },
  align: "left" | "right",
  lit: boolean,
  kit: Kit,
): readonly Child[] {
  const action = says?.trim() ?? ""
  const how = over.trim()
  const actionH = action === "" ? 0 : Math.ceil(kit.labelSize(lit ? `**${action}**` : action, "caption", at.w).h)
  const howH = how === "" ? 0 : Math.ceil(kit.labelSize(how, "caption", at.w).h)
  const line = (layer: string, text: string, emphasis: "emphasised" | "muted") =>
    kit.part(
      "label",
      { name: layer, text, size: "caption", align, emphasis },
      {
        box: originBox(at.w, 0),
        sizing: { w: "fixed", h: "hug" },
      },
    )
  return [
    columnFrame(
      `${name} words`,
      { ...place(at.x, at.y - (actionH + howH) / 2, at.w, actionH + howH), sizing: { w: "fixed", h: "hug" } },
      [
        ...(action === "" ? [] : [line(`${name} action`, action, lit ? "emphasised" : "muted")]),
        ...(how === "" ? [] : [line(`${name} protocol`, how, "muted")]),
      ],
    ),
  ]
}

export function pairedPosterPage(input: PairedPoster, kit: Kit): LayoutFrame {
  const { lead, agents, store, links, lights, split } = input
  const pairs = new Set<string>()
  for (const link of links) {
    const [from, to] = [link.from.trim(), link.to.trim()]
    const kinds = [
      [lead.name, "agent"],
      ["agent", lead.name],
      ["agent", store.name],
    ]
    const role = (name: string) => (agents.some((agent) => agent.name.trim() === name) ? "agent" : name)
    if (!kinds.some(([a, b]) => role(from) === a!.trim() && role(to) === b!.trim()))
      split("links", `the poster draws requests, results and writes to ${store.name}: draw ${from} to ${to} on a slide`)
    if (pairs.has(`${from}\u0000${to}`)) split("links", `join ${from} to ${to} once`)
    pairs.add(`${from}\u0000${to}`)
  }
  return posterPage(input, kit, (room) => {
    const level = posterLevel(kit)
    const parts = [lead, ...agents, store]
    const stages = ["Orchestrator", "Specialists", "Shared memory"]
    const keyFor = keysFor(parts, stages)
    const vendor = sharedVendor(parts)
    const words = (part: ZonePart, stage: number) => wordsOf(part, stages[stage]!, vendor)
    const ends = (link: ZoneLink) => [link.from.trim(), link.to.trim()]
    const litLinks = links.filter(lights)
    const lit = (part: ZonePart) => litLinks.some((link) => ends(link).includes(part.name.trim()))
    const owned = (from: ZonePart, to: ZonePart) =>
      links.filter((link) => link.from.trim() === from.name.trim() && link.to.trim() === to.name.trim())
    const beside = serviceLook(level, "beside", { columns: 1, rows: 1 })
    const look = serviceLook(level, "stacked", { columns: agents.length, rows: 1 })
    const clearance = level.number("{sizing.stageLayout.labelClearance}")
    const stem = level.number("{sizing.stagePoster.stem}")
    const apart = level.number("{sizing.stagePoster.apart}")
    const heavy = level.number("{stroke.heavy}")
    const thin = level.number("{stroke.regular}")
    const column = room.w / agents.length
    const centres = agents.map((_, at) => Math.round(column * (at + 1 / 2)))
    const textWidth = Math.floor(column - 2 * clearance)
    const sideWidth = Math.floor(column / 2 - apart - 2 * clearance)
    const endWidth = Math.floor(room.w / 2 - beside.tile - beside.gap)
    const endHeight = (part: ZonePart, stage: number) =>
      Math.max(beside.tile, textHeightOf([words(part, stage)], endWidth, beside, level))
    const leadHeight = endHeight(lead, 0)
    const storeHeight = endHeight(store, 2)
    const textHeight = textHeightOf(
      agents.map((agent) => words(agent, 1)),
      textWidth,
      look,
      level,
    )
    const labelHeight = (link: ZoneLink | undefined, width: number) =>
      link === undefined
        ? 0
        : Math.ceil(
            level.labelSize(`**${link.says ?? ""}**`, "caption", width).h +
              level.labelSize(link.over, "caption", width).h,
          )
    const tallest = (pick: (agent: ZonePart) => readonly (ZoneLink | undefined)[], width: number) =>
      Math.max(0, ...agents.flatMap((agent) => pick(agent).map((link) => labelHeight(link, width))))
    const upper = tallest((agent) => [owned(lead, agent)[0], owned(agent, lead)[0]], sideWidth)
    const lower = tallest((agent) => [owned(agent, store)[0]], sideWidth)
    const least = (labels: number) => labels + 2 * level.number("{sizing.stagePoster.legRoom}")
    const fixedHeight =
      leadHeight + 2 * stem + look.tile + look.below + textHeight + storeHeight + least(upper) + least(lower)
    if (fixedHeight > room.h)
      split("elements", `these agents need ${String(fixedHeight)} px of height: split the system`)
    const spare = Math.max(0, room.h - fixedHeight) / 2
    const leadBus = leadHeight + stem
    const tileTop = leadBus + least(upper) + spare
    const wordsBottom = tileTop + look.tile + look.below + textHeight
    const storeBus = wordsBottom + least(lower) + spare
    const storeTop = storeBus + stem
    const middle = room.w / 2
    const children: Child[] = []
    const endCard = (part: ZonePart, stage: number, y: number, h: number) =>
      stageCard(
        cellOf(part, stage),
        keyFor(part.name),
        words(part, stage),
        lit(part),
        { x: middle - beside.tile / 2, y, w: beside.tile + beside.gap + endWidth, h, text: 0 },
        beside,
        level,
      )
    const leadLit = agents.some((agent) => owned(lead, agent).some(lights))
    const storeLit = agents.some((agent) => owned(agent, store).some(lights))
    const weight = (on: boolean) => (on ? heavy : thin)
    children.push(...endCard(lead, 0, 0, leadHeight))
    children.push(...endCard(store, 2, storeTop, storeHeight))
    const leadTile = (leadHeight + beside.tile) / 2
    children.push(
      rule(
        `${keyFor(lead.name)} stem`,
        { x: middle - weight(leadLit) / 2, y: leadTile, w: weight(leadLit), h: leadBus - leadTile },
        leadLit,
      ),
    )
    const storeTile = storeTop + (storeHeight - beside.tile) / 2
    children.push(
      rule(
        `${keyFor(store.name)} stem`,
        { x: middle - weight(storeLit) / 2, y: storeBus, w: weight(storeLit), h: storeTile - storeBus },
        storeLit,
      ),
    )
    const leadLine = `${keyFor(lead.name)} line`
    const storeLine = `${keyFor(store.name)} line`
    const reach = { from: Math.min(centres[0]! - 2 * apart, middle), to: Math.max(centres.at(-1)! + 2 * apart, middle) }
    const storeReach = { from: Math.min(centres[0]! - apart, middle), to: Math.max(centres.at(-1)! + apart, middle) }
    const leadRule = { x: reach.from, y: leadBus - weight(leadLit) / 2, w: reach.to - reach.from, h: weight(leadLit) }
    const storeRule = {
      x: storeReach.from,
      y: storeBus - weight(storeLit) / 2,
      w: storeReach.to - storeReach.from,
      h: weight(storeLit),
    }
    children.push(rule(leadLine, leadRule, leadLit), rule(storeLine, storeRule, storeLit))
    agents.forEach((agent, at) => {
      const key = keyFor(agent.name)
      const x = centres[at]!
      children.push(
        ...stageCard(
          cellOf(agent, 1, at),
          key,
          words(agent, 1),
          lit(agent),
          { x: x - look.tile / 2, y: tileTop, w: look.tile, h: look.tile, text: textWidth },
          look,
          level,
        ),
      )
      const along = (shaft: number, from: number, w: number) => (shaft - from) / w
      const tileAlong = (shaft: number) => along(shaft, x - look.tile / 2, look.tile)
      const legMiddle = (top: number, bottom: number) => (top + bottom) / 2
      const leg = (
        link: ZoneLink | undefined,
        shaft: number,
        {
          from,
          to,
          start,
          end,
          direction,
        }: { from: string; to: string; start: number; end: number; direction: "down" | "up" },
      ) => {
        if (link === undefined) return
        const name = `${keyFor(link.from)} to ${keyFor(link.to)}`
        const arrow = level.part("arrow", {
          name,
          from,
          to,
          direction,
          treatment: "route",
          ...(lights(link) ? { emphasis: "emphasised" } : {}),
        })
        children.push(laneArrow(arrow, [{ axis: "x", at: shaft }], { from: start, to: end, labelAt: undefined }))
      }
      const request = owned(lead, agent)[0]
      const result = owned(agent, lead)[0]
      const write = owned(agent, store)[0]
      leg(request, x - apart, {
        from: leadLine,
        to: key,
        start: along(x - apart, leadRule.x, leadRule.w),
        end: tileAlong(x - apart),
        direction: "down",
      })
      leg(result, x + apart, {
        from: key,
        to: leadLine,
        start: tileAlong(x + apart),
        end: along(x + apart, leadRule.x, leadRule.w),
        direction: "up",
      })
      const textLeft = x - textWidth / 2
      leg(write, x, {
        from: `${key} words`,
        to: storeLine,
        start: along(x, textLeft, textWidth),
        end: along(x, storeRule.x, storeRule.w),
        direction: "down",
      })
      const upperMiddle = legMiddle(leadBus, tileTop)
      if (request !== undefined)
        children.push(
          ...said(
            `${keyFor(request.from)} to ${keyFor(request.to)}`,
            request,
            { x: x - apart - clearance - sideWidth, y: upperMiddle, w: sideWidth },
            "right",
            lights(request),
            level,
          ),
        )
      if (result !== undefined)
        children.push(
          ...said(
            `${keyFor(result.from)} to ${keyFor(result.to)}`,
            result,
            { x: x + apart + clearance, y: upperMiddle, w: sideWidth },
            "left",
            lights(result),
            level,
          ),
        )
      if (write !== undefined)
        children.push(
          ...said(
            `${keyFor(write.from)} to ${keyFor(write.to)}`,
            write,
            { x: x + clearance, y: legMiddle(wordsBottom, storeBus), w: sideWidth },
            "left",
            lights(write),
            level,
          ),
        )
    })
    return {
      type: "frame",
      name: "System",
      props: { ...place(0, 0, room.w, room.h), absolute: false, layout: { mode: "none" } },
      children,
    }
  })
}
