import { counts, filled, items, type Item } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"
import { flat, networkRules } from "./network.js"
import { type Association, type Relation, placeUseCases } from "./use-case-layout.js"

const slide = counts({ columns: 2, shortRows: 2, tallRows: 3, goalsMin: 3, goalsMax: 6, actorsMax: 3 })

const sample = {
  subject: "Returns portal",
  actors: [{ name: "Shopper" }, { name: "Carrier" }, { name: "Support agent", side: "secondary" }],
  cases: [
    { name: "Start a return" },
    { name: "Check eligibility" },
    { name: "Ship a return" },
    { name: "Book a pickup" },
    { name: "Refund a return" },
    { name: "Text a receipt" },
  ],
  associations: [
    { actor: "Shopper", goal: "Start a return" },
    { actor: "Carrier", goal: "Ship a return" },
    { actor: "Support agent", goal: "Refund a return" },
  ],
  relations: [
    { from: "Start a return", to: "Check eligibility", kind: "include" },
    { from: "Book a pickup", to: "Ship a return", kind: "extend" },
    { from: "Text a receipt", to: "Refund a return", kind: "extend" },
  ],
}

const alternatives = "Use system-context for systems and neighbours, or sequence-diagram for messages in one scenario."
const split = "Split larger diagrams by actor goal group and keep the subject name"
const { refuse, named } = networkRules("use-case", alternatives)
const relationAdvice = "Give a base, an included behaviour and an extension using both «include» and «extend»."
const fixed = { w: "fixed", h: "fixed" } as const

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })

const at = (x: number, y: number, w: number, h: number) => ({
  box: box(x, y, w, h),
  sizing: fixed,
  absolute: true as const,
})

const kinds = { include: "Include", extend: "Extend" }

function splitLabel(kit: Kit, field: string, value: string, width: number) {
  if (kit.labelSize(value, "caption").w <= width) return value
  const words = value.split(/\s+/u)
  let best: { text: string; width: number } | undefined
  for (let at = 1; at < words.length; at++) {
    const left = words.slice(0, at).join(" ")
    const right = words.slice(at).join(" ")
    const widest = Math.max(kit.labelSize(left, "caption").w, kit.labelSize(right, "caption").w)
    if (widest <= width && (best === undefined || widest < best.width))
      best = { text: `${left}\n${right}`, width: widest }
  }
  return best?.text ?? refuse(field, `shorten "${value}" to fit on two lines`)
}

function relationsOf(
  raw: readonly Item<"from" | "to" | "kind", "condition">[],
  names: ReadonlyMap<string, { readonly key: string }>,
): Relation[] {
  const pairs = new Set<string>()
  const relations = raw.map<Relation>(({ from: source, to: target, kind, condition: clause = "" }) => {
    const from = source.trim()
    const to = target.trim()
    const condition = clause.trim()
    if (!names.has(from) || !names.has(to)) refuse("relations", "use two listed use-case names for every relationship")
    if (from === to) refuse("relations", "each relationship must connect distinct use cases")
    if (kind !== "include" && kind !== "extend") return refuse("relations", relationAdvice)
    if (kind === "include" && condition !== "") refuse("relations", "only «extend» accepts a condition")
    const pair = JSON.stringify([from, to].sort())
    if (pairs.has(pair)) refuse("relations", "use one relationship per pair of use cases")
    pairs.add(pair)
    return { from, to, kind, condition }
  })
  const reach = (start: string, aim: string, visited = new Set<string>()): boolean => {
    if (start === aim) return true
    if (visited.has(start)) return false
    visited.add(start)
    return relations.some(({ from, to }) => from === start && reach(to, aim, visited))
  }
  if (relations.some(({ from, to }) => reach(to, from)))
    refuse("relations", "use independent behaviour without a circular dependency")
  if (!relations.some(({ kind }) => kind === "include") || !relations.some(({ kind }) => kind === "extend"))
    refuse("relations", relationAdvice)
  return relations
}

