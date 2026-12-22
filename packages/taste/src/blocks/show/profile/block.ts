import {
  advise,
  BlockPropertyError,
  choice,
  filled,
  type Item,
  items,
  keysOf,
  picture,
  text,
  counts,
} from "../../../tree/index.js"
import { type Child, columnFrame, gridFrame, originBox, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { personFaces, personMark, type PersonFace } from "../../../families/peeps/index.js"

export const profileRules = counts({ fewest: 3, oneColumn: 6, most: 9 })
type Fact = Item<"label" | "value">

const refuse = (note: string): never => {
  throw new BlockPropertyError("facts", `profile: ${note}`)
}

function factsOf(facts: readonly Fact[]): readonly Fact[] {
  const given = facts.filter(({ value }) => value.trim() !== "")
  if (given.length === 0) refuse("give the facts the point needs, each a short label and its value.")
  if (given.length < profileRules.fewest)
    advise(
      "facts",
      "block-count",
      `${String(given.length)} ${given.length === 1 ? "fact makes" : "facts make"} a thin profile; it reads best with three or more. A name with fewer facts fits a caption.`,
    )
  if (given.length > profileRules.most)
    advise(
      "facts",
      "block-count",
      `${String(given.length)} facts are more than the ${String(profileRules.most)} a profile reads well with. Keep those the point needs, and move the rest to a table.`,
    )
  given.forEach(({ label }, at) => {
    if (label.trim() === "") refuse(`give fact ${String(at + 1)} a label, such as Founded.`)
  })
  return given
}

function pictureOf(kit: Kit, kind: "person" | "organisation", subject: string, shown: string, face: PersonFace): Child {
  if (kind === "person") return personMark(kit, "Picture", subject, "large", shown, face)
  return kit.part("logo", { name: "Picture", company: subject, picture: shown })
}

function columnOf(kit: Kit, facts: readonly Fact[], keys: readonly string[], first: number, at: number): Child {
  return columnFrame(
    `Facts ${String(at + 1)}`,
    { cell: { row: 0, col: at }, sizing: { w: "fill", h: "hug" }, gap: "{gap.related}" },
    facts.map(({ label, value }, at) =>
      kit.part("key-value", { name: `Fact: ${keys[first + at]!}`, key: label, value, treatment: "inline" }),
    ),
  )
}

export const profile = defineBlock({
  name: "profile",
  evidence: ["Names, photos and roles"],
  purpose: "Introduce one person or one organisation with its picture and a few key facts as labels and values.",
  guidance: `Give one subject: a person (subjectKind person) or an organisation (subjectKind organisation, shown by its logo). Give picture only for a real photo of the person or the organisation's own logo; without one, a person shows a drawn bust and an organisation its name. Set face to "initials" to show initials instead of the drawn bust. A picture stays the photo. Give three to ${String(profileRules.most)} facts that help the audience judge the subject for this slide, each a short label and its value with its unit or currency ("Revenue 2025", "€4.2bn"), and the year or "as of" date for a figure that changes. A fact with no value is dropped. Seven or more facts sit in two columns. For several people use team-grid.`,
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
        { label: "Spacewalks as of 2026", value: "6, 42 h 15 min in all" },
        { label: "Time in space as of 2026", value: "338 days, two flights" },
        { label: "Farthest from Earth", value: "252,756 miles, on Artemis II" },
        { label: "Selected by NASA", value: "2013" },
      ],
      { min: 1, max: 16 },
    ),
    face: choice(personFaces, "bust"),
  },
  savedDefaults: { face: "initials" },
  renamed: { kind: "subjectKind" },
  variants: [],
  build: ({ subject, subjectKind, role, picture: shown, facts, face }, kit) => {
    const listed = factsOf(facts)
    const keys = keysOf(listed.map(({ label }) => label))
    const split = listed.length > profileRules.oneColumn ? Math.ceil(listed.length / 2) : listed.length
    const columns = [listed.slice(0, split), listed.slice(split)].filter((part) => part.length > 0)
    return rowFrame(
      "Profile",
      {
        box: originBox("{layout.region.statement.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        gap: "{gap.section}",
        wrap: true,
      },
      [
        pictureOf(kit, subjectKind, subject, shown, face),
        columnFrame("About", { sizing: { w: "fill", h: "hug" }, gap: "{gap.group}" }, [
          columnFrame("Who", { sizing: { w: "fill", h: "hug" }, gap: "{space.100}" }, [
            kit.part("header", { name: "Name", text: subject }),
            ...(role.trim() === "" ? [] : [kit.part("label", { name: "Role", text: role, emphasis: "muted" })]),
          ]),
          gridFrame(
            "Facts",
            {
              sizing: { w: "fill", h: "hug" },
              columns: columns.map(() => ({ fr: 1 })),
              rows: ["hug"],
              gap: "{gap.section}",
            },
            columns.map((part, at) => columnOf(kit, part, keys, at * split, at)),
          ),
        ]),
      ],
    )
  },
  advice: "Keep fewer facts, or shorten their values.",
})
