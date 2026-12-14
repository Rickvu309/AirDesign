import { type Child, type LayoutFrame, type Place, columnFrame, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { eventOf } from "../../../tree/index.js"
import { processProps, readProcess, type Process, type ProcessStep } from "./bpmn-collaboration.js"
import { defineBlock } from "../../../families/kit/index.js"
import { flat, graphFills, networkRules, routeOf } from "../../../families/graphs/index.js"

const growth = { level: "{sizing.graphs.fill.level}", step: "{sizing.graphs.typeStep}" } as const

const split =
  "Split the diagram at a hand-off or use a black-box pool for a participant whose steps are outside the story."
const { refuse } = networkRules("bpmn-process", split)
const least = { w: "{sizing.bpmnProcess.minimum.w}", h: "{sizing.bpmnProcess.minimum.h}" } as const
const widest = "{sizing.bpmnProcess.width}"

const fixed = { w: "fixed", h: "fixed" } as const
const hug = { w: "fixed", h: "hug" } as const
const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const at = (x: number, y: number, w: number, h: number): Place => ({ box: box(x, y, w, h), sizing: fixed })
const nodeLayer = (key: string) => `Step: ${key}`
const poolLayer = (key: string) => `Pool: ${key}`

const columnSizes = {
  full: {
    mark: "{sizing.bpmnProcess.markWidth}",
    task: "{sizing.bpmnProcess.taskWidth}",
    gap: "{sizing.bpmnProcess.taskGap}",
  },
  compact: {
    mark: "{sizing.bpmnProcess.compact.markWidth}",
    task: "{sizing.bpmnProcess.compact.taskWidth}",
    gap: "{sizing.bpmnProcess.compact.taskGap}",
  },
} as const

function widths(kit: Kit, process: Process, form: string) {
  const sizes = columnSizes[form === "compact" ? "compact" : "full"]
  const markWidth = kit.number(sizes.mark)
  const taskWidth = kit.number(sizes.task)
  const gap = kit.number(sizes.gap)
  const inset = kit.number("{sizing.bpmnProcess.poolInset}")
  const band = kit.number("{part.bpmn-pool.band}")
  const spans = Array.from({ length: process.columns }, (_, column) =>
    [...process.nodes.values()].some((node) => node.column === column && node.kind === "task") ? taskWidth : markWidth,
  )
  const width = band + 2 * inset + spans.reduce((sum, span) => sum + span, 0) + (spans.length - 1) * gap
  return { spans, width, inset, gap, band }
}

function words(kit: Kit, value: string, width: number, style: "caption" | "body2" = "body2") {
  if (kit.labelSize(value, style).w <= width || value.includes("\n")) return value
  const words = value.split(/\s+/u)
  const lines = words
    .slice(1)
    .map((_, index) => [words.slice(0, index + 1).join(" "), words.slice(index + 1).join(" ")])
  return lines.find((line) => line.every((part) => kit.labelSize(part, style).w <= width))?.join("\n") ?? value
}

export const bpmnProcess = defineBlock({
  name: "bpmn-process",
  evidence: ["Roles and handoffs in a workflow or experience"],
  family: "architecture-diagrams",
  checkLines: true,
  layout: "graph",
  purpose: "Show BPMN gateways, events and messages between separate participant pools.",
  guidance:
    "Order two or three pools top to bottom. List named nodes with a pool, a kind and a column (text from 1 to 7); row defaults to 1, or use 2 for a branch. Kinds: task, start, timer start, message start, timer (intermediate catch), message catch, message throw, end, message end, exclusive, parallel. Use a gateway and either an intermediate event or a parallel gateway. Optional node labels replace names in the drawing. Sequence flows go to the right within a pool. Label each message and connect adjacent pools in the same column. Use the pool name as a message endpoint for a participant shown as a black box. Path names the nodes of the sequence to light, in order; it defaults to the first flow, and an empty path lights nothing.",
  minimum: (input, form, kit) => {
    const width = widths(kit, readProcess(input), form).width
    const floor = form === "full" ? widest : least.w
    return width <= kit.number(floor) ? { ...least, w: floor } : { ...least, w: width }
  },
  props: processProps,
  savedDefaults: { path: [] },
  fill: ({ nodes }, kit) =>
    nodes.some(({ name, label = name }) =>
      label.split(/\s/u).some((word) => word.length > kit.number("{sizing.bpmnProcess.fillWord}")),
    )
      ? []
      : graphFills(
          kit,
          ["{sizing.bpmnProcess.rowHeight}", "{sizing.bpmnProcess.rowGap}", "{sizing.bpmnProcess.corridor}"],
          growth,
        ),
  forms: ["full", "compact"],
  variants: [],
  advice: split,
  build: (input, kit, form) => {
    const process = readProcess(input)
    const route = routeOf(
      input.path,
      (name) => [...process.nodes.values()].some((node) => node.name.trim() === name),
      refuse,
      "node",
      () => (input.flows[0] === undefined ? [] : [input.flows[0].from.trim(), input.flows[0].to.trim()]),
    )
    const litPairs = new Set(route.slice(1).map((name, at) => `${route[at]!}\n${name}`))
    const on = (node: ProcessStep) => route.includes(node.name.trim())
    const { spans, width: contentWidth, inset, gap, band } = widths(kit, process, form)
    const fullWidth = form === "full" ? kit.number(widest) : undefined
    const width = Math.max(contentWidth, fullWidth ?? kit.number(least.w))
    const compact = form === "compact"
    const rowHeight = kit.number(compact ? "{sizing.bpmnProcess.compact.rowHeight}" : "{sizing.bpmnProcess.rowHeight}")
    const rowGap = kit.number(compact ? "{sizing.bpmnProcess.compact.rowGap}" : "{sizing.bpmnProcess.rowGap}")
    const bottom = compact ? kit.number("{sizing.bpmnProcess.compact.bottomInset}") : inset
    const blackBox = kit.number("{sizing.bpmnProcess.blackBox}")
    const corridor = kit.number(compact ? "{sizing.bpmnProcess.compact.corridor}" : "{sizing.bpmnProcess.corridor}")
    const labelGap = kit.number(compact ? "{sizing.bpmnProcess.compact.labelGap}" : "{sizing.bpmnProcess.labelGap}")
    const labelGutter = kit.number("{sizing.bpmnProcess.labelGutter}")
    const messageWidth = kit.number("{sizing.bpmnProcess.messageWidth}")
    const messageGap = kit.number("{sizing.bpmnProcess.messageGap}")
    const transfers = process.messages.map((message) => {
      const phrased = words(kit, message.label, messageWidth, "caption")
      const corridorIndex = Math.min(message.from.index, message.to.index)
      const widest = Math.max(...phrased.split("\n").map((line) => kit.labelSize(line, "caption").w))
      const labelWidth = Math.min(messageWidth, Math.ceil(widest) + labelGutter)
      const labelHeight = kit.labelSize(phrased, "caption", messageWidth).h
      return { ...message, phrased, corridorIndex, labelWidth, labelHeight }
    })
    const corridors = process.pools
      .slice(1)
      .map((_, index) =>
        Math.max(
          corridor,
          ...transfers
            .filter((message) => message.corridorIndex === index)
            .map(({ labelHeight }) => labelHeight + 2 * labelGap),
        ),
      )
    const eventSize = kit.number("{part.bpmn-symbol.event}")
    const gatewaySize = kit.number("{part.bpmn-symbol.gateway}")
    const taskPadding = kit.number("{part.bpmn-symbol.padding}")
    const ring = kit.number("{part.bpmn-symbol.ring}")
    const even = (width - contentWidth) / spans.length
    let x = band + inset
    const tracks = spans.map((w) => {
      const span = { center: x + (w + even) / 2, width: w + even }
      x += w + even + gap
      return span
    })
    const rowY = (row: number) => inset + row * (rowHeight + rowGap)
    let y = 0
    const pools = process.pools.map((pool, index) => {
      const h = pool.rows === 0 ? blackBox : rowY(pool.rows - 1) + rowHeight + bottom
      const placed = { ...pool, h, y, ports: [] as Child[] }
      y += h + (corridors[index] ?? 0)
      return placed
    })
    const height = y
    const position = (node: ProcessStep) => {
      const track = tracks[node.column]!
      const h = node.kind === "task" ? rowHeight : eventOf(node.kind) === undefined ? gatewaySize : eventSize
      const w = node.kind === "task" ? track.width : h
      return box(track.center - w / 2, rowY(node.row) + (rowHeight - h) / 2, w, h)
    }

    const taken = transfers.map(({ corridorIndex, column }) => {
      const { center } = tracks[column]!
      return { corridorIndex, from: center, to: center }
    })
    const side = ({ corridorIndex, column, labelWidth }: (typeof transfers)[number]) => {
      const { center } = tracks[column]!
      const spans = [
        { toRight: true, from: center + messageGap, to: center + messageGap + labelWidth },
        { toRight: false, from: center - messageGap - labelWidth, to: center - messageGap },
      ]
      const free = spans.find(
        (span) =>
          span.from >= band &&
          span.to <= width - inset &&
          taken.every(
            (other) =>
              other.corridorIndex !== corridorIndex ||
              other.to + messageGap <= span.from ||
              other.from - messageGap >= span.to,
          ),
      )
      const chosen = free ?? spans[0]!
      taken.push({ corridorIndex, ...chosen })
      return chosen
    }
    const messages = transfers.flatMap((transfer) => {
      const { from, to, phrased, labelWidth, labelHeight, corridorIndex, index, column, down } = transfer
      const origin = pools[from.index]!
      const target = pools[to.index]!
      const { center } = tracks[column]!
      const atSource = from.node && position(from.node)
      const sourceEdge = atSource === undefined ? (down ? origin.h : 0) : atSource.y + (down ? atSource.h : 0)
      const name = `Message: ${String(index + 1)}`
      const source = `${name} source`
      origin.ports.push(
        kit.part(
          "bpmn-symbol",
          { name: source, kind: "message source" },
          { ...at(center - ring / 2, sourceEdge + (down ? 0 : -ring), ring, ring), absolute: true },
        ),
      )
      const end = to.node === undefined ? `${name} pool edge` : nodeLayer(to.node.key)
      if (to.node === undefined)
        target.ports.push({
          type: "frame",
          name: end,
          props: { ...at(center, down ? 0 : target.h, 0, 0), absolute: true },
          children: [],
        })
      const upper = down ? origin : target
      const { toRight, from: labelX } = side(transfer)
      const labelY = upper.y + upper.h + ((corridors[corridorIndex] ?? corridor) - labelHeight) / 2
      return [
        kit.part("arrow", { name, from: source, to: end, direction: down ? "down" : "up", message: "reply" }),
        kit.part(
          "label",
          { name: `${name} label`, text: phrased, size: "caption", align: toRight ? "left" : "right" },
          at(labelX, labelY, labelWidth, labelHeight),
        ),
      ]
    })

    const poolLayers = pools.map((pool) => {
      const steps = pool.steps.flatMap((node) => {
        const placed = position(node)
        const track = tracks[node.column]!
        const name = nodeLayer(node.key)
        const task = node.kind === "task"
        const edge = node.column === 0 || node.column === tracks.length - 1
        const labelWidth = task
          ? placed.w - 2 * taskPadding
          : track.width + 2 * (edge ? Math.min(inset, gap - labelGap) : gap - labelGap)
        const roomy = (width: number) =>
          node.label
            .split(/\s+/u)
            .every(
              (word) =>
                kit.labelSize(`**${word}**`, "body2").w <= width - kit.number("{sizing.bpmnProcess.labelGutter}"),
            )
        const style =
          compact ||
          kit.number("{sizing.bpmnProcess.bodyLabels}") === 0 ||
          !roomy(task ? placed.w - 2 * taskPadding : track.width + 2 * labelGutter)
            ? "caption"
            : "body2"
        const room = labelWidth
        const phrased = words(kit, node.label, room, style)
        const symbol = kit.part(
          "bpmn-symbol",
          {
            name,
            kind: node.kind,
            text: task ? phrased : "",
            density: style === "caption" ? "compact" : "regular",
            emphasis: on(node) && (task || eventOf(node.kind)?.stage !== "start") ? "emphasised" : "default",
          },
          { box: placed, sizing: fixed, absolute: true },
        )
        if (task || node.label === "") return [symbol]
        const above =
          process.messages.some((message) => (message.down ? message.from.node : message.to.node) === node) ||
          process.flows.some(
            ({ from, to }) => (from === node && to.row > node.row) || (to === node && from.row > node.row),
          )
        const gateway = eventOf(node.kind) === undefined
        const h = kit.labelSize(gateway ? `**${phrased}**` : phrased, style, room).h
        return [
          symbol,
          kit.part(
            "label",
            {
              name: `${name} label`,
              text: phrased,
              size: style === "caption" ? "caption" : gateway ? "subheading" : "body2",
              align: "center",
            },
            {
              absolute: true,
              ...at(track.center - room / 2, above ? placed.y - labelGap - h : placed.y + placed.h + labelGap, room, h),
            },
          ),
        ]
      })
      const flows = process.flows
        .filter(({ from }) => from.pool.name === pool.name)
        .flatMap(({ from, to, name, label }) => {
          const words = label?.trim() ?? ""
          const turn = to.row !== from.row
          const lit = litPairs.has(`${from.name.trim()}\n${to.name.trim()}`)
          const branch = from.kind !== "task" && eventOf(from.kind) === undefined
          const arrow = kit.part("arrow", {
            name: `Sequence: ${name}`,
            from: nodeLayer(from.key),
            to: nodeLayer(to.key),
            direction: to.row > from.row ? "down-right" : to.row < from.row ? "right-up" : "right",
            emphasis: lit ? "emphasised" : "default",
            label: turn || branch ? "" : lit && words !== "" ? `**${words}**` : words,
          })
          if (words === "" || (!turn && !branch)) return [arrow]
          if (!turn) {
            const start = position(from)
            const end = position(to)
            const room = end.x - (start.x + start.w) - 2 * labelGap
            const phrased = lit ? `**${words}**` : words
            const h = kit.labelSize(phrased, "caption", room).h
            return [
              arrow,
              kit.part(
                "label",
                { name: `Sequence: ${name} label`, text: phrased, size: "caption", align: "center" },
                { absolute: true, ...at(start.x + start.w + labelGap, start.y + start.h / 2 - labelGap - h, room, h) },
              ),
            ]
          }
          const corner = to.row > from.row ? from : to
          const placed = position(corner)
          const track = tracks[corner.column]!
          const room = track.width / 2 + gap - 2 * labelGap
          const h = kit.labelSize(words, "caption", room).h
          return [
            arrow,
            kit.part(
              "label",
              { name: `Sequence: ${name} label`, text: words, size: "caption", align: "left" },
              { absolute: true, ...at(track.center + labelGap, placed.y + placed.h + labelGap, room, h) },
            ),
          ]
        })
      return kit.part(
        "bpmn-pool",
        { name: poolLayer(pool.key), participant: pool.name },
        {
          ...at(0, pool.y, width, pool.h),
          children: [...steps, ...flows, ...pool.ports],
        },
      )
    })

    const diagram: LayoutFrame = {
      type: "frame",
      name: "Collaboration",
      props: { ...at(0, 0, width, height), layout: { mode: "none" } },
      children: [...poolLayers, ...messages],
    }
    return columnFrame(
      "BPMN process",
      {
        box: { ...box(0, 0, width, 0), w: width === fullWidth ? widest : width, h: least.h },
        sizing: hug,
        gap: kit.number(compact ? "{sizing.bpmnProcess.compact.blockGap}" : "{sizing.bpmnProcess.blockGap}"),
        padding: flat,
        align: "top-center",
      },
      [
        litPairs.size === 0
          ? kit.part(
              "header",
              { name: "Heading", text: input.heading.trim(), size: "small" },
              { box: box(0, 0, width, 0), sizing: hug },
            )
          : rowFrame(
              "Heading row",
              { box: box(0, 0, width, 0), sizing: { w: "fixed", h: "hug" }, align: "bottom-left" },
              [
                kit.part(
                  "header",
                  { name: "Heading", text: input.heading.trim(), size: "small" },
                  { sizing: { w: "fill", h: "hug" } },
                ),
                kit.part(
                  "legend",
                  {
                    name: "Key",
                    entries: [
                      {
                        part: "arrow",
                        props: { emphasis: "emphasised" },
                        words: "Highlighted path",
                      },
                    ],
                    sampleSize: "diagram",
                  },
                  { sizing: { w: "hug", h: "hug" } },
                ),
              ],
            ),
        diagram,
      ],
    )
  },
})
