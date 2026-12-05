import { BlockPropertyError, choice, filled, type Item, items, keysOf, picture, text, counts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"

export const profileRules = counts({ fewest: 3, oneColumn: 6, most: 9 })

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

type Fact = Item<"label" | "value">

const refuse = (note: string): never => {
  throw new BlockPropertyError("facts", `profile: ${note}`)
}

function factsOf(facts: readonly Fact[]): readonly Fact[] {
  const given = facts.filter(({ value }) => value.trim() !== "")
  if (given.length < profileRules.fewest)
    refuse("give three facts or more, each a short label and its value. A name with fewer facts fits a caption.")
  if (given.length > profileRules.most)
    refuse(`keep the ${String(profileRules.most)} facts the point needs, and move the rest to a table.`)
  given.forEach(({ label }, at) => {
    if (label.trim() === "") refuse(`give fact ${String(at + 1)} a label, such as Founded.`)
  })
  return given
}

function pictureOf(kit: Kit, kind: "person" | "organisation", subject: string, shown: string): Child {
  if (kind === "person") return kit.part("avatar", { name: "Picture", person: subject, picture: shown, size: "large" })
  return kit.part("logo", { name: "Picture", company: subject, picture: shown })
}

function columnOf(kit: Kit, facts: readonly Fact[], keys: readonly string[], first: number, at: number): Child {
  return {
    type: "frame",
    name: `Facts ${String(at + 1)}`,
    props: {
      cell: { row: 0, col: at },
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "column", gap: "{gap.related}", padding: flat, align: "top-left" },
    },
    children: facts.map(({ label, value }, at) =>
      kit.part("key-value", { name: `Fact: ${keys[first + at]!}`, key: label, value, treatment: "inline" }),
    ),
  }
}

export const profile = defineBlock({
  name: "profile",
  need: "show",
  purpose: "Introduce one person or one organisation with its picture and a few key facts as labels and values.",
  guidance: `Give one subject: a person (subjectKind person, shown in a circle) or an organisation (subjectKind organisation, shown by its logo). Give picture only for a real photo of the person or the organisation's own logo; without one, a person shows initials and an organisation its name. Give three to ${String(profileRules.most)} facts that help the audience judge the subject for this slide, each a short label and its value with its unit or currency ("Revenue 2025", "€4.2bn"), and the year or "as of" date for a figure that changes. A fact with no value is dropped. Seven or more facts sit in two columns. For several people use team-grid.`,
  layout: "grid",
  minimum: { w: "{sizing.profile.minimum.w}" },
  props: {
    subject: filled("Christina Koch", "the person's or organisation's name"),
    subjectKind: choice(["person", "organisation"], "person"),
    role: text("Mission specialist, Artemis II"),
    picture: picture(),
    facts: items(
      ["label", "value"],
      [
        { label: "Longest single flight", value: "328 days" },
        { label: "Spacewalks", value: "6, for 42 h 15 min in all" },
        { label: "Time in space", value: "338 days over two flights" },
        { label: "Farthest from Earth", value: "252,756 miles, on Artemis II" },
        { label: "Selected by NASA", value: "2013" },
      ],
      { min: 1, max: 16 },
    ),
  },
  renamed: { kind: "subjectKind" },
  variants: [],
  build: ({ subject, subjectKind, role, picture: shown, facts }, kit) => {
    const listed = factsOf(facts)
    const keys = keysOf(listed.map(({ label }) => label))
    const split = listed.length > profileRules.oneColumn ? Math.ceil(listed.length / 2) : listed.length
    const columns = [listed.slice(0, split), listed.slice(split)].filter((part) => part.length > 0)
    return {
      type: "frame",
      name: "Profile",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.statement.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "row", gap: "{gap.section}", padding: flat, align: "top-left", wrap: true },
      },
      children: [
        pictureOf(kit, subjectKind, subject, shown),
        {
          type: "frame",
          name: "About",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "top-left" },
          },
          children: [
            {
              type: "frame",
              name: "Who",
              props: {
                sizing: { w: "fill", h: "hug" },
                layout: { mode: "column", gap: "{space.100}", padding: flat, align: "top-left" },
              },
              children: [
                kit.part("header", { name: "Name", text: subject }),
                ...(role.trim() === "" ? [] : [kit.part("label", { name: "Role", text: role, emphasis: "muted" })]),
              ],
            },
            {
              type: "frame",
              name: "Facts",
              props: {
                sizing: { w: "fill", h: "hug" },
                layout: {
                  mode: "grid",
                  columns: columns.map(() => ({ fr: 1 })),
                  rows: ["hug"],
                  gap: "{gap.section}",
                  padding: flat,
                },
              },
              children: columns.map((part, at) => columnOf(kit, part, keys, at * split, at)),
            },
          ],
        },
      ],
    }
  },
  advice: "Keep fewer facts, or shorten their values.",
})
