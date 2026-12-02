import { BlockPropertyError, filled, keysOf, text, counts } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import { niceTicks, type Ticks } from "../nice-ticks.js"
import { type Plotted, plotted } from "../plotted-property.js"
import type { Kit } from "../parts/define-part.js"
import { chartFrame, subtitleMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"
import { sourceProperty } from "./source-line.js"
import { measurePlot } from "./two-measures.js"

const rules = counts({ least: 4, most: 11, slots: 9 })
const flat = { t: 0, r: 0, b: 0, l: 0 }
type Known = readonly [name: string, x: number, y: number]
type Position = { readonly x: number; readonly y: number }

const known = (item: Plotted): item is Known => item[1] !== null && item[2] !== null

function positions(players: readonly Known[], keys: ReadonlyMap<string, string>) {
  const locations = new Map<string, Known[]>()
  for (const player of players) {
    const [, x, y] = player
    const at = JSON.stringify([x, y])
    const there = locations.get(at) ?? []
    there.push(player)
    locations.set(at, there)
  }
  return [...locations.values()].map((players, index) => {
    const [name, x, y] = players[0]!
    return { key: keys.get(name)!, x, y, players, number: index + 1 }
  })
}

const separation = (a: Position, b: Position) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))

function markers(groups: ReturnType<typeof positions>, xs: Ticks, ys: Ticks, focal: string, kit: Kit): Child[] {
  const width = xs.high - xs.low
  const height = ys.high - ys.low
  const anchors = groups.map(({ x, y }) => ({ x: (x - xs.low) / width, y: (y - ys.low) / height }))
  const steps = Array.from({ length: rules.slots }, (_, i) => i / (rules.slots - 1))
  const slots = steps.flatMap((x) => steps.map((y) => ({ x, y })))
  const clearance = kit.number("{layout.region.positioningMap.markerClearance}")
  const placed: Position[] = []
  const leaders: Child[] = []
  const dots: Child[] = []
  const labels: Child[] = []

  for (const [index, { key, x, y, players, number }] of groups.entries()) {
    const anchor = anchors[index]!
    const peers = anchors.filter((_, i) => i !== index)
    const free = (point: Position) => [...peers, ...placed].every((other) => separation(point, other) >= clearance)
    const label = free(anchor)
      ? anchor
      : (slots
          .filter((point) => free(point) && separation(point, anchor) >= clearance)
          .toSorted((a, b) => separation(a, anchor) - separation(b, anchor))[0] ?? anchor)
    placed.push(label)
    const emphasis = players.some(([player]) => player === focal) ? "emphasised" : "default"
    const mark = `Marker: ${key}`
    if (label !== anchor) {
      const point = `Point: ${key}`
      dots.push(
        kit.part("point", { name: point, tone: emphasis === "emphasised" ? "accent" : "ink" }, { plot: { x, y } }),
      )
      const dx = anchor.x - label.x
      const dy = anchor.y - label.y
      const toSite = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? "r" : "l") : dy > 0 ? "t" : "b"
      leaders.push(kit.part("leader-line", { name: `Leader: ${key}`, from: point, to: mark, toSite, emphasis }))
    }
    labels.push(
      kit.part(
        "marker-number",
        { name: mark, number, emphasis },
        { plot: { x: xs.low + label.x * width, y: ys.low + label.y * height } },
      ),
    )
  }
  return [...dots, ...labels, ...leaders]
}

