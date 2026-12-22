import { choice, filled, items, names, text, counts, quote, advise } from "../../../tree/index.js"
import { type Child, columnFrame, gridFrame, originBox } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { flat, graphFills, gridTrack, networkRules, routeOf } from "../../../families/graphs/index.js"

const growth = { level: "{sizing.graphs.fill.level}", step: "{sizing.graphs.typeStep}" } as const

const limits = counts({ wide: 6, standard: 4, words: 2, side: 3 })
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
    'Give the system and each neighbour a short description. A neighbour has kind "person" or "system". Set direction to "in" for a link to the system in scope or "out" for a link from it. On a wide slide with three or four neighbours, set icon on the system and neighbours to their icon names. Write the interaction as a specific action that reads in that direction. Path names the neighbours whose interactions light; it defaults to every neighbour, and an empty path lights nothing. People sit left of the system and other systems right. Spell out unfamiliar abbreviations or explain them in the key.',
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
  savedDefaults: { notation: "classic", path: [] },
  fill: (_, kit) => graphFills(kit, ["{sizing.systemContext.sideGap}"], growth),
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
          interaction: "Renews\nbooks",
        },
        {
          name: "Library catalogue",
          icon: "library",
          kind: "system",
          description: "Lists books",
          direction: "out",
          interaction: "Checks stock",
        },
        {
          name: "Email service",
          icon: "mail",
          kind: "system",
          description: "Sends notices",
          direction: "out",
          interaction: "Sends due dates",
        },
        {
          name: "Librarian",
          kind: "person",
          description: "Helps borrowers",
          direction: "in",
          interaction: "Records\nreturns",
        },
      ],
      { min: 2, max: limits.wide, least: 1 },
      ["icon"],
      advice,
    ),
    abbreviations: text(""),
    path: names(
      ["Library member", "Library catalogue", "Email service", "Librarian"],
      { min: 0, max: limits.wide },
      "neighbours whose interactions light, or none",
    ),
  },
  build: ({ notation, system, icon, description, neighbours, abbreviations, path }, kit, _form, width) => {
    const visual = notation === "visual"
    const systemType = visual ? "Software system" : "Software System"
    const all = named("neighbours", neighbours)
    for (const { name, kind, description: does, direction, interaction } of all.values()) {
      if (name === system.trim()) refuse("neighbours", "give every neighbour a name distinct from the system")
      if (kind !== "person" && kind !== "system")
        refuse("neighbours", `set the kind of ${quote(name)} to person or system`)
      if (direction !== "in" && direction !== "out")
        refuse("neighbours", `set the direction for ${quote(name)} to in or out`)
      if (!filled("").accepts(does)) refuse("neighbours", `give ${quote(name)} a short description`)
      const label = interaction.trim()
      if (label === "") refuse("neighbours", `say what passes between the system and ${quote(name)} in interaction`)
      if (label.split(/\s+/).length < limits.words)
        advise(
          "neighbours",
          "block-form",
          `one word leaves the relationship with ${quote(name)} unclear. State its intent in a specific action, such as "Sends receipts".`,
        )
    }
    if (neighbours.length < 2)
      advise(
        "neighbours",
        "block-count",
        "one neighbour shows little context. A system context reads best with two to six.",
      )
    const lit = new Set(
      routeOf(
        path,
        (name) => all.has(name),
        refuse,
        "neighbour",
        () => [...all.values()].map(({ name }) => name),
      ),
    )
    const people = [...all.values()].filter(({ kind }) => kind === "person")
    const others = [...all.values()].filter(({ kind }) => kind === "system")
    if (
      visual &&
      (width ?? kit.number("{layout.region.body.w}")) >= kit.number("{sizing.systemContext.sides}") &&
      people.length > 0 &&
      others.length > 0 &&
      people.length <= limits.side &&
      others.length <= limits.side
    )
      return sides(kit, {
        system,
        icon,
        description,
        people,
        others,
        lit,
        abbreviations,
      })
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
    const roomy = symbols || (visual && pair)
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
      const label = interaction.trim()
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
          size: roomy ? "small" : "detail",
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
          emphasis: lit.has(name) ? "emphasised" : "default",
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
                      size: roomy ? "regular" : "detail",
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
        ...(visual
          ? []
          : [
              kit.part("label", {
                name: "Key",
                text: "**Key:** Tinted box: system in scope; Plain box: external system\nPerson icon: person; Arrow: direction of interaction",
                size: "caption",
              }),
            ]),
        ...(abbreviations.trim()
          ? [kit.part("label", { name: "Abbreviations", text: abbreviations, size: "caption" })]
          : []),
      ],
    )
  },
})

