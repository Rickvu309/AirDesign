import type { Kit } from "../parts/define-part.js"
import {
  type Box,
  type Card,
  card,
  cardProps,
  headingWidth,
  wordRoom,
  heightOf,
  portName,
  portProps,
  productProps,
  type Sizes,
  type Wire,
  type Zone,
} from "./data-mesh-draw.js"
import type { MeshElement } from "../data-mesh-sample.js"
import { type Domain, type Group, type Mesh, readersOf, rowOf, type Side, sideOf } from "./data-mesh-model.js"

export type Plan = {
  readonly w: number
  readonly h: number
  readonly cardW: number
  readonly zones: readonly Zone[]
  readonly wires: readonly Wire[]
  readonly gutters: ReadonlyMap<Wire, Box>
}

type Placed = { readonly zone: Zone; readonly product: Card; readonly port: Card }

const shift = (zone: Zone, dy: number): Zone => ({
  ...zone,
  y: zone.y + dy,
  cards: zone.cards.map((each) => ({ ...each, y: each.y + dy })),
})

function stacked(domain: Domain, { x, w }: { x: number; w: number }, cardW: number, kit: Kit, sizes: Sizes): Placed {
  const left = x + (w - cardW) / 2
  const sourceProps = cardProps(domain.source)
  const hS = heightOf(sourceProps, cardW, kit, sizes)
  const hP = heightOf(productProps(domain), cardW, kit, sizes)
  const hC = heightOf(portProps(domain), cardW, kit, sizes)
  const source = card(domain.source.name.trim(), sourceProps, { x: left, y: sizes.top, w: cardW, h: hS })
  const product = card(domain.product.name.trim(), productProps(domain), {
    x: left,
    y: source.y + hS + sizes.stack,
    w: cardW,
    h: hP,
  })
  const port = card(portName(domain), portProps(domain), { x: left, y: product.y + hP + sizes.port, w: cardW, h: hC })
  const zone = {
    name: domain.name,
    icon: domain.icon,
    x,
    y: 0,
    w,
    h: port.y + hC + sizes.inset,
    cards: [source, product, port],
  }
  return { zone, product, port }
}

function column(group: Group, box: { x: number; w: number }, cardW: number, across: boolean, kit: Kit, sizes: Sizes) {
  const sized = group.parts.map((part) => {
    const props = cardProps(part)
    return { part, props, h: heightOf(props, cardW, kit, sizes) }
  })
  const tall = Math.max(...sized.map(({ h }) => h))
  const span = across ? sized.length * cardW + (sized.length - 1) * sizes.between : cardW
  let x = box.x + (box.w - span) / 2
  let y = sizes.top
  const cards = sized.map(({ part, props, h }) => {
    const placed = card(part.name.trim(), props, { x, y, w: cardW, h: across ? tall : h })
    if (across) x += cardW + sizes.between
    else y += h + sizes.between
    return placed
  })
  const bottom = across ? sizes.top + tall : y - sizes.between
  return { name: group.name, icon: group.icon, x: box.x, y: 0, w: box.w, h: bottom + sizes.inset, cards } satisfies Zone
}

function hubZone(mesh: Mesh, box: { x: number; w: number }, cardW: number, kit: Kit, sizes: Sizes) {
  const ordered = { ...mesh.hub, parts: [mesh.hub.governance, mesh.hub.catalogue] }
  const zone = column(ordered, box, cardW, false, kit, sizes)
  return { zone, catalogue: zone.cards[1]! }
}

const middleOf = (box: Box) => box.y + box.h / 2

function slideColumns(columns: number, needs: readonly number[], sizes: Sizes) {
  const fit = Math.floor((sizes.room - (columns - 1) * sizes.gutter) / columns)
  const card = Math.max(sizes.least, Math.min(sizes.card, fit - 2 * sizes.pad))
  return { card, column: Math.max(card + 2 * sizes.pad, ...needs) }
}

