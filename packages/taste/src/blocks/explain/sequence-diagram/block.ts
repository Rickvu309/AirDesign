import { pastMost, drawBlock, columnFrame, gridFrame, originBox, rowFrame, quote } from "../../../tree/index.js"
import { propOf, readNodeId } from "@airdesign/doom"
import { filled, items, keysOf, names, text, counts } from "../../../tree/index.js"
import type { LayoutFrame, LayoutProps } from "../../../tree/index.js"
import { messageKinds, textLayer } from "../../../parts/index.js"
import { defineBlock, type Laid } from "../../../families/kit/index.js"
import { flat, graphFills, networkRules, routeOf } from "../../../families/graphs/index.js"

const growth = { level: "{sizing.graphs.fill.level}", step: "{sizing.graphs.typeStep}" } as const

const limit = counts({
  participants: 5,
  messages: 10,
  headLines: 2,
  roomyMessages: 4,
  tracksPerActor: 2,
  bodyLabels: 4,
})
const advice =
  "Show a smaller scenario or split into a second sequence with the same actor names. For static relations use architecture or dependency-map."
const { refuse, named } = networkRules("sequence-diagram", advice)
const external = "external"
const fill = { w: "fill", h: "fill" } as const

function point(name: string, cell: NonNullable<LayoutProps["cell"]>, at: "left" | "right"): LayoutFrame {
  return columnFrame(`${name} placement`, { cell, sizing: fill, padding: flat, align: `top-${at}` }, [
    {
      type: "frame",
      name,
      props: {
        box: originBox(0, 0),
        sizing: { w: "fixed", h: "fixed" },
      },
      children: [],
    },
  ])
}

function fit({ drawn, doom }: Laid) {
  const interaction = drawn.children[1]
  for (const node of interaction?.children ?? []) {
    const id = readNodeId(node.id)
    const name = id === undefined ? "" : (propOf(doom.nodes.get(id), "name") ?? "")
    if (name.startsWith("Participant: ") && (node.children[0]?.children[0]?.text?.lines.length ?? 0) > limit.headLines)
      refuse("participants", "give each participant a familiar role name that fits on two lines")
    if (name.startsWith("Message band: ") && (node.children[0]?.text?.lines.length ?? 0) > 1)
      refuse("messages", `shorten ${quote(name.slice("Message band: ".length))} to fit above its arrow`)
  }
}

function lifeline(name: string) {
  const weight = "{part.lifeline.weight}"
  return drawBlock({
    type: "shape",
    name,
    props: {
      geometry: { kind: "path", d: "M0.5 0L0.5 1" },
      box: originBox(weight, "{part.lifeline.length}"),
      sizing: { w: "fixed", h: "fill", minH: 0 },
      strokes: [{ kind: "solid", color: { var: "text2" }, opacity: "{opacity.650}" }],
      stroke: { weight, align: "center", dash: "dash" },
    },
  })
}

function head(name: string, text: string) {
  return drawBlock({
    type: "frame",
    name,
    props: {
      fills: [{ kind: "solid", color: { var: "background2" } }],
      box: originBox(0, "{part.lifeline.alignedHead}"),
      sizing: { w: "fill", h: "fixed", maxW: "{sizing.sequenceDiagram.head}" },
      layout: { mode: "column", gap: 0, padding: flat, align: "center-center" },
    },
    children: [
      textLayer(
        { name: `${name} label`, text, align: "center", emphasis: "default" },
        { style: "heading", size: "{size.32}", inset: "{part.lifeline.alignedInset}" },
      ),
    ],
  })
}