function associationsOf(
  raw: readonly Association[],
  actors: ReadonlyMap<string, { readonly key: string }>,
  goals: ReadonlyMap<string, { readonly key: string }>,
): Association[] {
  const pairs = new Set<string>()
  const associations = raw.map(({ actor: role, goal: useCase }) => {
    const actor = role.trim()
    const goal = useCase.trim()
    if (!actors.has(actor) || !goals.has(goal))
      refuse("associations", "connect each listed actor to a listed use-case goal")
    const pair = JSON.stringify([actor, goal])
    if (pairs.has(pair)) refuse("associations", "list each actor and goal pair once")
    pairs.add(pair)
    return { actor, goal }
  })
  if ([...actors.keys()].some((name) => !associations.some(({ actor }) => actor === name)))
    refuse("associations", "connect each actor to at least one use-case goal")
  return associations
}

function rowsFor(
  cases: readonly unknown[],
  actors: readonly Item<"name", "side">[],
  associations: readonly Association[],
  wide: boolean,
) {
  const left = new Set(actors.filter(({ side }) => !wide || side !== "secondary").map(({ name }) => name.trim()))
  const hasSharedGoal =
    wide &&
    associations.some(
      ({ actor, goal }) =>
        left.has(actor.trim()) &&
        associations.some((other) => !left.has(other.actor.trim()) && other.goal.trim() === goal.trim()),
    )
  return cases.length > slide.columns * slide.shortRows ||
    left.size > slide.shortRows ||
    actors.length - left.size > slide.shortRows ||
    hasSharedGoal
    ? slide.tallRows
    : slide.shortRows
}

const minimumHeight = (rows: number, hasCondition: boolean) =>
  rows > slide.shortRows
    ? hasCondition
      ? "{sizing.useCase.minimum.tallNote}"
      : "{sizing.useCase.minimum.tall}"
    : hasCondition
      ? "{sizing.useCase.minimum.note}"
      : "{sizing.useCase.minimum.h}"

const wideActors = (kit: Kit) => kit.number("{sizing.useCase.wideActors}") > 0
const twoSides = (actors: readonly Item<"name", "side">[], wide: boolean) =>
  wide && actors.some(({ side }) => side === "secondary") && actors.some(({ side }) => side !== "secondary")

function conditionOf(
  kit: Kit,
  name: string,
  words: string,
  x: number,
  y: number,
  w: number,
  fromLeft: boolean,
): Child[] {
  const distance = kit.number("{sizing.useCase.note.gap}")
  const height = kit.number("{sizing.useCase.note.h}")
  const label = splitLabel(kit, "relations", words, w - kit.number("{sizing.useCase.note.inset}"))
  const edge = kit.number("{sizing.useCase.note.join}")
  const stem = x + (fromLeft ? edge : w - edge)
  const note = `Condition: ${name}`
  const foot = `Condition foot: ${name}`
  const tip = `Condition tip: ${name}`
  return [
    {
      type: "frame",
      name: tip,
      props: at(stem, y, 0, 0),
      children: [],
    },
    {
      type: "frame",
      name: foot,
      props: at(stem, y + distance, 0, 0),
      children: [],
    },
    kit.part("uml-condition", { name: note, text: label }, at(x, y + distance, w, height)),
    kit.part("branch", {
      name: `Condition link: ${name}`,
      from: foot,
      to: tip,
      direction: "up",
      route: "straight",
      dash: "dash",
    }),
  ]
}