function cardWidths(slots: readonly string[], needs: ReadonlyMap<string, number>, base: number, room: number) {
  const fixed = new Map<string, number>()
  for (;;) {
    const free = slots.filter((slot) => !fixed.has(slot))
    const left = room - [...fixed.values()].reduce((sum, each) => sum + each, 0)
    const share = free.length === 0 ? base : Math.min(base, Math.floor(left / free.length))
    const over = free.filter((slot) => needs.get(slot)! > share)
    if (over.length === 0) return new Map(slots.map((slot) => [slot, fixed.get(slot) ?? share] as const))
    for (const slot of over) fixed.set(slot, needs.get(slot)!)
  }
}

export function slidePlan(mesh: Mesh, kit: Kit, sizes: Sizes): Plan {
  const sideGroups = new Map<Side, Group>(
    mesh.consumers.map((group) => [sideOf(readersOf(mesh, group)[0]!), group] as const),
  )
  const order = [
    ...(sideGroups.has("left") ? ["left consumers"] : []),
    "left",
    "hub",
    "right",
    ...(sideGroups.has("right") ? ["right consumers"] : []),
  ]
  const needs = [mesh.hub, ...mesh.domains, ...mesh.consumers].map(({ name, icon }) =>
    headingWidth(name, icon, kit, sizes),
  )
  const columns = mesh.domains.length + 1 + sideGroups.size
  const base = slideColumns(columns, needs, sizes)
  const holds = new Map<string, readonly MeshElement[]>([
    ["hub", [mesh.hub.governance, mesh.hub.catalogue]],
    ...mesh.domains.map((domain, at) => [sideOf(at), [domain.source, domain.product]] as const),
    ...[...sideGroups].map(([side, group]) => [`${side} consumers`, group.parts] as const),
  ])
  const heading = new Map<string, number>([
    ["hub", needs[0]!],
    ...mesh.domains.map((_, at) => [sideOf(at), needs[1 + at]!] as const),
    ...[...sideGroups.keys()].map((side, at) => [`${side} consumers`, needs[1 + mesh.domains.length + at]!] as const),
  ])
  const cards = cardWidths(
    order,
    new Map(
      order.map((slot) => [slot, Math.max(wordRoom(kit, holds.get(slot)!, sizes), heading.get(slot)! - 2 * sizes.pad)]),
    ),
    base.card,
    sizes.room - (columns - 1) * sizes.gutter - columns * 2 * sizes.pad,
  )
  const even = order.every((slot) => cards.get(slot) === base.card)
  const widthOf = (slot: string) =>
    even ? base.column : Math.max(cards.get(slot)! + 2 * sizes.pad, heading.get(slot)!)
  const cardOf = (slot: string) => cards.get(slot)!
  const cardW = Math.min(...cards.values())
  const xOf = (slot: string) =>
    order.slice(0, order.indexOf(slot)).reduce((x, before) => x + widthOf(before) + sizes.gutter, 0)
  const domains = mesh.domains.map((domain, at) =>
    stacked(domain, { x: xOf(sideOf(at)), w: widthOf(sideOf(at)) }, cardOf(sideOf(at)), kit, sizes),
  )
  const hub = hubZone(mesh, { x: xOf("hub"), w: widthOf("hub") }, cardOf("hub"), kit, sizes)
  const zones: Zone[] = [...domains.map(({ zone }) => zone), hub.zone]
  const catalogue = hub.catalogue
  const wires: Wire[] = []
  const gutters = new Map<Wire, Box>()
  const gutterAt = (x: number): Box => ({ x, y: 0, w: sizes.gutter, h: 0 })
  domains.forEach(({ product, zone }, at) => {
    const side = sideOf(at)
    const wire: Wire = { name: `${product.name} registers`, from: product, to: catalogue, reads: false, fromSide: side }
    wires.push(wire)
    gutters.set(wire, gutterAt(side === "left" ? zone.x + zone.w : zone.x - sizes.gutter))
  })
  for (const [side, group] of sideGroups) {
    const at = side === "left" ? 0 : 1
    const own = domains[at]!
    const placed = column(
      group,
      { x: xOf(`${side} consumers`), w: widthOf(`${side} consumers`) },
      cardOf(`${side} consumers`),
      false,
      kit,
      sizes,
    )
    const middle = (placed.cards[0]!.y + placed.cards.at(-1)!.y + placed.cards.at(-1)!.h) / 2
    const lowest = Math.max(...domains.map((each) => each.zone.y + each.zone.h))
    const zone = shift(placed, Math.min(middleOf(own.port) - middle, lowest - placed.h))
    zones.push(zone)
    for (const { product, consumer } of mesh.reads) {
      if (product !== mesh.domains[at]!.product.name.trim()) continue
      const target = zone.cards.find(({ name }) => name === consumer)!
      const wire: Wire = {
        name: `${own.port.name} to ${consumer}`,
        from: own.port,
        to: target,
        reads: true,
        fromSide: side === "left" ? "right" : "left",
      }
      wires.push(wire)
      gutters.set(wire, gutterAt(side === "left" ? zone.x + zone.w : zone.x - sizes.gutter))
    }
  }
  const across = order.reduce((x, slot) => x + widthOf(slot), 0) + (columns - 1) * sizes.gutter
  return settle({ zones, wires, gutters, cardW, w: across }, true)
}

