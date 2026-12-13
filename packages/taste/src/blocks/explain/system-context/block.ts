import { choice, filled, items, text, counts, quote } from "../../../tree/index.js"
import { type Child, columnFrame, gridFrame, originBox } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { flat, gridTrack, networkRules } from "../../../families/graphs/index.js"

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
  evidence: ["A system and the people or systems outside it"],
  family: "architecture-diagrams",
  purpose: "Show a software system, its users and the external systems it interacts with.",
  guidance:
    'Give the system and each neighbour a short description. A neighbour has kind "person" or "system". Set direction to "in" for a link to the system in scope or "out" for a link from it. On a wide slide with three or four neighbours, set icon on the system and neighbours to their icon names. Write the interaction as a specific action that reads in that direction. Spell out unfamiliar abbreviations or explain them in the key.',
  advice,
  bodyWidthAdvice: { field: "neighbours", note: "Use up to four neighbours on a 4:3 slide. " + advice },
  layout: "graph",
  fitWidth: true,
  minimum: ({ neighbours }) => ({
    w:
      neighbours.length > limits.standard
        ? "{sizing.systemContext.minimum.wide.w}"
        : "{sizing.systemContext.minimum.w}",
    h: "{sizing.systemContext.minimum.h}",
  }),
  variants: [],
  savedDefaults: { notation: "classic" },
  props: {
    notation: choice(["visual", "classic"], "visual"),
    system: filled("Library Loans"),
    description: filled("Tracks book loans"),
    icon: text(""),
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
          icon: "library",
          kind: "system",
          description: "Lists books",
          direction: "out",
          interaction: "Queries stock in",
        },
        {
          name: "Email service",
          icon: "mail",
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
      ["icon"],
      advice,
    ),
    abbreviations: text(""),
  },
  build: ({ notation, system, icon, description, neighbours, abbreviations }, kit, _form, width) => {
    const visual = notation === "visual"
    const systemType = visual ? "Software system" : "Software System"
    const all = named("neighbours", neighbours)
    const big = neighbours.length > limits.standard
    const pair = neighbours.length === 2
    const spread = !big && !pair
    const naturalWidth = big
      ? "{layout.region.systemContext.wide}"
      : spread
        ? "{layout.region.systemContext.spread}"
        : "{layout.region.systemContext.w}"
    const preferredWidth = kit.number(naturalWidth)
    const extraWidth = spread
      ? Math.max(0, Math.min(width ?? preferredWidth, preferredWidth) - kit.number("{layout.region.systemContext.w}"))
      : 0
    const channel =
      kit.number(pair ? "{sizing.systemContext.pairChannel}" : "{sizing.systemContext.channel}") + extraWidth / 2
    const symbols = visual && extraWidth > 0
    const labelRoom = channel - kit.number("{gap.group}")
    const positions = big
      ? [slots.left, slots.topLeft, slots.bottomLeft, slots.right, slots.topRight, slots.bottomRight]
      : pair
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
      if (kind !== "person" && kind !== "system")
        refuse("neighbours", `set the kind of ${quote(name)} to person or system`)
      if (direction !== "in" && direction !== "out")
        refuse("neighbours", `set the direction for ${quote(name)} to in or out`)
      if (!filled("").accepts(description)) refuse("neighbours", `give ${quote(name)} a short description`)
      const label = interaction.trim()
      if (label.split(/\s+/).length < limits.words || /^uses[.!]?$/iu.test(label))
        refuse("neighbours", `state the intent of the relationship with ${quote(name)} in a specific action`)
      const { row, col, direction: inward, reverse, port } = positions[at]!
      const place = `Place: ${key}`
      const body = kit.part(
        "node",
        {
          name: `Neighbour: ${key}`,
          text: name,
          type: kind === "person" ? "Person" : systemType,
          detail: visual ? "service" : "description",
          icon:
            symbols || (visual && kind === "person")
              ? neighbour.icon?.trim() || (kind === "person" ? "user-round" : "app-window")
              : "",
          does: description,
          size: "detail",
          inset: "compact",
          align: symbols || (visual && kind === "person") ? "left" : "center",
        },
        { sizing: { w: "fill", h: !visual && row === slots.left.row ? "fill" : "hug" } },
      )
      cards.push(
        columnFrame(
          place,
          {
            cell: { row, col },
            sizing: { w: "fill", h: "fill" },
            padding: col === slots.top.col ? { ...flat, l: "{space.150}", r: "{space.150}" } : flat,
            align: "center-center",
          },
          visual
            ? [body]
            : [
                ...(kind === "person"
                  ? [
                      kit.part("avatar", {
                        name: `Person icon: ${key}`,
                        person: name,
                        appearance: "person",
                        size: "badge",
                      }),
                    ]
                  : row === slots.left.row
                    ? [badgeSpace(key)]
                    : []),
                body,
              ],
        ),
      )
      const focus = "System in scope"
      const singleLine = label.replaceAll(/(?:(?<!\s)\s+)?\n\s*/g, " ")
      const fitsOnOneLine =
        extraWidth > 0 && row === slots.left.row && kit.labelSize(singleLine, "caption").w <= labelRoom
      arrows.push(
        kit.part("arrow", {
          name: `Interaction: ${key}`,
          from: direction === "in" ? body.name : focus,
          to: direction === "in" ? focus : body.name,
          direction: direction === "in" ? inward : reverse,
          departure: direction === "out" ? port : "middle",
          landing: direction === "in" ? port : "middle",
          ends: "touch",
          label: fitsOnOneLine ? singleLine : label,
        }),
      )
    }
    return columnFrame(
      "System context",
      {
        box: originBox(naturalWidth, "{layout.region.systemContext.h}"),
        sizing: { w: "fixed", h: "hug" },
        gap: "{gap.related}",
        padding: flat,
      },
      [
        kit.part("header", {
          name: "Heading",
          text: visual ? `${system.trim()} system context` : `System Context diagram for ${system.trim()}`,
          size: "small",
        }),
        gridFrame(
          "Context",
          {
            sizing: { w: "fill", h: "hug" },
            padding: flat,
            columns: [
              { fr: neighbourShare },
              { px: channel },
              { fr: "{layout.region.systemContext.targetShare}" },
              { px: channel },
              { fr: neighbourShare },
            ],
            rows: ["hug", "hug", "hug", "hug", "hug"],
          },
          [
            ...(pair
              ? []
              : [
                  gridTrack(
                    "Upper channel",
                    { row: 1, col: 2 },
                    { w: 0, h: big ? "{sizing.systemContext.wideRankGap}" : "{sizing.systemContext.rankGap}" },
                  ),
                ]),
            ...(pair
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
                  ...(visual ? [] : [badgeSpace("Focus")]),
                  kit.part(
                    "node",
                    {
                      name: "System in scope",
                      text: system,
                      type: systemType,
                      detail: symbols ? "compact-symbol" : visual ? "service" : "description",
                      icon: symbols ? icon.trim() || "layers" : "",
                      does: description,
                      tone: visual ? "quiet" : "soft",
                      emphasis: visual ? "emphasised" : "default",
                      size: "detail",
                      inset: symbols ? "default" : "compact",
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
        ),
        !visual
          ? kit.part("label", {
              name: "Key",
              text: "**Key:** Tinted box: system in scope; Plain box: external system\nPerson icon: person; Arrow: direction of interaction",
              size: "caption",
            })
          : kit.part(
              "legend",
              {
                name: "Key",
                sampleSize: "diagram",
                entries: [
                  { part: "swatch", props: { mark: "selected" }, words: "System in scope" },
                  { part: "swatch", props: { mark: "hollow" }, words: "Outside the system" },
                  { part: "arrow", words: "Direction of interaction" },
                ],
              },
              { sizing: { w: "fill", h: "hug" } },
            ),
        ...(abbreviations.trim()
          ? [kit.part("label", { name: "Abbreviations", text: abbreviations, size: "caption" })]
          : []),
      ],
    )
  },
})