export const useCase = defineBlock({
  name: "use-case",
  need: "explain",
  family: "architecture-diagrams",
  purpose: "Show actor goals inside a system, with UML include and extend relations.",
  guidance: `Use one subject. Name the role in each actor and the outcome in each case. An association names an actor and a goal. Include points from the base to its required behaviour. Extend points from optional behaviour to its independently useful base. Supply both. Use side "secondary" for roles on the right of a wide slide. An extend condition is optional. ${split}`,
  checkLines: true,
  layout: "graph",
  minimum: ({ actors, cases, associations, relations }, _form, kit) => {
    const wide = wideActors(kit)
    return {
      w: twoSides(actors, wide) ? "{sizing.useCase.minimum.wide}" : "{sizing.useCase.minimum.w}",
      h: minimumHeight(
        rowsFor(cases, actors, associations, wide),
        relations.some(({ condition }) => condition?.trim()),
      ),
    }
  },
  props: {
    heading: filled("Returns check eligibility, with pickup and text receipts optional"),
    subject: filled(sample.subject),
    actors: items(["name"], sample.actors, { min: 1, max: slide.actorsMax }, ["side"], split),
    cases: items(
      ["name"],
      sample.cases,
      { min: slide.goalsMin, max: slide.goalsMax },
      [],
      `${relationAdvice} ${alternatives} ${split}`,
    ),
    associations: items(["actor", "goal"], sample.associations, { min: 1, max: 9 }, [], alternatives),
    relations: items(
      ["from", "to", "kind"],
      sample.relations,
      { min: 2, max: 7 },
      ["condition"],
      `${relationAdvice} ${alternatives}`,
    ),
  },
  variants: [],
  advice: split,
  build: (
    { heading, subject, actors: rawActors, cases, associations: rawAssociations, relations: rawRelations },
    kit,
  ) => {
    if (
      subject.trim() !== sample.subject &&
      rawActors === sample.actors &&
      cases === sample.cases &&
      rawAssociations === sample.associations &&
      rawRelations === sample.relations
    )
      refuse("actors", "give the actors, their goals and both UML relationships for the subject")

    const actorNames = named("actors", rawActors)
    const goalNames = named("cases", cases)
    const relations = relationsOf(rawRelations, goalNames)
    const associations = associationsOf(rawAssociations, actorNames, goalNames)
    const related = new Set(associations.map(({ goal }) => goal))
    for (const _ of goalNames) {
      for (const { from, to } of relations) {
        if (related.has(from) || related.has(to)) {
          related.add(from)
          related.add(to)
        }
      }
    }
    if (related.size !== cases.length)
      refuse("cases", "connect every use case to an actor's goal or to its related behaviour")

    const wide = wideActors(kit)
    const placementActors = [...actorNames.values()].map(({ name, side }) => {
      if (side !== undefined && side !== "" && side !== "primary" && side !== "secondary")
        refuse("actors", `set the side for "${name}" to primary or secondary`)
      return { name, column: wide && side === "secondary" ? 1 : 0 }
    })
    const rows = rowsFor(cases, rawActors, associations, wide)

    const inset = kit.number("{sizing.useCase.inset}")
    const bay = kit.number("{sizing.useCase.relationGap}")
    const goalWidth = kit.number("{part.uml-goal.w}")
    const goalHeight = kit.number("{part.uml-goal.h}")
    const goalText = kit.number("{sizing.useCase.goal.text}")
    const actorWidth = kit.number("{sizing.useCase.actor.w}")
    const actorBay = kit.number("{sizing.useCase.associationGap}")
    const figureWidth = kit.number("{part.uml-actor.w}")
    const figureHeight = kit.number("{part.uml-actor.h}")
    const rowGap = kit.number("{sizing.useCase.rowGap}")
    const top = kit.number("{sizing.useCase.subject.top}")
    const bottom = kit.number("{sizing.useCase.subject.bottom}")
    const actorLabelGap = kit.number("{sizing.useCase.actor.labelGap}")

    const hasCondition = relations.some(({ condition }) => condition !== "")
    const noteExtra = hasCondition ? kit.number("{sizing.useCase.note.extra}") : 0
    const actorColumnWidth = actorWidth + actorBay
    const subjectX = placementActors.some(({ column }) => column === 0) ? actorColumnWidth : 0
    const subjectWidth = inset * 2 + goalWidth * 2 + bay
    const width = subjectWidth + subjectX + (placementActors.some(({ column }) => column === 1) ? actorColumnWidth : 0)
    const pitch = goalHeight + rowGap
    const goalRight = inset + goalWidth
    const oppositeLeft = goalRight + bay
    const hand = (actorWidth + figureWidth) / 2 - actorColumnWidth
    const noteGap = kit.number("{sizing.useCase.note.gap}")
    const noteHeight = kit.number("{sizing.useCase.note.h}")
    const layout =
      placeUseCases([...goalNames.keys()], placementActors, associations, relations, rows, {
        columns: [
          [inset, goalRight],
          [oppositeLeft, oppositeLeft + goalWidth],
        ],
        hands: [hand, subjectWidth - hand],
        halfGoal: goalHeight / (2 * pitch),
        noteTop: noteGap / pitch,
        noteBottom: (noteGap + noteHeight) / pitch,
      }) ?? refuse("relations", `the actor associations and UML arrows need clear paths. ${split}`)
    const rowY = (row: number) => top + row * (goalHeight + rowGap)
    const subjectHeight = rowY(rows - 1) + goalHeight + bottom + noteExtra
    const goalLayer = (name: string) => `Goal: ${goalNames.get(name)!.key}`
    const actorLayer = (name: string) => `Actor: ${actorNames.get(name)!.key}`

    const goals = [...layout.goals].map(([name, { row, column }]) =>
      kit.part(
        "uml-goal",
        { name: goalLayer(name), text: splitLabel(kit, "cases", name, goalText) },
        at(inset + column * (goalWidth + bay), rowY(row), goalWidth, goalHeight),
      ),
    )
    let height = subjectHeight
    const actors = [...layout.actors].flatMap(([name, { row, column }]) => {
      const x = column === 0 ? 0 : width - actorWidth
      const y = rowY(row) + (goalHeight - figureHeight) / 2
      const label = splitLabel(kit, "actors", name, actorWidth)
      const labelY = y + figureHeight + actorLabelGap
      const labelHeight = kit.labelSize(label, "caption", actorWidth).h
      height = Math.max(height, labelY + labelHeight)
      return [
        kit.part(
          "uml-actor",
          { name: actorLayer(name) },
          at(x + (actorWidth - figureWidth) / 2, y, figureWidth, figureHeight),
        ),
        kit.part(
          "label",
          {
            name: `Role: ${actorNames.get(name)!.key}`,
            text: label,
            size: "caption",
            align: "center",
          },
          at(x, labelY, actorWidth, labelHeight),
        ),
      ]
    })
    const links = associations.map(({ actor, goal }) =>
      kit.part("connector", {
        name: `Association: ${actorNames.get(actor)!.key} → ${goalNames.get(goal)!.key}`,
        from: actorLayer(actor),
        to: goalLayer(goal),
        direction: layout.actors.get(actor)!.column === 0 ? "right" : "left",
        weight: "thin",
      }),
    )
    const arrows = relations.flatMap(({ from, to, kind, condition }) => {
      const origin = layout.goals.get(from)!
      const name = `${kinds[kind]}: ${goalNames.get(from)!.key} → ${goalNames.get(to)!.key}`
      return [
        kit.part("arrow", {
          name,
          from: goalLayer(from),
          to: goalLayer(to),
          direction: origin.column === 0 ? "right" : "left",
          message: "reply",
          label: `«${kind}»`,
        }),
        ...(condition === ""
          ? []
          : conditionOf(
              kit,
              name,
              `{${condition}}`,
              inset + goalWidth,
              rowY(origin.row) + goalHeight / 2,
              bay,
              origin.column === 0,
            )),
      ]
    })

    const subjectLayer = kit.part(
      "uml-subject",
      { name: `Subject: ${subject.trim()}` },
      {
        ...at(subjectX, 0, subjectWidth, subjectHeight),
        layout: { mode: "none" },
        children: [
          kit.part(
            "label",
            { name: "Subject name", text: subject.trim(), weight: "bold", size: "small" },
            at(inset, kit.number("{sizing.useCase.subject.labelTop}"), subjectWidth - 2 * inset, top),
          ),
          ...goals,
          ...arrows,
        ],
      },
    )
    const diagram: LayoutFrame = {
      type: "frame",
      name: "Use-case notation",
      props: { box: box(0, 0, width, height), sizing: fixed, layout: { mode: "none" } },
      children: [...actors, subjectLayer, ...links],
    }
    const guide = "**Key** · Subject rectangle · Actor figure · Goal ellipse · Solid association"
    const dashed = "Open dashed arrow  ·  «include» required  ·  «extend» optional"
    const conditions = hasCondition ? "\nFolded note with dashed stem marks an extension condition" : ""
    return {
      type: "frame",
      name: "Use-case diagram",
      props: {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.body.w}",
          h: minimumHeight(rows, hasCondition),
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "hug" },
        layout: {
          mode: "column",
          gap: kit.number(rows === slide.shortRows ? "{sizing.useCase.blockCompactGap}" : "{sizing.useCase.blockGap}"),
          padding: flat,
          align: "top-center",
        },
      },
      children: [
        kit.part(
          "header",
          { name: "Heading", text: heading.trim(), size: rows === slide.shortRows ? "smaller" : "small" },
          { sizing: { w: "fixed", h: "hug" }, box: box(0, 0, width, 0) },
        ),
        diagram,
        kit.part(
          "label",
          { name: "Notation key", text: `${guide}\n${dashed}${conditions}`, size: "caption", emphasis: "muted" },
          { sizing: { w: "fixed", h: "hug" }, box: box(0, 0, width, 0) },
        ),
      ],
    }
  },
})
