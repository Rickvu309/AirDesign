import { filled, items, text, counts, quote } from "../../../tree/index.js"
import { type LayoutFrame, columnFrame, gridFrame, originBox, rowFrame } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { flat, gridTrack, networkRules } from "../../../families/graphs/index.js"

const limits = counts({ entities: 6, across: 3, fields: 5, links: 7, twoEntityTracks: 3, threeEntityTracks: 5 })
const advice =
  "Show the relevant submodel and link the full schema, or split it by subject. Use a data table for the fields and values of one entity."
const { refuse, named, joined } = networkRules("entity-relationship", advice)
const keyRoles = ["PK", "FK", "UK"]

const cardinalities = new Map([
  ["0..1", "zero-or-one"],
  ["1..1", "exactly-one"],
  ["0..*", "zero-or-many"],
  ["1..*", "one-or-many"],
])

export const entityRelationship = defineBlock({
  name: "entity-relationship",
  evidence: ["Data entities, how their records relate or how they are partitioned"],
  family: "architecture-diagrams",
  purpose: "Show the data entities relevant to one question and how their records relate.",
  guidance:
    'Give each entity a name with fields on separate lines. Append PK (primary), FK (foreign) or UK (unique) to key fields, with comma-separated roles for a shared key. Keep identifiers whole, using display aliases in the box and explaining them in the note. Order up to six entities along two rows in a snake: left to right, then right to left. Link adjacent boxes only, with a verb and a known multiplicity at each end (0..1, 1..1, 0..*, or 1..*). Set identity to "identifying" if the parent key forms part of the child primary key, or "non-identifying" otherwise.',
  advice,
  layout: "graph",
  minimum: { w: "{sizing.entityRelationship.minimum.w}", h: "{sizing.entityRelationship.minimum.h}" },
  variants: [],
  props: {
    heading: filled("Customers place orders made up of order lines"),
    entities: items(
      ["name", "fields"],
      [
        { name: "Customer", fields: "customer_id  PK\nemail_address  UK\nfull_name" },
        { name: "Order", fields: "order_id  PK\ncustomer_id  FK\nplaced_on" },
        { name: "Order line", fields: "order_id  PK, FK\nline_number  PK\nquantity" },
      ],
      { min: 2, max: limits.entities },
      [],
      advice,
    ),
    links: items(
      ["from", "to", "verb", "fromCount", "toCount", "identity"],
      [
        {
          from: "Customer",
          to: "Order",
          verb: "places",
          fromCount: "1..1",
          toCount: "0..*",
          identity: "non-identifying",
        },
        {
          from: "Order",
          to: "Order line",
          verb: "contains",
          fromCount: "1..1",
          toCount: "1..*",
          identity: "identifying",
        },
      ],
      { min: 1, max: limits.links },
      [],
      advice,
    ),
    note: text(""),
  },
  build: ({ heading, entities, links, note }, kit) => {
    const located = named(
      "entities",
      entities.map((entity, at) => {
        const row = Math.floor(at / limits.across)
        const col = at % limits.across
        return { ...entity, row: row * 2, col: (row === 0 ? col : limits.across - 1 - col) * 2 }
      }),
    )
    const boxes = [...located.values()].map(({ name, key, fields, row, col }) => {
      const rows = fields.trim().split("\n")
      if (rows.length > limits.fields || rows.some((line) => !line.trim()))
        refuse("entities", `give ${quote(name)} up to five nonempty field rows`)
      const fieldNames = new Set<string>()
      const children = rows.map((line) => {
        const [first, keys = ""] = line.trim().split(/\s+/, 2)
        const identifier = first || refuse("entities", `give ${quote(name)} a field identifier`)
        const roles = line.trim().slice(identifier.length).trim().split(/,\s*/u)
        if (keys && (roles.some((role) => !keyRoles.includes(role)) || new Set(roles).size !== roles.length))
          refuse("entities", `write one identifier per line in ${quote(name)} and use PK, FK or UK for its key roles`)
        if (fieldNames.has(identifier)) refuse("entities", `list ${quote(identifier)} once in ${quote(name)}`)
        fieldNames.add(identifier)
        return kit.part("key-value", {
          name: `Field: ${identifier}`,
          key: identifier,
          value: keys ? roles.join(", ") : "",
          treatment: "identifier",
        })
      })
      return kit.part(
        "titled-box",
        { name: `Entity: ${key}`, title: name, size: "caption", spacing: "fields" },
        {
          cell: { row, col },
          sizing: { w: "fill", h: "fill" },
          children,
        },
      )
    })
    const pairs = new Set<string>()
    const relationships = joined(links, located).flatMap(({ name, from, to, verb, fromCount, toCount, identity }) => {
      const start = located.get(from)!
      const end = located.get(to)!
      const pair = [from, to].sort().join("\n")
      if (pairs.has(pair)) refuse("links", `keep one connection between ${quote(from)} and ${quote(to)}`)
      pairs.add(pair)
      const fromCardinality = cardinalities.get(fromCount)
      const toCardinality = cardinalities.get(toCount)
      if (fromCardinality === undefined || toCardinality === undefined)
        refuse(
          "links",
          `give both ends of ${quote(from)} to ${quote(to)} a min..max multiplicity from 0..1, 1..1, 0..*, or 1..*`,
        )
      if (!filled("").accepts(verb)) refuse("links", `give ${quote(from)} to ${quote(to)} a verb phrase`)
      if (identity !== "identifying" && identity !== "non-identifying")
        refuse("links", "state whether each relationship is identifying or non-identifying")
      const horizontal = start.row === end.row
      const reverse = horizontal ? start.col > end.col : start.row > end.row
      if (horizontal ? Math.abs(start.col - end.col) !== 2 : start.col !== end.col)
        refuse("links", `place ${quote(from)} next to ${quote(to)} so their relationship clears the other boxes`)
      const line = kit.part("branch", {
        name: `Relationship: ${name}`,
        from: `Entity: ${start.key}`,
        to: `Entity: ${end.key}`,
        direction: horizontal ? (reverse ? "left" : "right") : reverse ? "up" : "down",
        label: horizontal ? verb : "",
        dash: identity === "identifying" ? "solid" : "dash",
        weight: "cardinality",
        fromCardinality,
        toCardinality,
      })
      if (horizontal) return [line]
      return [
        line,
        rowFrame(
          `Verb placement: ${name}`,
          {
            cell: { row: (start.row + end.row) / 2, col: start.col },
            sizing: { w: "fill", h: "fill" },
            gap: "{space.400}",
            padding: flat,
            align: "center-left",
          },
          [
            kit.part("label", { name: `Verb: ${name}`, text: verb, size: "caption", align: "right" }),
            {
              type: "frame",
              name: `Line clearance: ${name}`,
              props: { sizing: { w: "fill", h: "hug" } },
              children: [],
            },
          ],
        ) satisfies LayoutFrame,
      ]
    })
    const cols = entities.length === 2 ? limits.twoEntityTracks : limits.threeEntityTracks
    return columnFrame(
      "Entity relationship",
      {
        box: originBox("{layout.region.entityRelationship.w}", "{layout.region.entityRelationship.h}"),
        sizing: { w: "fixed", h: "hug" },
        gap: "{space.300}",
        padding: flat,
      },
      [
        kit.part("header", { name: "Heading", text: heading, size: "small" }),
        gridFrame(
          "Entities",
          {
            sizing: { w: "fill", h: "hug" },
            padding: flat,
            columns: Array.from({ length: cols }, (_, col) => (col % 2 ? "hug" : { fr: 1 })),
            rows: entities.length > limits.across ? ["hug", "hug", "hug"] : ["hug"],
          },
          [
            ...Array.from({ length: (cols - 1) / 2 }, (_, at) =>
              gridTrack(
                `Channel ${String(at + 1)}`,
                { row: 0, col: at * 2 + 1 },
                { w: "{sizing.entityRelationship.channel}", h: 0 },
              ),
            ),
            ...(entities.length <= limits.across
              ? []
              : [gridTrack("Rank channel", { row: 1, col: 0 }, { w: 0, h: "{sizing.entityRelationship.rankGap}" })]),
            ...boxes,
            ...relationships,
          ],
        ),
        kit.part("label", {
          name: "Key",
          size: "caption",
          emphasis: "muted",
          text: `**Key:** Inner mark (fewest) circle 0, bar 1; Outer mark (most) bar 1, fork many\nSolid identifying; Dashed non-identifying; PK primary key; FK foreign key; UK unique key${note.trim() ? `; ${note.trim()}` : ""}`,
        }),
      ],
    )
  },
})
