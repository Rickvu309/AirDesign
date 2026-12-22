import { pastMost, BlockPropertyError, choice, counts, filled, items, keysOf, text } from "../../../tree/index.js"
import { type Child, columnFrame, drawBlock, gridFrame, noPadding, originBox, rowFrame } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const groups = [
  { kind: "says", label: "Says" },
  { kind: "thinks", label: "Thinks" },
  { kind: "does", label: "Does" },
  { kind: "feels", label: "Feels" },
] as const
const limit = counts({ rows: 3, perGroup: 6, across: 2 })
const advice = "Keep one person and one situation. Split a second situation or a fuller group onto another slide."
const fill = { w: "fill", h: "fill" } as const
const share = { fr: 1 } as const
const tracks = [share, "hug", share] as const

export const empathyMap = defineBlock({
  name: "empathy-map",
  evidence: ["Stakeholder influence or a representative user's needs"],
  purpose: "Group what one person says, thinks, does and feels in one situation.",
  guidance:
    "Put one person or segment at the centre. Name the situation in the title. Give notes a kind of says, thinks, does or feels. Use exact words for says, possible beliefs for thinks, observed actions for does and emotions with reasons for feels. Leave an unstudied group empty. Keep status illustrative for invented notes. Use research-based only for findings from research. Use journey-map for change over time.",
  layout: "grid",
  fills: "margins",
  minimum: { w: "{sizing.empathyMap.minimum.w}", h: "{sizing.empathyMap.minimum.h}" },
  fitWidth: true,
  fitHeight: true,
  advice,
  props: {
    title: text("Waiting for a library book", "one situation, or empty under a slide title"),
    person: filled("Mara", "one name or short segment"),
    status: choice(["illustrative", "research-based"], "illustrative"),
    notes: items(
      ["kind", "note"],
      [
        { kind: "says", note: "“I can pick it up today.”" },
        { kind: "says", note: "“The site says it’s here.”" },
        { kind: "says", note: "“I’ll check again later.”" },
        { kind: "thinks", note: "Is it on the shelf yet?" },
        { kind: "thinks", note: "Did I pick the right branch?" },
        { kind: "thinks", note: "Will I miss the last bus?" },
        { kind: "does", note: "Saves the hold receipt" },
        { kind: "does", note: "Checks the app at lunch" },
        { kind: "does", note: "Calls before leaving work" },
        { kind: "feels", note: "Hopeful about a nearby copy" },
        { kind: "feels", note: "Unsure what pending means" },
        { kind: "feels", note: "Relieved by the pickup text" },
      ],
      { min: 1, max: groups.length * limit.perGroup, deferMax: true },
      [],
      "Up to six short notes of each kind",
    ),
  },
  variants: [],
  build: ({ title, person, notes, status }, kit, _form, width, height) => {
    const given = notes.map(({ kind, note }) => {
      const group = groups.find((entry) => entry.kind === kind.trim().toLowerCase())
      if (!group || !note.trim())
        throw new BlockPropertyError(
          "notes",
          "empathy-map: give each note some text and a kind of says, thinks, does or feels.",
        )
      return { group, note: note.trim() }
    })
    const h = height ?? kit.number("{sizing.empathyMap.minimum.h}")
    const roomy = h >= kit.number("{sizing.empathyMap.minimum.h}") + kit.number("{size.120}")
    const body = kit.number("{layout.region.body.w}")
    const span =
      width === undefined || width === body
        ? "{layout.region.body.w}"
        : Math.max(width, kit.number("{sizing.empathyMap.minimum.w}"))
    const wide = (width ?? body) >= kit.number("{layout.region.journeyMap.compactBelow}")
    const inset = roomy ? "{space.250}" : "{space.150}"
    const gap = roomy ? "{space.200}" : "{space.100}"
    const quadrants = groups.map((group, index) => {
      const entries = given.filter(({ group: where }) => group === where)
      pastMost("notes", entries.length, limit.perGroup, {
        things: `notes in ${group.label}`,
        reads: "a group",
        fix: advice,
      })
      const keys = keysOf(entries.map(({ note }) => note))
      const top = index < limit.across
      const columns = entries.length > limit.rows ? 2 : 1
      const rows = Math.max(1, Math.ceil(entries.length / columns))
      const observations = gridFrame(
        `${group.label} notes`,
        {
          sizing: fill,
          rows: Array.from({ length: rows }, () => share),
          columns: Array.from({ length: columns }, () => share),
        },
        entries.map(({ note }, at) =>
          drawBlock({
            type: "frame",
            name: `${group.label} observation: ${keys[at]!}`,
            props: {
              sizing: fill,
              layout: { mode: "column", align: "center-left", gap: 0, padding: { ...noPadding, r: gap } },
              ...(at >= columns
                ? {
                    strokes: [{ kind: "solid", color: "{part.empathy-map.divider}" }],
                    stroke: { weight: "{stroke.thin}", align: "inside", dash: "solid", sides: { t: "{stroke.thin}" } },
                  }
                : {}),
            },
            children: [
              kit.part("label", {
                name: `${group.label} note ${keys[at]!}`,
                text: note,
                size: columns === 1 && roomy ? (wide ? "regular" : "body2") : "caption",
              }),
            ],
          }),
        ),
      )
      const right = index % limit.across
      const gutter = roomy ? "{space.500}" : inset
      return drawBlock({
        type: "frame",
        name: `Quadrant: ${group.label}`,
        props: {
          cell: { row: top ? 0 : 2, col: right ? 2 : 0 },
          sizing: fill,
          layout: {
            mode: "column",
            align: "top-left",
            gap,
            padding: { t: gap, b: gap, l: right ? gutter : 0, r: right ? 0 : gutter },
          },
        },
        children: [
          kit.part("label", {
            name: group.label,
            text: group.label,
            size: roomy ? "heading-compact" : "subheading",
            weight: "bold",
          }),
          observations,
        ],
      })
    })
    const badge: Child = rowFrame(
      "Person",
      { sizing: { w: "hug", h: "hug" }, align: "center-center", gap: "{space.100}" },
      [
        kit.part("avatar", { name: "Person icon", person, appearance: "person", size: "small" }),
        kit.part("label", { name: "Name", text: person, size: roomy ? "heading-compact" : "subheading", fit: "hug" }),
      ],
    )
    const divider = (side: string, row?: number) => {
      const upright = row !== undefined
      return drawBlock({
        type: "shape",
        name: `Axis ${side}`,
        props: {
          ...(upright ? { cell: { row, col: 1 } } : {}),
          box: originBox(0, 0),
          sizing: upright ? { w: "fixed", h: "fill" } : { w: "fill", h: "fixed" },
          geometry: { kind: "path", d: upright ? "M0 0V1" : "M0 0H1" },
          fills: [],
          strokes: [{ kind: "solid", color: upright ? "{part.empathy-map.divider}" : "{color.text.default}" }],
          stroke: { weight: "{stroke.thin}", align: "center", dash: "solid" },
        },
      })
    }
    return columnFrame(
      "Empathy map",
      {
        box: originBox(span, h),
        sizing: { w: "fixed", h: "fixed" },
        gap: inset,
      },
      [
        rowFrame("Map heading", { sizing: { w: "fill", h: "hug" }, align: "center-left", gap: inset }, [
          ...(title.trim()
            ? [
                kit.part("label", {
                  name: "Title",
                  text: title,
                  size: roomy ? "heading" : "subheading",
                  weight: "bold",
                }),
              ]
            : []),
          kit.part("label", {
            name: "Evidence status",
            text: status === "illustrative" ? "Illustrative example" : "Research findings",
            emphasis: "muted",
            size: "caption",
            fit: "hug",
          }),
        ]),
        gridFrame("Perspectives", { sizing: fill, columns: tracks, rows: tracks }, [
          ...quadrants,
          divider("top", 0),
          divider("bottom", 2),
          rowFrame(
            "Centre",
            {
              cell: { row: 1, col: 0, colSpan: tracks.length },
              sizing: { w: "fill", h: "hug" },
              align: "center-center",
              gap: inset,
              padding: { ...noPadding, t: gap, b: gap },
            },
            [divider("left"), badge, divider("right")],
          ),
        ]),
      ],
    )
  },
})