function settle({ zones, wires, gutters, cardW, w }: Omit<Plan, "h">, even = false): Plan {
  const lift = -Math.min(...zones.map(({ y }) => y))
  const bottom = Math.max(...zones.map(({ y, h }) => y + h))
  const moved = new Map(
    zones.map((zone) => {
      const placed = shift(zone, lift)
      return [zone, even ? { ...placed, h: bottom - zone.y } : placed] as const
    }),
  )
  const cardOf = new Map(
    zones.flatMap((zone) => zone.cards.map((each, at) => [each, moved.get(zone)!.cards[at]!] as const)),
  )
  const rewired = wires.map((wire) => ({ ...wire, from: cardOf.get(wire.from)!, to: cardOf.get(wire.to)! }))
  return {
    w,
    h: Math.max(...[...moved.values()].map(({ y, h }) => y + h)),
    cardW,
    zones: [...moved.values()],
    wires: rewired,
    gutters: new Map(rewired.map((wire, at) => [wire, gutters.get(wires[at]!)!] as const)),
  }
}

function paired(
  domain: Domain,
  { x, side, chipAbove }: { x: number; side: Side; chipAbove: boolean },
  cardW: number,
  kit: Kit,
  sizes: Sizes,
): Placed {
  const sourceProps = cardProps(domain.source)
  const tall = Math.max(heightOf(sourceProps, cardW, kit, sizes), heightOf(productProps(domain), cardW, kit, sizes))
  const hC = heightOf(portProps(domain), cardW, kit, sizes)
  const outer = x + sizes.pad
  const inner = outer + cardW + sizes.stack
  const [sourceX, productX] = side === "left" ? [outer, inner] : [inner, outer]
  const cardsY = chipAbove ? sizes.top + hC + sizes.port : sizes.top
  const source = card(domain.source.name.trim(), sourceProps, { x: sourceX, y: cardsY, w: cardW, h: tall })
  const product = card(domain.product.name.trim(), productProps(domain), { x: productX, y: cardsY, w: cardW, h: tall })
  const portY = chipAbove ? sizes.top : cardsY + tall + sizes.port
  const port = card(portName(domain), portProps(domain), { x: productX, y: portY, w: cardW, h: hC })
  const w = 2 * cardW + sizes.stack + 2 * sizes.pad
  const h = sizes.top + hC + sizes.port + tall + sizes.inset
  return {
    zone: { name: domain.name, icon: domain.icon, x, y: 0, w, h, cards: [source, product, port] },
    product,
    port,
  }
}

