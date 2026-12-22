import { pastMost, filled, items, names, text, counts, quote, advise } from "../../../tree/index.js"
import { type LayoutFrame, columnFrame, gridFrame, originBox, rowFrame } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { flat, graphFills, gridTrack, networkRules, routeOf } from "../../../families/graphs/index.js"

const growth = { level: "{sizing.graphs.fill.level}", step: "{sizing.graphs.typeStep}" } as const

const limits = counts({
  entities: 6,
  across: 3,
  fields: 5,
  links: 7,
  oneAxis: 4,
})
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

const fieldCount = ({ fields }: { readonly fields: string }) => fields.trim().split("\n").length

export const entityRelationship = defineBlock({
  name: "entity-relationship",
  evidence: ["Data entities, how their records relate or how they are partitioned"],
  family: "architecture-diagrams",
  purpose: "Show the data entities relevant to one question and how their records relate.",
  guidance:
    'Give each entity a name with fields on separate lines. Append PK (primary), FK (foreign) or UK (unique) to key fields, with comma-separated roles for a shared key. Keep identifiers whole, using display aliases in the box and explaining them in the note. Up to four entities sit on one row when their fields fit; up to six follow two rows in a snake: left to right, then right to left. Link adjacent boxes only, with a verb and a known multiplicity at each end (0..1, 1..1, 0..*, or 1..*). Set identity to "identifying" if the parent key forms part of the child primary key, or "non-identifying" otherwise. Path names the entities of the relationship to light, in order; it defaults to the first link, and an empty path lights nothing.',
  advice,
  layout: "graph",
  fitWidth: true,
  minimum: { w: "{sizing.entityRelationship.minimum.w}", h: "{sizing.entityRelationship.minimum.h}" },
  variants: [],
  savedDefaults: { path: [], note: "PK primary key, FK foreign key, UK unique key" },
  fill: (_, kit) => graphFills(kit, ["{sizing.entityRelationship.rankGap}"], growth),
  props: {
    heading: filled("Customers place orders made up of order lines"),
    entities: items(
      ["name", "fields"],
      [
        { name: "Customer", fields: "customer_id  PK\nemail_address  UK\nfull_name" },
        { name: "Order", fields: "order_id  PK\ncustomer_id  FK\nplaced_on" },
        { name: "Order line", fields: "order_id  PK, FK\nline_number  PK\nproduct_id  FK\nquantity" },
        { name: "Product", fields: "product_id  PK\nsku  UK\nname" },
      ],
      { min: 2, max: limits.entities, deferMax: true },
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
        {
          from: "Order line",
          to: "Product",
          verb: "names",
          fromCount: "0..*",
          toCount: "1..1",
          identity: "non-identifying",
        },
      ],
      { min: 1, max: limits.links, deferMax: true },
      [],
      advice,
    ),
    note: text(""),
    path: names(
      ["Customer", "Order", "Order line"],
      { min: 0, max: limits.entities, deferMax: true },
      "entity names along the relationship to light, or none",
    ),
  },
  build: ({ heading, entities, links, note, path }, kit, _form, room) => {
    pastMost("entities", entities.length, limits.entities, { things: "entities", reads: "one diagram", fix: advice })
    pastMost("links", links.length, limits.links, { things: "links", reads: "one diagram", fix: advice })
    const width = Math.min(room ?? Infinity, kit.number("{layout.region.entityRelationship.w}"))
    const channel = kit.number("{sizing.entityRelationship.channel}")
    const inset = kit.number("{part.titled-box.compact.inset}")
    const keyGap = kit.number("{space.200}")
    const fieldsOf = (fields: string) =>
      fields
        .trim()
        .split("\n")
        .map((line) => {
          const [identifier = ""] = line.trim().split(/\s+/, 1)
          return { line, identifier, keys: line.trim().slice(identifier.length).trim() }
        })
    const fieldWidth = ({ fields }: { readonly fields: string }, style: "body" | "body2") =>
      Math.max(
        ...fieldsOf(fields).map(
          ({ identifier, keys }) =>
            kit.labelSize(`**${identifier}**`, style).w + (keys ? keyGap + kit.labelSize(`**${keys}**`, "label").w : 0),
        ),
      )
    const boxWidth = (width - (entities.length - 1) * channel) / entities.length
    const fits = (style: "body" | "body2") =>
      entities.length <= limits.oneAxis &&
      entities.every(
        (entity) =>
          Math.max(fieldWidth(entity, style), kit.labelSize(`**${entity.name.trim()}**`, "body").w) +
            2 * inset +
            kit.number("{space.300}") <=
          boxWidth,
      )
    const oneAxis = fits("body2")
    const across = oneAxis ? entities.length : limits.across
    const located = named(
      "entities",
      entities.map((entity, at) => {
        const row = Math.floor(at / across)
        const col = at % across
        return { ...entity, row: row * 2, col: (row % 2 === 0 ? col : across - 1 - col) * 2 }
      }),
    )
    const route = routeOf(
      path,
      (name) => located.has(name),
      refuse,
      "entity",
      () => (links[0] === undefined ? [] : [links[0].from.trim(), links[0].to.trim()]),
    )
    const lit = new Set(route.slice(1).map((name, at) => [route[at]!, name].sort().join("\n")))
    const ranks = Math.ceil(entities.length / across)
    const tallest = (row: number) =>
      Math.max(0, ...[...located.values()].filter((entity) => entity.row === row).map(fieldCount))
    const gap = kit.number("{part.titled-box.compact.gap}")
    const title = kit.labelSize("**Entity**", "body").h + 2 * kit.number("{part.titled-box.compact.strip}")
    const boxHeight = (fields: number) =>
      fields === 0 ? 0 : title + 2 * inset + fields * kit.labelSize("field", "body2").h + (fields - 1) * gap
    const needed =
      kit.labelSize(`**${heading}**`, "body", width).h +
      kit.number("{space.300}") +
      Array.from({ length: ranks }, (_, rank) => boxHeight(tallest(rank * 2))).reduce(
        (sum, h) => sum + h,
        (ranks - 1) * kit.number("{sizing.entityRelationship.rankGap}"),
      )
    const noted = note.trim() === "" ? 0 : kit.labelSize(note.trim(), "caption", width).h + kit.number("{space.300}")
    const snakeWidth = (width - (limits.across - 1) * channel) / limits.across
    const snakeFits = entities.every(
      (entity) => fieldWidth(entity, "body2") + 2 * inset + kit.number("{space.200}") <= snakeWidth,
    )
    const fieldSize = oneAxis
      ? "body2"
      : needed + noted > kit.number("{layout.region.body.h}") - kit.number("{space.700}") || !snakeFits
        ? "caption"
        : "body2"
    const boxes = [...located.values()].map(({ name, key, fields, row, col }) => {
      const rows = fieldsOf(fields)
      if (rows.some(({ line }) => !line.trim())) refuse("entities", `give ${quote(name)} no empty field row`)
      if (rows.length > limits.fields)
        advise(
          "entities",
          "block-count",
          `${quote(name)} has ${String(rows.length)} fields, and an entity reads well with ${String(limits.fields)}. Keep its keys and the fields the finding needs.`,
        )
      const fieldNames = new Set<string>()
      const children = rows.map(({ identifier: first, keys }) => {
        const identifier = first || refuse("entities", `give ${quote(name)} a field identifier`)
        const roles = keys.split(/,\s*/u)
        if (keys && (roles.some((role) => !keyRoles.includes(role)) || new Set(roles).size !== roles.length))
          refuse("entities", `write one identifier per line in ${quote(name)} and use PK, FK or UK for its key roles`)
        if (fieldNames.has(identifier)) refuse("entities", `list ${quote(identifier)} once in ${quote(name)}`)
        fieldNames.add(identifier)
        return rowFrame(
          `Field: ${identifier}`,
          oneAxis
            ? {
                box: originBox(0, kit.number("{sizing.entityRelationship.fieldPitch}")),
                sizing: { w: "fill", h: "fixed" },
                gap: keyGap,
                padding: flat,
                align: "center-left",
              }
            : { sizing: { w: "fill", h: "hug" }, gap: keyGap, padding: flat, align: "center-left" },
          [
            kit.part("label", { name: `Field name: ${identifier}`, text: identifier, size: fieldSize }),
            ...(keys
              ? [
                  kit.part(
                    "label",
                    { name: `Roles: ${identifier}`, text: roles.join(", "), size: "small", emphasis: "muted" },
                    { sizing: { w: "hug", h: "hug" } },
                  ),
                ]
              : []),
          ],
        ) satisfies LayoutFrame
      })
      return kit.part(
        "titled-box",
        {
          name: `Entity: ${key}`,
          title: name,
          size: oneAxis ? "regular" : fieldSize === "caption" ? "caption" : "small",
          spacing: oneAxis ? "regular" : "compact",
        },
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
      if (
        horizontal ? Math.abs(start.col - end.col) !== 2 : start.col !== end.col || Math.abs(start.row - end.row) !== 2
      )
        refuse("links", `place ${quote(from)} next to ${quote(to)} so their relationship clears the other boxes`)
      const emphasis = lit.has(pair) ? "emphasised" : "default"
      const line = kit.part("branch", {
        name: `Relationship: ${name}`,
        from: horizontal ? `Entity: ${start.key} title` : `Entity: ${start.key}`,
        to: horizontal ? `Entity: ${end.key} title` : `Entity: ${end.key}`,
        direction: horizontal ? (reverse ? "left" : "right") : reverse ? "up" : "down",
        dash: identity === "identifying" ? "solid" : "dash",
        weight: "cardinality",
        emphasis,
        fromCardinality,
        toCardinality,
      })
      const words = kit.part(
        "label",
        {
          name: `Verb: ${name}`,
          text: verb,
          size: emphasis === "emphasised" ? "small" : "caption",
          emphasis: emphasis === "emphasised" ? "emphasised" : "muted",
          align: horizontal ? "center" : "right",
        },
        { sizing: { w: horizontal ? "hug" : "fill", h: "hug" } },
      )
      if (horizontal)
        return [
          line,
          columnFrame(
            `Verb placement: ${name}`,
            {
              cell: { row: start.row, col: (start.col + end.col) / 2 },
              sizing: { w: "fill", h: "fill" },
              padding: { ...flat, t: title + kit.number("{space.100}") },
              align: "top-center",
            },
            [words],
          ) satisfies LayoutFrame,
        ]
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
            words,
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
    const cols = 2 * Math.min(across, entities.length) - 1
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
            rows: Array.from({ length: 2 * ranks - 1 }, () => "hug" as const),
          },
          [
            ...Array.from({ length: (cols - 1) / 2 }, (_, at) =>
              gridTrack(
                `Channel ${String(at + 1)}`,
                { row: 0, col: at * 2 + 1 },
                { w: "{sizing.entityRelationship.channel}", h: 0 },
              ),
            ),
            ...Array.from({ length: ranks - 1 }, (_, at) =>
              gridTrack(
                at === 0 ? "Rank channel" : `Rank channel ${String(at + 1)}`,
                { row: at * 2 + 1, col: 0 },
                { w: 0, h: kit.number("{sizing.entityRelationship.rankGap}") as 0 },
              ),
            ),
            ...boxes,
            ...relationships,
          ],
        ),
        ...(note.trim()
          ? [kit.part("label", { name: "Note", size: "caption", emphasis: "muted", text: note.trim() })]
          : []),
      ],
    )
  },
})
