import { pastMost, filled, keysOf, text, whole, type Point } from "../../../tree/index.js"
import type { Child, LayoutFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { type Device, edgeFace, edgeHeight, edgeSubtitle, edgeTitle } from "./sample.js"
import { type Box, cellsFrame, gridCell, placed, roomOf } from "../../../families/services/index.js"
import { chartHeader, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { fixedFacts } from "../../../tree/index.js"
import {
  type Run,
  checkInput,
  checked,
  devices,
  emptyRuns,
  most,
  tallest,
  refuse,
  spanWords,
  spread,
} from "./rack-model.js"
import { leaderLines } from "./rack-leaders.js"
import { rowBox } from "../../../families/services/index.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const looks = {
  device: { fill: "sequential 4" },
  filler: { fill: "empty" },
} as const
type Look = keyof typeof looks | "reserved" | "empty"
type Item = Run & {
  readonly look: Look
  readonly name: string
  readonly words: string
  readonly key: string
  readonly label: string
}

function sizesOf(kit: Kit, height: number, room: number) {
  const inset = kit.number("{sizing.rack.inset}")
  const line = kit.labelSize("Ag", "caption").h
  const pitch = Math.max(
    kit.number("{sizing.rack.unit.least}"),
    Math.min(
      kit.number("{sizing.rack.unit.most}"),
      Math.floor((kit.number("{layout.region.body.h}") - 2 * inset) / height),
    ),
  )
  const steps = [1, kit.number("{sizing.rack.every.short}"), kit.number("{sizing.rack.every.long}")]
  const every = steps.find((step) => step * pitch >= line) ?? steps.at(-1)!
  const scaleW = kit.number("{sizing.rack.scale}")
  const tickW = kit.number("{sizing.rack.tick}")
  const gap = kit.number("{space.050}")
  const rail = scaleW + gap + tickW
  const leaderW = kit.number("{sizing.rack.leader}")
  const least = kit.number("{sizing.rack.face.least}")
  const fixed = kit.number("{sizing.rack.gutter}") + rail + 2 * inset + leaderW
  const roomy = room - kit.number("{sizing.rack.side}") - kit.number("{sizing.rack.callout}") - fixed >= least
  const sideW = kit.number(roomy ? "{sizing.rack.side}" : "{sizing.rack.side.narrow}")
  const calloutW = kit.number(roomy ? "{sizing.rack.callout}" : "{sizing.rack.callout.narrow}")
  const faceW = Math.max(least, Math.min(kit.number("{sizing.rack.face}"), room - sideW - calloutW - fixed))
  const right = rail + 2 * inset + faceW
  return {
    inset,
    line,
    pitch,
    every,
    scaleW,
    tickW,
    gap,
    apart: kit.number("{sizing.rack.gap}"),
    rail,
    faceW,
    right,
    calloutX: right + leaderW,
    calloutW,
    sideW,
    pad: kit.number("{sizing.rack.pad}"),
    weight: kit.number("{stroke.regular}"),
    leader: kit.number("{stroke.thin}"),
    margin: kit.number("{space.200}"),
    h: 2 * inset + height * pitch,
  }
}
type Sizes = ReturnType<typeof sizesOf>

const shortSpan = spanWords
const deviceWords = (item: Device) => `**${item.name.trim()}**\n${item.role.trim()}, ${spanWords(item)}`

function itemsOf(height: number, list: readonly Device[]): readonly Item[] {
  const keys = keysOf(list.map(({ name, role }) => (role.trim() === "" ? name.trim() : role.trim())))
  const mounted = list.map((item, at) => ({
    start: item.start,
    units: item.units,
    look: item.kind,
    name:
      item.kind === "device"
        ? `Device: ${keys[at]!}`
        : `${item.kind === "filler" ? "Filler" : "Reserved"}: ${spanWords(item)}`,
    words: item.kind === "device" ? deviceWords(item) : `${item.name.trim()}, ${spanWords(item)}`,
    key: keys[at]!,
    label: item.name.trim(),
  }))
  const empty = emptyRuns(height, list).map((run) => ({
    ...run,
    look: "empty" as const,
    name: `Empty: ${spanWords(run)}`,
    words: `**${String(run.units)}U empty**\n${shortSpan(run)}`,
    key: spanWords(run),
    label: "",
  }))
  return [...mounted, ...empty].sort((a, b) => b.start - a.start)
}

const boxOf = (item: Run, height: number, sizes: Sizes): Box => ({
  x: sizes.rail + sizes.inset,
  y: sizes.inset + (height - item.start - item.units + 1) * sizes.pitch,
  w: sizes.faceW,
  h: item.units * sizes.pitch,
})

const mountedBox = (item: Run, height: number, sizes: Sizes): Box => {
  const box = boxOf(item, height, sizes)
  return { ...box, y: box.y + sizes.apart / 2, h: box.h - sizes.apart }
}

function itemOf(item: Item, height: number, sizes: Sizes, inside: boolean, kit: Kit, lit: boolean): readonly Child[] {
  if (item.look === "empty")
    return inside
      ? [
          placed(
            kit,
            "label",
            {
              name: item.name,
              text: item.words,
              size: "body2",
              align: "center",
              alignV: "center",
              emphasis: "muted",
            },
            boxOf(item, height, sizes),
          ),
        ]
      : []
  const box = mountedBox(item, height, sizes)
  if (item.look === "reserved")
    return [
      gridCell(
        `Reserved: ${item.label}`,
        `**${String(item.units)}U reserved**\n${item.label}, ${shortSpan(item)}`,
        box,
        lit ? "focus" : "plain",
        {
          lead: "{size.32}",
        },
      ),
    ]
  return [gridCell(item.name, inside ? item.words : "", box, lit ? "focus" : item.look === "device" ? "ink" : "plain")]
}

function frameLines(height: number, sizes: Sizes, kit: Kit): readonly Child[] {
  const across: Point[] = [
    [0, fixedFacts.half],
    [1, fixedFacts.half],
  ]
  const down: Point[] = [
    [fixedFacts.half, 0],
    [fixedFacts.half, 1],
  ]
  const { weight, rail, right, h } = sizes
  const edge = (name: string, points: readonly Point[], box: Box) =>
    placed(kit, "line", { name, points, emphasis: "muted" }, box)
  const ticks = Array.from({ length: height + 1 }, (_, at): readonly (Point | null)[] => [
    [0, at / height],
    [1, at / height],
    null,
  ]).flat()
  return [
    edge("Rack rail: left", down, { x: rail - weight / 2, y: 0, w: weight, h }),
    edge("Rack rail: right", down, { x: right - weight / 2, y: 0, w: weight, h }),
    edge("Rack top", across, { x: rail, y: 0, w: right - rail, h: weight }),
    edge("Rack bottom", across, { x: rail, y: h - weight, w: right - rail, h: weight }),
    placed(
      kit,
      "line",
      { name: "Unit ticks", points: ticks.slice(0, -1), emphasis: "muted" },
      {
        x: sizes.scaleW + sizes.gap,
        y: sizes.inset,
        w: sizes.tickW,
        h: height * sizes.pitch,
      },
    ),
  ]
}

function scale(height: number, sizes: Sizes, kit: Kit): readonly Child[] {
  const numbered = Array.from({ length: height }, (_, at) => at + 1).filter(
    (unit) => unit % sizes.every === 0 || (unit === 1 && (sizes.every - 1) * sizes.pitch >= sizes.line),
  )
  return numbered.map((unit) => {
    const centre = sizes.inset + (height - unit) * sizes.pitch + sizes.pitch / 2
    return placed(
      kit,
      "label",
      { name: `Unit ${String(unit)}`, text: String(unit), size: "caption", align: "right", figures: "tabular" },
      { x: 0, y: centre - sizes.line / 2, w: sizes.scaleW, h: sizes.line },
    )
  })
}

function litOf(items: readonly Item[], focus: string): (item: Item) => boolean {
  const named = focus.trim().toLowerCase()
  if (named === "") return (item) => item.look === "reserved"
  if (named === "none") return () => false
  const said = (item: Item) => [item.label, item.key].map((each) => each.trim().toLowerCase())
  if (!items.some((item) => said(item).includes(named)))
    refuse(
      "focus",
      `light one mounted item by its role or name, such as ${items
        .filter(({ look }) => look !== "empty")
        .slice(0, 2)
        .map(({ key }) => `"${key}"`)
        .join(" or ")}, or none`,
    )
  return (item) => said(item).includes(named)
}

function drawing(height: number, list: readonly Device[], room: number, kit: Kit, focus: string) {
  const sizes = sizesOf(kit, height, room)
  const items = itemsOf(height, list)
  const lit = litOf(items, focus)
  const inside = (item: Item) =>
    kit.labelSize(item.words, "caption", sizes.faceW - 2 * sizes.pad).h +
      (item.look === "reserved" ? 2 * sizes.pad + sizes.apart + sizes.line : 0) <=
    item.units * sizes.pitch
  const unlabelled = items.find((item) => item.look === "reserved" && !inside(item))
  if (unlabelled !== undefined)
    refuse("devices", `reserve at least enough units to label ${spanWords(unlabelled)} in place, or leave them empty`)
  const called = items.filter((item) => item.look === "device" && !inside(item))
  pastMost("devices", called.length, most.callouts, {
    things: "devices named beside the rack",
    reads: "a slide",
    fix: "Split the elevation by unit range.",
  })
  const calloutH = Math.ceil(
    Math.max(0, ...called.map((item) => kit.labelSize(item.words, "caption", sizes.calloutW).h)),
  )
  const tops = spread(
    called.map((item) => boxOf(item, height, sizes).y + boxOf(item, height, sizes).h / 2),
    calloutH,
    kit.number("{sizing.rack.calloutGap}"),
    sizes.h,
  )
  const short = Math.max(0, ...tops.slice(1).map((top, at) => tops[at]! + calloutH - top))
  if (short > 0)
    refuse(
      "devices",
      `the ${String(called.length)} names beside the rack are ${String(Math.ceil(short))} px too close to read: shorten them, or split the elevation by unit range`,
    )
  const children: Child[] = [
    ...frameLines(height, sizes, kit),
    ...scale(height, sizes, kit),
    ...items.flatMap((item) => itemOf(item, height, sizes, inside(item), kit, lit(item))),
    ...called.map((item, at) =>
      placed(
        kit,
        "label",
        { name: `Callout: ${item.key}`, text: item.words, size: "caption", alignV: "center" },
        { x: sizes.calloutX, y: tops[at]!, w: sizes.calloutW, h: calloutH },
      ),
    ),
    ...leaderLines(
      kit,
      called.map((item, at) => {
        const box = boxOf(item, height, sizes)
        return { key: item.key, from: box.y + box.h / 2, to: tops[at]! + calloutH / 2 }
      }),
      {
        start: sizes.right + sizes.weight / 2,
        end: sizes.calloutX - sizes.margin / 2,
        margin: sizes.margin,
        weight: sizes.leader,
      },
    ),
  ]
  const w = called.length === 0 ? sizes.right : sizes.calloutX + sizes.calloutW
  return {
    frame: cellsFrame("Rack face", w, sizes.h, children),
    side: sizes.sideW,
    looks: new Set(items.filter((item) => item.look !== "empty" || !inside(item)).map(({ look }) => look)),
  }
}

const guidance = [
  "Use `layers` for stacked conceptual bands and `hpc-cluster` for compute roles.",
  `Name the face and its height in units (up to ${String(most.units)}U on a slide). Give every mounted item its name, role, start (its lowest unit) and units (its height), with kind device, filler or reserved; unlisted units are drawn empty. Devices too short to label are named in up to ${String(most.callouts)} callouts beside the rack. Write the model as the name, such as "Dell PowerEdge R760", and tell copies apart by role, such as "Server 01".`,
  "Write out UPS and similar terms in the subtitle. Draw each face of a rack as its own elevation.",
].join("\n\n")

export const rack = defineBlock({
  name: "rack",
  evidence: ["Nested, stacked or ranked levels"],
  family: "architecture-diagrams",
  layout: "grid",
  purpose: "Show where equipment mounts in one rack face, by start unit and height.",
  guidance,
  checkLines: true,
  checkInput,
  minimum: { w: "{sizing.rack.minimum.w}" },
  props: {
    title: text(edgeTitle, titleMeaning),
    subtitle: text(edgeSubtitle, subtitleMeaning),
    face: filled(edgeFace, "the rack face drawn, such as Front or Rear"),
    height: { ...whole(edgeHeight, tallest), type: whole(edgeHeight, most.units).type },
    devices,
    focus: text(
      "",
      "the mounted item to outline, by its role or name; empty outlines the reserved units, none outlines nothing",
    ),
  },
  variants: [],
  advice: "Split the elevation by unit range over two slides.",
  fitWidth: true,
  build: ({ title, subtitle, face, height, devices: list, focus }, kit, _form, width): LayoutFrame => {
    checked(height, face, list)
    const room = roomOf(kit, width, "{sizing.rack.minimum.w}")
    const { frame, side: sideW } = drawing(height, list, room, kit, focus)
    const fillers = list.filter(({ kind }) => kind === "filler").map(shortSpan)
    const side = [
      chartHeader({ title: title.trim(), subtitle: subtitle.trim() }, kit),
      kit.part("header", { name: "Rack face", text: `${face.trim()} face, ${String(height)}U`, size: "smaller" }),
      ...(fillers.length === 0
        ? []
        : [
            kit.part("label", {
              name: "Filler panels",
              text: `Filler panels at ${fillers.join(" and ")}`,
              size: "caption",
              emphasis: "muted",
            }),
          ]),
    ]
    return {
      type: "frame",
      name: "Rack",
      props: {
        box: rowBox(room, 0),
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "row", gap: kit.number("{sizing.rack.gutter}"), padding: flat, align: "center-center" },
      },
      children: [
        {
          type: "frame",
          name: "Side",
          props: {
            box: rowBox(sideW, 0),
            sizing: { w: "fixed", h: "hug" },
            layout: { mode: "column", gap: "{space.300}", padding: flat, align: "top-left" },
          },
          children: side,
        },
        frame,
      ],
    }
  },
})
