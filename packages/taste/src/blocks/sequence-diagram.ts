import { drawBlock } from "../block-tree.js"
import { propOf, readNodeId } from "@airdesign/doom"
import { filled, items, keysOf, names, text, counts } from "../block-props.js"
import type { LayoutFrame, LayoutProps } from "../block-tree.js"
import { messageKinds } from "../parts/arrow.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock, type Laid } from "./define-block.js"
import { flat, networkRules } from "./network.js"

const limit = counts({ participants: 5, messages: 10, headLines: 2, roomyMessages: 6, tracksPerActor: 2 })
const advice =
  "Show a smaller scenario or split into a second sequence with the same actor names. For static relations use architecture or dependency-map."
const { refuse, named } = networkRules("sequence-diagram", advice)
const external = "external"
const namesOfKinds = { call: "Synchronous call", signal: "Asynchronous message", reply: "Reply" }
const fill = { w: "fill", h: "fill" } as const

function point(name: string, cell: NonNullable<LayoutProps["cell"]>, at: "left" | "right"): LayoutFrame {
  return {
    type: "frame",
    name: `${name} placement`,
    props: {
      cell,
      sizing: fill,
      layout: { mode: "column", gap: 0, padding: flat, align: `top-${at}` },
    },
    children: [
      {
        type: "frame",
        name,
        props: {
          box: { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fixed", h: "fixed" },
        },
        children: [],
      },
    ],
  }
}

function keyOf(kit: Kit, kinds: ReadonlySet<(typeof messageKinds)[number]>) {
  return kit.part(
    "legend",
    {
      name: "Message key",
      sampleSize: "message",
      entries: messageKinds
        .filter((kind) => kinds.has(kind))
        .map((kind) => ({
          part: "arrow",
          words: namesOfKinds[kind],
          props: { message: kind },
        })),
    },
    { sizing: { w: "fill", h: "hug" } },
  )
}

function fit({ drawn, doom }: Laid) {
  const interaction = drawn.children[1]
  for (const node of interaction?.children ?? []) {
    const id = readNodeId(node.id)
    const name = id === undefined ? "" : (propOf(doom.nodes.get(id), "name") ?? "")
    if (name.startsWith("Participant: ") && (node.children[0]?.children[0]?.text?.lines.length ?? 0) > limit.headLines)
      refuse("participants", "give each participant a familiar role name that fits on two lines")
    if (name.startsWith("Message band: ") && (node.children[0]?.text?.lines.length ?? 0) > 1)
      refuse("messages", `shorten "${name.slice("Message band: ".length)}" to fit above its arrow`)
  }
}

function lifeline(name: string) {
  const weight = "{part.lifeline.weight}"
  return drawBlock({
    type: "shape",
    name,
    props: {
      geometry: { kind: "path", d: "M0.5 0L0.5 1" },
      box: { x: 0, y: 0, w: weight, h: "{part.lifeline.length}", rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "fill", minH: 0 },
      strokes: [{ kind: "solid", color: { var: "text2" } }],
      stroke: { weight, align: "center", dash: "dash" },
    },
  })
}

export const sequenceDiagram = defineBlock({
  name: "sequence-diagram",
  need: "explain",
  family: "architecture-diagrams",
  purpose: "Explain the messages exchanged in one scenario, in time order.",
  guidance:
    'List two to five participant names in left-to-right order. List up to ten messages in top-to-bottom order, each with from, to and a short label. Use kind "call" for a synchronous call (the default), "signal" for an asynchronous message, or "reply" for a return. For a lost or found message, use "external" as one endpoint and a participant as the other. Put known durations in the label. Show one path through the interaction and include replies only when supplied.',
  advice,
  layout: "graph",
  minimum: { w: "{sizing.sequenceDiagram.minimum.w}", h: "{sizing.sequenceDiagram.minimum.h}" },
  props: {
    heading: filled("The portal emails the receipt once payment clears"),
    subtitle: text("Online permit payment"),
    participants: names(
      ["Resident", "Portal", "Card service"],
      { min: 2, max: limit.participants },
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
      { min: 1, max: limit.messages },
      ["kind"],
      advice,
    ),
  },
  variants: [],
  fit,
  build: ({ heading, subtitle, participants, messages }, kit) => {
    const actors = named(
      "participants",
      participants.map((name, at) => ({ name, col: at * limit.tracksPerActor })),
    )
    if (actors.has(external))
      refuse("participants", 'use a local role name instead of the reserved endpoint "external"')
    const columns = participants.length * limit.tracksPerActor
    const labels = keysOf(messages.map(({ label }) => label))
    const kinds = new Set<(typeof messageKinds)[number]>()
    const laid = messages.flatMap(({ from, to, label, kind = "call" }, at) => {
      const start = actors.get(from.trim())
      const end = actors.get(to.trim())
      const outside = from.trim() === external ? "start" : to.trim() === external ? "end" : "none"
      if (start === undefined && outside !== "start")
        refuse("messages", `add "${from}" as a participant or use "external"`)
      if (end === undefined && outside !== "end") refuse("messages", `add "${to}" as a participant or use "external"`)
      if (start === end) refuse("messages", "give each message two different endpoints")
      if (!filled("").accepts(label)) refuse("messages", "give each message a short label on one line")
      const mode = messageKinds.find((name) => name === kind) ?? refuse("messages", "use kind call, signal or reply")
      kinds.add(mode)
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
        {
          type: "frame",
          name: `Message band: ${key}`,
          props: {
            cell: { row, col: labelCol, colSpan: edgeGap ? 1 : 2 },
            sizing: fill,
            layout: {
              mode: "column",
              gap: 0,
              padding: { ...flat, b: "{space.075}" },
              align: "bottom-left",
            },
          },
          children: [
            kit.part("label", { name: `Message label: ${key}`, text: label, size: "caption", align: "center" }),
          ],
        } satisfies LayoutFrame,
        endpoint(send, startX),
        endpoint(receive, endX),
        kit.part("arrow", {
          name: `Message: ${key}`,
          from: send,
          to: receive,
          direction: startX < endX ? "right" : "left",
          message: mode,
          external: outside,
        }),
      ]
    })
    const arrowBand =
      messages.length <= limit.roomyMessages
        ? "{sizing.sequenceDiagram.arrowBand}"
        : "{sizing.sequenceDiagram.compactArrowBand}"
    const rows = [
      "{part.node.participant.height}",
      "{sizing.sequenceDiagram.headGap}",
      ...messages.flatMap(() => ["{sizing.sequenceDiagram.labelBand}", arrowBand] as const),
      "{sizing.sequenceDiagram.tail}",
    ] as const
    return {
      type: "frame",
      name: "Sequence diagram",
      props: {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.sequenceDiagram.w}",
          h: "{layout.region.sequenceDiagram.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{space.100}", padding: flat, align: "top-left" },
      },
      children: [
        {
          type: "frame",
          name: "Sequence heading",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "column", gap: "{space.050}", padding: flat, align: "top-left" },
          },
          children: [
            kit.part("header", { name: "Heading", text: heading, size: "small" }),
            ...(subtitle.trim() === ""
              ? []
              : [kit.part("label", { name: "Subtitle", text: subtitle, size: "caption", emphasis: "muted" })]),
          ],
        },
        {
          type: "frame",
          name: "Interaction",
          props: {
            sizing: { w: "fill", h: "hug", maxW: "{layout.region.sequenceDiagram.w}" },
            layout: {
              mode: "grid",
              gap: 0,
              padding: { ...flat, l: "{space.150}", r: "{space.150}" },
              columns: Array.from({ length: columns }, () => ({ fr: 1 })),
              rows: rows.map(() => "hug"),
            },
          },
          children: [
            ...[...actors.values()].flatMap(({ col, name, key }): LayoutFrame[] => [
              {
                type: "frame",
                name: `Participant: ${key}`,
                props: {
                  cell: { row: 0, col, colSpan: 2 },
                  sizing: { w: "fill", h: "hug" },
                  layout: { mode: "column", gap: 0, padding: flat, align: "top-center" },
                },
                children: [
                  kit.part(
                    "node",
                    { name: `Lifeline: ${key} head`, text: name, size: "participant" },
                    {
                      sizing: { w: "fill", h: "fixed", maxW: "{sizing.sequenceDiagram.head}" },
                    },
                  ),
                ],
              },
              {
                type: "frame",
                name: `Lifeline placement: ${key}`,
                props: {
                  cell: { row: 1, col, colSpan: 2, rowSpan: rows.length - 1 },
                  sizing: fill,
                  layout: { mode: "row", gap: 0, padding: flat, align: "top-center" },
                },
                children: [lifeline(`Lifeline: ${key} stem`)],
              },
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
        },
        ...(kinds.size > 1 ? [keyOf(kit, kinds)] : []),
      ],
    }
  },
})