type Neighbour = {
  readonly name: string
  readonly key: string
  readonly kind: string
  readonly description: string
  readonly direction: string
  readonly interaction: string
  readonly icon?: string
}

function sides(
  kit: Kit,
  {
    system,
    icon,
    description,
    people,
    others,
    lit,
    abbreviations,
  }: {
    readonly system: string
    readonly icon: string
    readonly description: string
    readonly people: readonly Neighbour[]
    readonly others: readonly Neighbour[]
    readonly lit: ReadonlySet<string>
    readonly abbreviations: string
  },
) {
  const focus = "System in scope"
  const rows = 2 * Math.max(people.length, others.length) - 1
  const tileSize = Math.max(people.length, others.length) < limits.side ? "spacious" : "row"
  const ports = (count: number) =>
    count === 1
      ? (["middle"] as const)
      : count === 2
        ? (["first-third", "last-third"] as const)
        : (["first-third", "middle", "last-third"] as const)
  const drawn = (side: readonly Neighbour[], col: number) =>
    side.flatMap((neighbour, at) => {
      const { name, key, kind, description: does, direction, interaction } = neighbour
      const left = col === 0
      const inward = direction === "in"
      const on = lit.has(name)
      const tile = `Neighbour: ${key}`
      const body = kit.part(
        "node",
        {
          name: tile,
          text: name,
          treatment: "service",
          technology: kind === "person" ? "Person" : "Software system",
          icon: neighbour.icon?.trim() || (kind === "person" ? "user-round" : "app-window"),
          does,
          category: kind === "person" ? "people" : "execution",
          tile: tileSize,
        },
        { sizing: { w: "hug", h: "hug" } },
      )
      const port = ports(side.length)[at]!
      const words = interaction
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .join(" ")
      return [
        columnFrame(
          `Place: ${key}`,
          { cell: { row: at * 2, col }, sizing: { w: "fill", h: "hug" }, padding: flat, align: "top-center" },
          [body],
        ),
        kit.part("arrow", {
          name: `Interaction: ${key}`,
          from: inward ? tile : focus,
          to: inward ? focus : tile,
          direction: inward === left ? "right" : "left",
          departure: inward ? "middle" : port,
          landing: inward ? port : "middle",
          treatment: "route",
          emphasis: on ? "emphasised" : "default",
          label: words,
        }),
      ]
    })
  return columnFrame(
    "System context",
    {
      box: originBox("{layout.region.body.w}", "{layout.region.systemContext.h}"),
      sizing: { w: "fixed", h: "hug" },
      gap: "{space.300}",
      padding: flat,
    },
    [
      kit.part("header", { name: "Heading", text: `${system.trim()} system context`, size: "small" }),
      gridFrame(
        "Context",
        {
          sizing: { w: "fill", h: "hug" },
          padding: flat,
          columns: [
            { fr: "{layout.region.systemContext.sideShare}" },
            { fr: 1 },
            { fr: "{layout.region.systemContext.sideShare}" },
            { fr: 1 },
            { fr: "{layout.region.systemContext.sideShare}" },
          ],
          rows: Array.from({ length: rows }, () => "hug" as const),
        },
        [
          ...Array.from({ length: (rows - 1) / 2 }, (_, at) =>
            gridTrack(
              `Rank channel ${String(at + 1)}`,
              { row: at * 2 + 1, col: 0 },
              { w: 0, h: kit.number("{sizing.systemContext.sideGap}") as 0 },
            ),
          ),
          columnFrame(
            "Focus card",
            {
              cell: { row: 0, col: 2, rowSpan: rows },
              sizing: { w: "fill", h: "fill" },
              padding: flat,
              align: "center-center",
            },
            [
              kit.part(
                "node",
                {
                  name: focus,
                  text: system,
                  treatment: "service",
                  technology: "Software system",
                  icon: icon.trim() || "layers",
                  does: description,
                  emphasis: "emphasised",
                  tile: "hub",
                },
                { sizing: { w: "hug", h: "hug" } },
              ),
            ],
          ),
          ...drawn(people, 0),
          ...drawn(others, tracks.edge),
        ],
      ),
      ...(abbreviations.trim()
        ? [kit.part("label", { name: "Abbreviations", text: abbreviations, size: "caption" })]
        : []),
    ],
  )
}
