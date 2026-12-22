import {
  advise,
  BlockPropertyError,
  type Entry,
  choice,
  filled,
  picture,
  records,
  text,
  keysOf,
  counts,
} from "../../../tree/index.js"
import { type Child, columnFrame, gridFrame, noPadding, originBox, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { personFaces, personMark, type PersonFace } from "../../../families/peeps/index.js"

export const contactRules = counts({ most: 12, listed: 16, fewColumns: 3, manyColumns: 4, manyFrom: 7 })
const faceSizes = ["large", "medium", "small"] as const

const refuse = (note: string): never => {
  throw new BlockPropertyError("people", `contact: ${note}`)
}

type Person = {
  readonly name: string
  readonly role: string
  readonly lines: readonly { readonly key: string; readonly value: string }[]
  readonly picture: string
}

function personOf(entry: Entry, at: number): Person {
  const name = (entry.name ?? "").trim()
  if (name === "") refuse(`give every person a name; person ${String(at + 1)} has none.`)
  const lines = ["phone", "email"].flatMap((key) => {
    const value = (entry[key] ?? "").trim()
    return value === "" ? [] : [{ key, value }]
  })
  if (lines.length === 0)
    advise(
      `people.${String(at)}`,
      "block-form",
      `${name} has no phone number or email address. Give one, or leave out a person no one can reach.`,
    )
  return { name, role: (entry.role ?? "").trim(), lines, picture: entry.picture ?? "" }
}

function card(
  kit: Kit,
  person: Person,
  key: string,
  at: number,
  columns: number,
  size: (typeof faceSizes)[number],
  face: PersonFace,
): Child {
  const label = `Person: ${key}`
  const roomy = size === "large"
  const words = columnFrame(
    `${label} words`,
    { sizing: { w: "fill", h: "hug" }, gap: roomy ? "{gap.group}" : "{gap.related}" },
    [
      columnFrame(`${label} who`, { sizing: { w: "fill", h: "hug" } }, [
        kit.part("header", { name: `${label} name`, text: person.name, size: "smaller" }),
        ...(person.role === ""
          ? []
          : [kit.part("label", { name: `${label} role`, text: person.role, size: "caption", emphasis: "muted" })]),
      ]),
      ...(person.lines.length === 0
        ? []
        : [
            columnFrame(
              `${label} reach`,
              { sizing: { w: "fill", h: "hug" }, gap: roomy ? "{space.100}" : 0 },
              person.lines.map(({ key, value }, index) =>
                kit.part("key-value", {
                  name: `${label} line ${String(index + 1)}`,
                  key,
                  value,
                  treatment: "contact-value",
                }),
              ),
            ),
          ]),
    ],
  )
  const profile = rowFrame(
    label,
    {
      cell: { row: Math.floor(at / columns), col: at % columns },
      sizing: { w: "fill", h: "hug" },
      gap: "{space.400}",
      padding: roomy ? { ...noPadding, t: "{gap.group}" } : noPadding,
      wrap: true,
    },
    [personMark(kit, `${label} face`, person.name, size, person.picture, face), words],
  )
  return roomy
    ? kit.part("rule", { name: label, emphasis: "muted" }, { ...profile.props, children: profile.children })
    : profile
}

export const contact = defineBlock({
  name: "contact",
  evidence: ["Names, photos and roles"],
  purpose: "Close a deck with the people to contact, each with role, phone and email.",
  guidance: `Give each person a name, a role and at least a phone number or an email address, every phone number in one style. Give picture only for a real photo of that person; others show a drawn bust. Set face to "initials" to show initials instead of the drawn bust. A picture stays the photo. List at most ${String(contactRules.most)} people, and nine or more only on a wide slide; for more, give the team's shared address as one entry.`,
  layout: "grid",
  minimum: { w: "{sizing.contact.minimum.w}" },
  props: {
    title: text("Contact the team"),
    people: records(
      { name: filled("Maya Chen"), role: text(""), email: text(""), phone: text(""), picture: picture() },
      [
        { name: "Maya Chen", role: "Engagement partner", phone: "+44 20 7946 0321", email: "maya@fathom.example" },
        { name: "Sam Okafor", role: "Operations lead", phone: "+44 20 7946 0784", email: "sam@fathom.example" },
        { name: "Lena Berg", role: "Finance lead", phone: "+44 20 7946 0562", email: "lena@fathom.example" },
      ],
      { min: 1, max: contactRules.listed },
    ),
    face: choice(personFaces, "bust"),
  },
  savedDefaults: { face: "initials" },
  variants: [],
  build: ({ title, people, face }, kit) => {
    if (people.length > contactRules.most)
      advise(
        "people",
        "block-count",
        `${String(people.length)} people are more than the ${String(contactRules.most)} a contact slide reads well with. Give the team's shared address as one entry.`,
      )
    const listed = people.map(personOf)
    const columns = listed.length >= contactRules.manyFrom ? contactRules.manyColumns : contactRules.fewColumns
    const rows = Math.ceil(listed.length / columns)
    const size = faceSizes[rows - 1] ?? "small"
    return columnFrame(
      "Contact",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.group}" },
      [
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title })]),
        gridFrame(
          "People",
          {
            sizing: { w: "fill", h: "hug" },
            columns: Array.from({ length: columns }, () => ({ fr: 1 })),
            rows: Array.from({ length: rows }, () => "hug" as const),
            gap: "{gap.section}",
          },
          keysOf(listed.map(({ name }) => name)).map((key, at) => card(kit, listed[at]!, key, at, columns, size, face)),
        ),
      ],
    )
  },
  advice: "List fewer people, or give a team address for the rest.",
})
