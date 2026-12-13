import { fixedFacts } from "../../../tree/index.js"
import { type Child, drawBlock, originBox, type TemplateNode } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import {
  badge,
  posterText,
  keysFor,
  laneArrow,
  routeLook,
  serviceCard,
  serviceHeight,
  serviceLook,
  type ZoneLink,
  type ZonePart,
} from "../../../families/zones/index.js"

type Step = { readonly from: string; readonly to: string; readonly does: string }
type Spot = { readonly column: number; readonly row: number }
type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const vendors = /^(Amazon|AWS|Azure|Google Cloud|Google)\s+/u

export function shortNames(parts: readonly ZonePart[]): ReadonlyMap<string, string> {
  const packed = parts.filter(({ icon = "" }) => icon.includes("/") && !icon.startsWith("lucide/"))
  const prefixes = new Set(packed.map(({ name }) => vendors.exec(name.trim())?.[1] ?? ""))
  const single =
    packed.length > 1 &&
    !prefixes.has("") &&
    [...new Set(packed.map(({ icon = "" }) => icon.split("/")[0]))].length === 1
  const short = (name: string) => (single ? name.trim().replace(vendors, "") : name.trim())
  const shown = parts.map(({ name }) => short(name))
  const clash = shown.some((name, at) => name === "" || shown.indexOf(name) !== at)
  return new Map(parts.map(({ name }) => [name.trim(), clash ? name.trim() : short(name)]))
}

function placesOf(parts: readonly ZonePart[], steps: readonly Step[], most: number) {
  const root = steps[0]!.from.trim()
  const column = new Map<string, number>([[root, 0]])
  const children = new Map<string, string[]>()
  for (const { from, to } of steps) {
    const [a, b] = [from.trim(), to.trim()]
    if (!column.has(b)) {
      column.set(b, (column.get(a) ?? 0) + 1)
      children.set(a, [...(children.get(a) ?? []), b])
    }
  }
  for (const { name } of parts) if (!column.has(name.trim())) column.set(name.trim(), 0)
  const depth = (name: string): number => 1 + Math.max(0, ...(children.get(name) ?? []).map(depth))
  const spine = [root]
  for (let at = root; ;) {
    const next = (children.get(at) ?? []).toSorted((one, two) => depth(two) - depth(one))[0]
    if (next === undefined) break
    spine.push(next)
    at = next
  }
  const row = new Map<string, number>()
  while (Math.max(...column.values()) + 1 > most && spine.length > 2) {
    const last = spine.at(-1)!
    if ((children.get(last) ?? []).length > 0) break
    spine.pop()
    column.set(last, column.get(spine.at(-1)!)!)
  }
  const taken = new Set<string>()
  for (const name of spine) {
    row.set(name, 1)
    taken.add(`${String(column.get(name))}:1`)
  }
  for (const [name, at] of column) {
    if (row.has(name)) continue
    const spot = [0, ...parts.map((_, at) => at + 2)].find((each) => !taken.has(`${String(at)}:${String(each)}`)) ?? 0
    row.set(name, spot)
    taken.add(`${String(at)}:${String(spot)}`)
  }
  const spots = new Map<string, Spot>([...column].map(([name, at]) => [name, { column: at, row: row.get(name)! }]))
  return { spots, root }
}

function stepMarks(
  kit: Kit,
  line: string,
  number: number,
  center: { readonly x: number; readonly y: number },
  does: string,
  over: string,
  upright: boolean,
): readonly Child[] {
  const side = kit.number("{sizing.zoneService.badge}")
  const size = kit.number("{sizing.zonePoster.text}")
  const reach = kit.number("{sizing.zoneService.stepWords}")
  const tall = Math.ceil(kit.labelSize("**Hg**", "caption").h) + 2
  const wide = (words: string, bold: boolean) =>
    Math.ceil(kit.labelSize(bold ? `**${words}**` : words, "caption").w * kit.number("{sizing.zoneService.slack}")) +
    kit.number("{space.025}")
  const words = (name: string, text: string, bold: boolean, y: number, color: `{${string}}`) => {
    const w = wide(text, bold)
    const x = upright ? center.x - side / 2 - kit.number("{space.200}") - w : center.x - w / 2
    return posterText(name, bold ? `**${text}**` : text, { x, y, w, h: tall }, { center: !upright, color, size })
  }
  return [
    badge(
      `${line} step ${String(number)}`,
      number,
      { x: center.x - side / 2, y: center.y - side / 2, w: side, h: side },
      { disc: "{color.zoneService.badge}", ink: { var: "background" } },
      size,
    ),
    ...(does === ""
      ? []
      : [
          words(
            `${line} step ${String(number)} action`,
            does,
            true,
            upright ? center.y - tall : center.y - reach - tall / 2,
            "{color.zoneService.badge}",
          ),
        ]),
    ...(over === ""
      ? []
      : [
          words(
            `${line} step ${String(number)} protocol`,
            over,
            false,
            upright ? center.y : center.y + reach - tall / 2,
            "{color.zoneService.muted}",
          ),
        ]),
  ]
}