export function posterPlan(mesh: Mesh, kit: Kit, sizes: Sizes): Plan {
  const cardW = sizes.posterCard
  const group = mesh.consumers[0]
  const readers = group === undefined ? [] : readersOf(mesh, group)
  const consuming = readers.length === 0 ? 0 : rowOf(readers[0]!)
  const consumers = group
  const domainW = 2 * cardW + sizes.stack + 2 * sizes.pad
  const middleCard = sizes.poster - 2 * (domainW + sizes.gutter) - 2 * sizes.pad
  const middleW = Math.max(
    middleCard + 2 * sizes.pad,
    headingWidth(mesh.hub.name, mesh.hub.icon, kit, sizes),
    ...(consumers === undefined ? [] : [headingWidth(consumers.name, consumers.icon, kit, sizes)]),
  )
  const middleX = domainW + sizes.gutter
  const rightX = middleX + middleW + sizes.gutter
  const domains = mesh.domains.map((domain, at) =>
    paired(
      domain,
      { x: sideOf(at) === "left" ? 0 : rightX, side: sideOf(at), chipAbove: rowOf(at) === 0 },
      cardW,
      kit,
      sizes,
    ),
  )
  const hub = hubZone(mesh, { x: middleX, w: middleW }, middleCard, kit, sizes)
  const reader =
    consumers === undefined ? undefined : column(consumers, { x: middleX, w: middleW }, middleCard, false, kit, sizes)
  const above = consuming === 0
  const stack = [...(above && reader ? [reader] : []), hub.zone, ...(!above && reader ? [reader] : [])]
  let y = 0
  const middle = stack.map((zone) => {
    const placed = shift(zone, y)
    y += zone.h + sizes.band
    return placed
  })
  const middleH = y - sizes.band
  const rowH = (row: number) => Math.max(0, ...domains.filter((_, at) => rowOf(at) === row).map(({ zone }) => zone.h))
  const gap = Math.max(sizes.band, middleH - rowH(0) - rowH(1))
  const domainsH = rowH(0) + gap + rowH(1)
  const placedDomains = domains.map((placed, at) => {
    const zone = shift(placed.zone, rowOf(at) === 0 ? 0 : rowH(0) + gap + rowH(1) - placed.zone.h)
    return { zone, product: zone.cards[1]!, port: zone.cards[2]! }
  })
  const middleZones = middle.map((zone) => shift(zone, Math.max(0, (domainsH - middleH) / 2)))
  const catalogue = middleZones[above && reader ? 1 : 0]!.cards[1]!
  const readerZone = reader === undefined ? undefined : middleZones[above ? 0 : 1]!
  const wires: Wire[] = []
  const gutters = new Map<Wire, Box>()
  placedDomains.forEach(({ product, port }, at) => {
    const side = sideOf(at)
    const gutter = { x: side === "left" ? domainW : middleX + middleW, y: 0, w: sizes.gutter, h: 0 }
    const registers: Wire = {
      name: `${product.name} registers`,
      from: product,
      to: catalogue,
      reads: false,
      fromSide: side,
    }
    wires.push(registers)
    gutters.set(registers, gutter)
    for (const read of mesh.reads) {
      if (read.product !== product.name) continue
      const target = readerZone!.cards.find(({ name }) => name === read.consumer)!
      const wire: Wire = {
        name: `${port.name} to ${read.consumer}`,
        from: port,
        to: target,
        reads: true,
        fromSide: side,
      }
      wires.push(wire)
      gutters.set(wire, gutter)
    }
  })
  return settle({
    zones: [...placedDomains.map(({ zone }) => zone), ...middleZones],
    wires,
    gutters,
    cardW,
    w: rightX + domainW,
  })
}
