import { filled, items, text, counts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import { defineBlock } from "./define-block.js"
import { flat, gridTrack, networkRules } from "./network.js"

const limits = counts({ wide: 6, standard: 4, words: 2 })
const advice =
  "Split the system context by audience. Use hub and spoke for unlabelled links or architecture to show internal parts."
const { refuse, named } = networkRules("system-context", advice)

const neighbourShare = "{layout.region.systemContext.neighbourShare}"
const tracks = counts({ edge: 4, outerChannel: 3 })
const slots = {
  top: { row: 0, col: 2, direction: "down", reverse: "up", port: "middle" },
  left: { row: 2, col: 0, direction: "right", reverse: "left", port: "middle" },
  right: { row: 2, col: tracks.edge, direction: "left", reverse: "right", port: "middle" },
  bottom: { row: tracks.edge, col: 2, direction: "up", reverse: "down", port: "middle" },
  topLeft: { row: 0, col: 0, direction: "down", reverse: "up", port: "first-third" },
  topRight: { row: 0, col: tracks.edge, direction: "down", reverse: "up", port: "last-third" },
  bottomLeft: { row: tracks.edge, col: 0, direction: "up", reverse: "down", port: "first-third" },
  bottomRight: { row: tracks.edge, col: tracks.edge, direction: "up", reverse: "down", port: "last-third" },
} as const

export const systemContext = defineBlock({
  name: "system-context",
  need: "explain",
  family: "architecture-diagrams",
  purpose: "Show a software system, its users and the external systems it interacts with.",
  guidance:
    'Give the system and each neighbour a short description. A neighbour has kind "person" or "system". Set direction to "in" for a link to the system in scope or "out" for a link from it. Write the interaction as a specific action that reads in that direction. Spell out unfamiliar abbreviations or explain them in the key.',
  advice,
  bodyWidthAdvice: { field: "neighbours", note: "Use up to four neighbours on a 4:3 slide. " + advice },
  layout: "graph",
  minimum: ({ neighbours }) => ({
    w:
      neighbours.length > limits.standard
        ? "{sizing.systemContext.minimum.wide.w}"
        : "{sizing.systemContext.minimum.w}",
    h: "{sizing.systemContext.minimum.h}",
  }),
  variants: [],
  props: {
    system: filled("Library Loans"),
    description: filled("Tracks book loans"),
    neighbours: items(
      ["name", "kind", "description", "direction", "interaction"],
      [
        {
          name: "Library member",
          kind: "person",
          description: "Borrows books",
          direction: "in",
          interaction: "Renews\nbooks in",
        },
        {
          name: "Library catalogue",
          kind: "system",
          description: "Lists books",
          direction: "out",
          interaction: "Queries stock in",
        },
        {
          name: "Email service",
          kind: "system",
          description: "Sends notices",
          direction: "out",
          interaction: "Sends due dates to",
        },
        {
          name: "Librarian",
          kind: "person",
          description: "Helps borrowers",
          direction: "in",
          interaction: "Records\nreturns in",
        },
      ],
      { min: 2, max: limits.wide },
      [],
      advice,
    ),
    abbreviations: text(""),
  },
  build: ({ system, description, neighbours, abbreviations }, kit) => {
    const all = named("neighbours", neighbours)
    const big = neighbours.length > limits.standard
    const channel = neighbours.length === 2 ? "{sizing.systemContext.pairChannel}" : "{sizing.systemContext.channel}"
    const positions = big
      ? [slots.left, slots.topLeft, slots.bottomLeft, slots.right, slots.topRight, slots.bottomRight]
      : neighbours.length === 2
        ? [slots.left, slots.right]
        : [slots.left, slots.top, slots.bottom, slots.right]
    const badgeSpace = (key: string) =>
      gridTrack(
        `Badge space: ${key}`,
        { row: 0, col: 0 },
        {
          w: 0,
          h: "{part.avatar.size.badge}",
        },
      )
    const cards: Child[] = []
    const arrows: Child[] = []
    for (const [at, neighbour] of [...all.values()].entries()) {
      const { name, kind, description, direction, interaction, key } = neighbour
      if (name === system.trim()) refuse("neighbours", "give every neighbour a name distinct from the system")
      if (kind !== "person" && kind !== "system") refuse("neighbours", `set the kind of "${name}" to person or system`)
      if (direction !== "in" && direction !== "out")
        refuse("neighbours", `set the direction for "${name}" to in or out`)
      if (!filled("").accepts(description)) refuse("neighbours", `give "${name}" a short description`)
      const label = interaction.trim()
      if (label.split(/\s+/).length < limits.words || /^uses[.!]?$/iu.test(label))
        refuse("neighbours", `state the intent of the relationship with "${name}" in a specific action`)
      const { row, col, direction: inward, reverse, port } = positions[at]!
      const place = `Place: ${key}`
      const body = kit.part(
        "node",
        {
          name: `Neighbour: ${key}`,
          text: name,
          type: kind === "person" ? "Person" : "Software System",
          does: description,
          size: "detail",
          inset: "compact",
          align: "center",
        },
        { sizing: { w: "fill", h: row === slots.left.row ? "fill" : "hug" } },
      )
      cards.push({
        type: "frame",
        name: place,
        props: {
          cell: { row, col },
          sizing: { w: "fill", h: "fill" },
          layout: {
            mode: "column",
            gap: 0,
            padding: col === slots.top.col ? { ...flat, l: "{space.150}", r: "{space.150}" } : flat,
            align: "center-center",
          },
        },
        children: [
          ...(kind === "person"
            ? [kit.part("avatar", { name: `Person icon: ${key}`, person: name, appearance: "person", size: "badge" })]
            : row === slots.left.row
              ? [badgeSpace(key)]
              : []),
          body,
        ],
      })
      const focus = "System in scope"
      arrows.push(
        kit.part("arrow", {
          name: `Interaction: ${key}`,
          from: direction === "in" ? body.name : focus,
          to: direction === "in" ? focus : body.name,
          direction: direction === "in" ? inward : reverse,
          departure: direction === "out" ? port : "middle",
          landing: direction === "in" ? port : "middle",
          ends: "touch",
          label,
        }),
      )
    }
    return {
      type: "frame",
      name: "System context",
      props: {
        box: {
          x: 0,
          y: 0,
          w: big ? "{layout.region.systemContext.wide}" : "{layout.region.systemContext.w}",
          h: "{layout.region.systemContext.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.related}", padding: flat, align: "top-left" },
      },
      children: [
        kit.part("header", { name: "Heading", text: `System Context diagram for ${system.trim()}`, size: "small" }),
        {
          type: "frame",
          name: "Context",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: {
              mode: "grid",
              gap: 0,
              padding: flat,
              columns: [
                { fr: neighbourShare },
                "hug",
                { fr: "{layout.region.systemContext.targetShare}" },
                "hug",
                { fr: neighbourShare },
              ],
              rows: ["hug", "hug", "hug", "hug", "hug"],
            },
          },
          children: [
            gridTrack("Left channel", { row: 2, col: 1 }, { w: channel, h: 0 }),
            gridTrack("Right channel", { row: 2, col: tracks.outerChannel }, { w: channel, h: 0 }),
            ...(neighbours.length <= 2
              ? []
              : [
                  gridTrack(
                    "Upper channel",
                    { row: 1, col: 2 },
                    { w: 0, h: big ? "{sizing.systemContext.wideRankGap}" : "{sizing.systemContext.rankGap}" },
                  ),
                ]),
            ...(neighbours.length <= 2
              ? []
              : [
                  gridTrack(
                    "Lower channel",
                    { row: tracks.outerChannel, col: 2 },
                    { w: 0, h: "{sizing.systemContext.rankGap}" },
                  ),
                ]),
            kit.part(
              "boundary",
              { name: "Focus card", outline: "contents" },
              {
                cell: { row: slots.left.row, col: slots.top.col },
                sizing: { w: "fill", h: "fill" },
                layout: { mode: "column", gap: 0, padding: flat, align: "top-center" },
                children: [
                  badgeSpace("Focus"),
                  kit.part(
                    "node",
                    {
                      name: "System in scope",
                      text: system,
                      type: "Software System",
                      does: description,
                      tone: "soft",
                      emphasis: "emphasised",
                      size: "detail",
                      inset: "compact",
                      align: "center",
                    },
                    { sizing: { w: "fill", h: "fill" } },
                  ),
                ],
              },
            ),
            ...cards,
            ...arrows,
          ],
        },
        kit.part("label", {
          name: "Key",
          text: "**Key**  ·  Tinted box: system in scope  ·  Plain box: external system\nPerson icon: person  ·  Arrow: direction of interaction",
          size: "caption",
        }),
        ...(abbreviations.trim()
          ? [kit.part("label", { name: "Abbreviations", text: abbreviations, size: "caption" })]
          : []),
      ],
    }
  },
})