export function stepPoster(
  {
    parts,
    links,
    steps,
    width,
    height,
  }: {
    readonly parts: readonly ZonePart[]
    readonly links: readonly ZoneLink[]
    readonly steps: readonly Step[]
    readonly width: number
    readonly height: number
  },
  kit: Kit,
): TemplateNode & Child {
  const layers = [...new Set(parts.map(({ layer }) => layer.trim()))]
  const keyFor = keysFor(parts, layers)
  const names = shortNames(parts)
  const most = kit.number("{sizing.zoneService.posterColumns}")
  const { spots, root } = placesOf(parts, steps, most)
  const columns = Math.max(...[...spots.values()].map(({ column }) => column)) + 1
  const rows = [...new Set([...spots.values()].map(({ row }) => row))].toSorted((a, b) => a - b)
  const tile = serviceLook(kit, "compact").tile
  const byName = new Map(parts.map((part) => [part.name.trim(), part]))
  const wordsOf = (name: string) => {
    const part = byName.get(name)!
    return { name: names.get(name)!, does: part.does.trim(), technology: "", icon: part.icon?.trim() ?? "" }
  }
  const cardW = Math.floor(width / columns) - kit.number("{space.300}")
  const cardH = Math.max(...parts.map((part) => serviceHeight(kit, wordsOf(part.name.trim()), "compact", cardW)))
  const rowY = (row: number) =>
    rows.length === 1
      ? Math.round((height - cardH) / 2)
      : Math.round(((height - cardH) * rows.indexOf(row)) / (rows.length - 1))
  const left = Math.round(cardW / 2)
  const columnX = (column: number) =>
    columns === 1 ? Math.round(width / 2) : Math.round(left + ((width - 2 * left) * column) / (columns - 1))
  const boxes = new Map<string, Box>()
  const cards: Child[] = []
  for (const [name, { column, row }] of spots) {
    const children = steps.filter(({ from }) => from.trim() === name).map(({ to }) => spots.get(to.trim())!.row)
    const between = name === root && new Set(children).size > 1
    const y = between ? Math.round((rowY(Math.min(...children)) + rowY(Math.max(...children))) / 2) : rowY(row)
    const words = wordsOf(name)
    const own = Math.min(
      cardW,
      Math.ceil(
        kit.number("{sizing.zoneService.slack}") *
          Math.max(
            tile,
            kit.labelSize(`**${words.name}**`, "body").w,
            words.does === "" ? 0 : kit.labelSize(words.does, "caption").w,
          ),
      ),
    )
    const x = columnX(column) - Math.round(own / 2)
    boxes.set(name, { x, y, w: own, h: cardH })
    const card = serviceCard(kit, {
      key: keyFor(name),
      words,
      state: "path",
      form: "compact",
      place: { box: { ...originBox(own, cardH), x, y }, sizing: { w: "fixed", h: "fixed" }, absolute: true },
      attach: "tile",
    })
    const [mark, text] = (card.children ?? []) as readonly TemplateNode[]
    const gap = serviceLook(kit, "compact").gap
    cards.push(
      drawBlock({
        ...mark!,
        props: { ...mark!.props, box: { ...originBox(tile, tile), x: x + (own - tile) / 2, y }, absolute: true },
      }),
      drawBlock({
        ...text!,
        props: {
          ...text!.props,
          box: { ...originBox(own, cardH - tile), x, y: y + tile },
          sizing: { w: "fixed", h: "hug" },
          absolute: true,
          layout: { mode: "column", gap: 0, padding: { t: gap, r: 0, b: 0, l: 0 }, align: "top-center" },
        },
      }),
    )
  }
  const tileOf = (name: string) => {
    const box = boxes.get(name)!
    return { x: box.x + (box.w - tile) / 2, y: box.y, w: tile, h: tile }
  }
  const out = new Map<string, number>()
  const marks: Child[] = []
  const lines = steps.map((step, index) => {
    const [from, to] = [step.from.trim(), step.to.trim()]
    const link = links.find((each) => each.from.trim() === from && each.to.trim() === to)
    const over = link?.over.trim() ?? ""
    const [a, b] = [tileOf(from), tileOf(to)]
    const upright = Math.abs(a.x - b.x) < 1
    const rising = upright && b.y < a.y
    const arrow = kit.part("arrow", {
      name: `${keyFor(from)} to ${keyFor(to)}`,
      from: upright && !rising ? `${keyFor(from)} words` : keyFor(from),
      to: rising ? `${keyFor(to)} words` : keyFor(to),
      direction: upright ? (rising ? "up" : "down") : "right",
      treatment: "path",
      emphasis: "emphasised",
    })
    const sending = steps.filter((each) => each.from.trim() === from)
    const rowOf = (name: string) => spots.get(name)!.row
    const sameRow = (each: Step) => rowOf(each.to.trim()) === rowOf(from) && !(from === root && sending.length > 1)
    const quarter = kit.number("{layout.zonePoster.badge.quarter}")
    const along =
      sameRow(step) || sending.length === 1
        ? fixedFacts.half
        : sending.some(sameRow)
          ? rowOf(to) < rowOf(from)
            ? quarter
            : 1 - quarter
          : quarter + (fixedFacts.half * sending.indexOf(step)) / (sending.length - 1)
    out.set(from, (out.get(from) ?? 0) + 1)
    if (upright) {
      const [y1, y2] = rising
        ? [a.y, boxes.get(to)!.y + boxes.get(to)!.h]
        : [boxes.get(from)!.y + boxes.get(from)!.h, b.y]
      const center = { x: a.x + a.w / 2, y: (y1 + y2) / 2 }
      marks.push(...stepMarks(kit, `${keyFor(from)} to ${keyFor(to)}`, index + 1, center, step.does.trim(), over, true))
      return routeLook(
        laneArrow(arrow, [], { from: fixedFacts.half, to: fixedFacts.half, labelAt: fixedFacts.half }),
        true,
      )
    }
    const startX = a.x + a.w
    const startY = a.y + along * a.h
    const endX = b.x
    const endY = b.y + b.h / 2
    const level = Math.abs(startY - endY) < 1
    const sent = boxes.get(from)!
    const channel = Math.round(
      Math.max(startX + kit.number("{space.300}"), sent.x + sent.w + kit.number("{space.150}")),
    )
    const first = level ? 0 : channel - startX
    const rise = Math.abs(endY - startY)
    const last = level ? endX - startX : endX - channel
    const total = first + rise + last
    const labelAt = (first + rise + last / 2) / total
    const said = Math.max(
      ...[`**${step.does.trim()}**`, over].map(
        (words) =>
          Math.ceil(kit.labelSize(words, "caption").w * kit.number("{sizing.zoneService.slack}")) +
          kit.number("{space.025}"),
      ),
    )
    const clear = kit.number("{space.150}")
    const center = {
      x: Math.max(
        (level && sending.length === 1 ? startX : channel) + said / 2 + clear,
        Math.min(endX - last / 2, boxes.get(to)!.x - said / 2 - clear),
      ),
      y: endY,
    }
    marks.push(...stepMarks(kit, `${keyFor(from)} to ${keyFor(to)}`, index + 1, center, step.does.trim(), over, false))
    return routeLook(
      laneArrow(arrow, level ? [] : [{ axis: "x", at: channel }], { from: along, to: fixedFacts.half, labelAt }),
      true,
    )
  })
  return drawBlock({
    type: "frame",
    name: "Steps",
    props: { box: originBox(width, height), sizing: { w: "fixed", h: "fixed" } },
    children: [...cards, ...lines, ...marks] as TemplateNode[],
  }) as TemplateNode & Child
}