export const positioningMap = defineBlock({
  name: "positioning-map",
  need: "compare",
  purpose: "Show where one offering sits among competitors on two attributes customers use to choose.",
  guidance:
    "Give 4 to 11 players from one market and name your offering in focal. Say in source how you measured the two attributes. Give null for a missing score. Players with both scores share an ID at the same position, and the key names everyone.",
  layout: "plot",
  minimum: { w: "{sizing.positioningMap.minimum.w}", h: "{sizing.positioningMap.minimum.h}" },
  props: {
    title: text("Lyriq pairs 303 miles of range with a 7-hour charge", titleMeaning),
    subtitle: text("Range (mi) vs. 240 V charge time (h) · 2025 U.S. electric SUVs", subtitleMeaning),
    across: filled("240 V charge time (hours)", "the attribute across, with its unit"),
    up: filled("EPA range (miles)", "the attribute up, with its unit"),
    source: sourceProperty,
    focal: filled("Cadillac Lyriq 19 kW", "the name of the focal offering"),
    items: {
      ...plotted(
        [
          ["Cadillac Lyriq 19 kW", 7, 303],
          ["Mini Countryman SE", 8, 204],
          ["Chevrolet Equinox EV", 9.5, 307],
          ["Toyota bZ4X", 11, 228],
          ["Tesla Model Y", 12, 311],
          ["Nissan Ariya", 14, 257],
        ],
        { min: 0, max: rules.most },
      ),
      type: "a list of up to 11 [name, x, y] players with different names. Use null for an unknown score. Use head to head for two players, a comparison for three, and a table or separate maps for more than eleven",
    },
  },
  variants: [],
  build: ({ title, subtitle, across, up, source, focal, items }, kit) => {
    if (items.length < rules.least)
      throw new BlockPropertyError(
        "items",
        "Use head to head for two players or a comparison for three. A positioning map needs four players.",
      )
    const plotted = items.filter(known)
    if (!items.some(([name]) => name === focal))
      throw new BlockPropertyError("focal", "Name a player from items as the focal offering.")
    if (plotted.length === 0)
      throw new BlockPropertyError(
        "items",
        "Give both scores for at least one player, or list their available scores in a comparison.",
      )
    const xs = niceTicks(plotted.map(([, x]) => x))
    const ys = niceTicks(plotted.map(([, , y]) => y))
    const names = items.map(([name]) => name)
    const layerNames = keysOf(names)
    const keys = new Map(names.map((name, i) => [name, layerNames[i]!]))
    const groups = positions(plotted, keys)
    const numbers = new Map(groups.flatMap(({ players, number }) => players.map(([name]) => [name, number] as const)))
    const unplotted = items.filter((item) => !known(item)).map(([name]) => name)
    const plot = measurePlot(xs, ys, [
      kit.part("value-axis", {
        name: "Range",
        side: "left",
        ticks: ys.at.map((at, i) => ({ at, text: ys.printed[i] ?? null, gridline: i > 0 })),
        baseline: "default",
        emphasis: "muted",
      }),
      kit.part("value-axis", {
        name: "Charge time",
        side: "bottom",
        ticks: xs.at.map((at, i) => ({ at, text: xs.printed[i] ?? null })),
        baseline: "default",
        emphasis: "muted",
      }),
      ...markers(groups, xs, ys, focal, kit),
    ])
    const axes: LayoutFrame = {
      type: "frame",
      name: "Map axes",
      props: {
        sizing: { w: "fill", h: "fill" },
        layout: { mode: "column", gap: "{gap.related}", padding: flat, align: "top-left" },
      },
      children: [
        kit.part("label", { name: "Up title", text: up, size: "caption", emphasis: "muted" }),
        plot,
        kit.part("label", { name: "Across title", text: across, size: "caption", align: "right", emphasis: "muted" }),
      ],
    }
    return chartFrame(
      "Positioning map",
      "{layout.region.positioningMap.w}",
      { title, subtitle, source },
      {
        type: "frame",
        name: "Map and player key",
        props: {
          sizing: { w: "fill", h: "fill" },
          layout: { mode: "row", gap: "{gap.group}", padding: flat, align: "top-left" },
        },
        children: [
          axes,
          {
            type: "frame",
            name: "Player key",
            props: {
              box: {
                x: 0,
                y: 0,
                w: "{layout.region.positioningMap.key.w}",
                h: 0,
                rotation: 0,
                flipH: false,
                flipV: false,
              },
              sizing: { w: "fixed", h: "hug" },
              layout: { mode: "column", gap: "{space.050}", padding: flat, align: "top-left" },
            },
            children: [
              kit.part("label", { name: "Key heading", text: "**Offerings**", size: "caption" }),
              ...items.flatMap(([name]) => {
                const number = numbers.get(name)
                if (number === undefined) return []
                const line = `${String(number)}  ${name}`
                return [
                  kit.part("label", {
                    name: `Player: ${keys.get(name)!}`,
                    text: name === focal ? `**${line}**` : line,
                    size: "caption",
                  }),
                ]
              }),
              ...(unplotted.length === 0
                ? []
                : [
                    kit.part("label", {
                      name: "Unplotted",
                      text: `Unplotted: ${unplotted.join(", ")}${unplotted.includes(focal) ? ` (focal: ${focal})` : ""}`,
                      size: "caption",
                      emphasis: "muted",
                    }),
                  ]),
            ],
          },
        ],
      },
      kit,
    )
  },
  advice: "Use a comparison for a small set or split the map by market segment.",
})