export const sequenceDiagram = defineBlock({
  name: "sequence-diagram",
  evidence: ["Messages or one traced scenario in time order"],
  family: "architecture-diagrams",
  purpose: "Explain the messages exchanged in one scenario, in time order.",
  guidance:
    'List two to five participant names in left-to-right order. List up to ten messages in top-to-bottom order, each with from, to and a short label. Use kind "call" for a synchronous call (the default), "signal" for an asynchronous message, or "reply" for a return. For a lost or found message, use "external" as one endpoint and a participant as the other. Put known durations in the label. Show one path through the interaction and include replies only when supplied. Path names the messages to light; it defaults to the last two, and an empty path lights nothing.',
  advice,
  layout: "graph",
  minimum: { w: "{sizing.sequenceDiagram.minimum.w}", h: "{sizing.sequenceDiagram.minimum.h}" },
  props: {
    heading: filled("The portal emails the receipt once payment clears"),
    subtitle: text("Online permit payment"),
    participants: names(
      ["Resident", "Portal", "Card service"],
      { min: 2, max: limit.participants, deferMax: true },
      `different participant names. ${advice}`,
    ),
    messages: items(
      ["from", "to", "label"],
      [
        { from: "Resident", to: "Portal", label: "Pay permit fee", kind: "call" },
        { from: "Portal", to: "Card service", label: "Charge card", kind: "call" },
        { from: "Card service", to: "Portal", label: "Payment cleared", kind: "reply" },
        { from: "Portal", to: "Resident", label: "Email receipt", kind: "signal" },
      ],
      { min: 1, max: limit.messages, deferMax: true },
      ["kind"],
      advice,
    ),
    path: names(
      ["Payment cleared", "Email receipt"],
      { min: 0, max: limit.messages, deferMax: true },
      "message labels to light, or none",
    ),
  },
  savedDefaults: { path: [] },
  fill: (_, kit) =>
    graphFills(
      kit,
      ["{sizing.sequenceDiagram.arrowBand}", "{sizing.sequenceDiagram.labelBand}", "{sizing.sequenceDiagram.headGap}"],
      growth,
    ),
  variants: [],
  fit,
  build: ({ heading, subtitle, participants, messages, path }, kit) => {
    const told = { reads: "one sequence", fix: advice }
    pastMost("participants", participants.length, limit.participants, { things: "participants", ...told })
    pastMost("messages", messages.length, limit.messages, { things: "messages", ...told })
    const lit = new Set(
      routeOf(
        path,
        (label) => messages.some((message) => message.label.trim() === label),
        refuse,
        "message label",
        () => messages.slice(-2).map(({ label }) => label.trim()),
      ),
    )
    const actors = named(
      "participants",
      participants.map((name, at) => ({ name, col: at * limit.tracksPerActor })),
    )
    if (actors.has(external))
      refuse("participants", 'use a local role name instead of the reserved endpoint "external"')
    const columns = participants.length * limit.tracksPerActor
    const labels = keysOf(messages.map(({ label }) => label))
    const labelSize = participants.length <= limit.bodyLabels ? "body2" : "caption"
    const laid = messages.flatMap(({ from, to, label, kind = "call" }, at) => {
      const start = actors.get(from.trim())
      const end = actors.get(to.trim())
      const outside = from.trim() === external ? "start" : to.trim() === external ? "end" : "none"
      if (start === undefined && outside !== "start")
        refuse("messages", `add ${quote(from)} as a participant or use "external"`)
      if (end === undefined && outside !== "end")
        refuse("messages", `add ${quote(to)} as a participant or use "external"`)
      if (start === end) refuse("messages", "give each message two different endpoints")
      if (!filled("").accepts(label)) refuse("messages", "give each message a short label on one line")
      const mode = messageKinds.find((name) => name === kind) ?? refuse("messages", "use kind call, signal or reply")
      const local = start ?? end!
      const edge = local.col < columns / 2 ? 0 : columns
      const startX = start === undefined ? edge : start.col + 1
      const endX = end === undefined ? edge : end.col + 1
      const left = Math.min(startX, endX)
      const right = Math.max(startX, endX)
      const middleGap = left + limit.tracksPerActor * Math.floor((right - left - 1) / (2 * limit.tracksPerActor))
      const edgeGap = (left === 0 || right === columns) && right - left === 1
      const labelCol = edgeGap ? left : Math.max(1, middleGap - Number(middleGap % 2 === 0))
      const row = at * 2 + 2
      const key = labels[at]!
      const send = `Send: ${key}`
      const receive = `Receive: ${key}`
      const endpoint = (name: string, x: number) =>
        point(name, { row: row + 1, col: Math.min(x, columns - 1) }, x === columns ? "right" : "left")
      return [
        columnFrame(
          `Message band: ${key}`,
          {
            cell: { row, col: labelCol, colSpan: edgeGap ? 1 : 2 },
            sizing: fill,
            padding: { ...flat, b: "{space.075}" },
            align: "bottom-left",
          },
          [
            kit.part("label", {
              name: `Message label: ${key}`,
              text: label,
              size: labelSize,
              align: "center",
              emphasis: lit.has(label.trim()) ? "emphasised" : "default",
            }),
          ],
        ) satisfies LayoutFrame,
        endpoint(send, startX),
        endpoint(receive, endX),
        kit.part("arrow", {
          name: `Message: ${key}`,
          from: send,
          to: receive,
          direction: startX < endX ? "right" : "left",
          emphasis: lit.has(label.trim()) ? "emphasised" : "default",
          message: mode,
          external: outside,
        }),
      ]
    })
    const roomy = messages.length <= limit.roomyMessages
    const arrowBand = kit.number(
      roomy ? "{sizing.sequenceDiagram.arrowBand}" : "{sizing.sequenceDiagram.compactArrowBand}",
    )
    const labelBand = kit.number(
      labelSize === "body2" ? "{sizing.sequenceDiagram.labelBand}" : "{sizing.sequenceDiagram.compactLabelBand}",
    )
    const rows = [
      "{part.lifeline.alignedHead}",
      kit.number(roomy ? "{sizing.sequenceDiagram.headGap}" : "{sizing.sequenceDiagram.compactHeadGap}"),
      ...messages.flatMap(() => [labelBand, arrowBand] as const),
      "{sizing.sequenceDiagram.tail}",
    ] as const
    return columnFrame(
      "Sequence diagram",
      {
        box: originBox("{layout.region.sequenceDiagram.w}", "{layout.region.sequenceDiagram.h}"),
        sizing: { w: "fixed", h: "hug" },
        gap: "{space.100}",
        padding: flat,
      },
      [
        rowFrame(
          "Sequence heading",
          { sizing: { w: "fill", h: "hug" }, gap: "{space.300}", padding: flat, align: "bottom-left" },
          [
            kit.part("header", { name: "Heading", text: heading, size: "small" }),
            ...(subtitle.trim() === ""
              ? []
              : [
                  kit.part("label", {
                    name: "Subtitle",
                    text: subtitle,
                    size: "caption",
                    emphasis: "muted",
                    align: "right",
                  }),
                ]),
          ],
        ),
        gridFrame(
          "Interaction",
          {
            sizing: { w: "fill", h: "hug", maxW: "{layout.region.sequenceDiagram.w}" },
            padding: flat,
            columns: Array.from({ length: columns }, () => ({ fr: 1 })),
            rows: rows.map(() => "hug"),
          },
          [
            ...[...actors.values()].flatMap(({ col, name, key }): LayoutFrame[] => [
              columnFrame(
                `Participant: ${key}`,
                {
                  cell: { row: 0, col, colSpan: 2 },
                  sizing: { w: "fill", h: "hug" },
                  padding: flat,
                  align: "top-center",
                },
                [head(`Lifeline: ${key} head`, name)],
              ),
              rowFrame(
                `Lifeline placement: ${key}`,
                {
                  cell: { row: 1, col, colSpan: 2, rowSpan: rows.length - 1 },
                  sizing: fill,
                  padding: flat,
                  align: "top-center",
                },
                [lifeline(`Lifeline: ${key} stem`)],
              ),
            ]),
            ...rows.map((h, row): LayoutFrame => ({
              type: "frame",
              name: `Band ${String(row + 1)}`,
              props: {
                cell: { row, col: 0 },
                box: { x: 0, y: 0, w: 0, h, rotation: 0, flipH: false, flipV: false },
                sizing: { w: "fixed", h: "fixed" },
              },
              children: [],
            })),
            ...laid,
          ],
        ),
      ],
    )
  },
})
