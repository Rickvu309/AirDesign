import {
  advise,
  BlockPropertyError,
  type Entry,
  choice,
  filled,
  keysOf,
  picture,
  records,
  text,
  counts,
} from "../../../tree/index.js"
import { type Child, columnFrame, gridFrame, noPadding, originBox } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { personFaces, personMark, type PersonFace } from "../../../families/peeps/index.js"

export const teamRules = counts({ fewest: 2, oneRow: 5, most: 10, listed: 16 })
type Member = { readonly name: string; readonly role: string; readonly detail: string; readonly picture: string }

const refuse = (note: string): never => {
  throw new BlockPropertyError("people", `team-grid: ${note}`)
}

function membersOf(people: readonly Entry[]): readonly Member[] {
  if (people.length < teamRules.fewest)
    advise("people", "block-count", "one person makes a thin grid. Use a profile, which has room for facts.")
  if (people.length > teamRules.most)
    advise(
      "people",
      "block-count",
      `${String(people.length)} people are more than the ${String(teamRules.most)} an audience recognises. Show those who lead, and list the rest by name in a table or the presenter notes.`,
    )
  return people.map(({ name = "", role = "", detail = "", picture = "" }, at) => {
    if (name.trim() === "") refuse(`give person ${String(at + 1)} a name.`)
    if (role.trim() === "")
      advise(`people.${String(at)}.role`, "block-form", `${name.trim()} has no role. Say what they do on this work.`)
    return { name: name.trim(), role: role.trim(), detail: detail.trim(), picture }
  })
}

function personOf(
  kit: Kit,
  member: Member,
  key: string,
  at: number,
  columns: number,
  size: "large" | "medium",
  face: PersonFace,
): Child {
  const name = `Person: ${key}`
  return kit.part(
    "tile",
    { name, surface: "clear" },
    {
      cell: { row: Math.floor(at / columns), col: at % columns },
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "column", gap: "{space.300}", padding: noPadding, align: "top-center" },
      children: [
        personMark(kit, `${name} photo`, member.name, size, member.picture, face),
        columnFrame(`${name} words`, { sizing: { w: "fill", h: "hug" }, gap: "{space.050}", align: "top-center" }, [
          kit.part("header", { name: `${name} name`, text: member.name, size: "smaller", align: "center" }),
          ...(member.role === ""
            ? []
            : [
                kit.part("label", {
                  name: `${name} role`,
                  text: member.role,
                  size: "caption",
                  align: "center",
                }),
              ]),
          ...(member.detail === ""
            ? []
            : [
                kit.part("caption", {
                  name: `${name} detail`,
                  text: member.detail,
                  size: "compact",
                  align: "center",
                }),
              ]),
        ]),
      ],
    },
  )
}

export const teamGrid = defineBlock({
  name: "team-grid",
  evidence: ["Names, photos and roles"],
  purpose: "Introduce the people behind the work as equal photos, each with the name and role beneath.",
  guidance: `Give two to ${String(teamRules.most)} people, the lead first, then one order the audience can see (seniority, or the order of the work). Give each a role that says what they do on this work, and an optional detail that says why they suit it ("Former chief of the astronaut office"), every detail in the same form. Give picture for a real photo of that person; a person without one shows a drawn bust, so give photos for all or for none. Set face to "initials" to show initials instead of the drawn bust. A picture stays the photo. Up to five people sit in one row, six to ten in two. One person goes in profile; more than ten in a table.`,
  layout: "grid",
  minimum: { w: "{sizing.teamGrid.minimum.w}" },
  props: {
    title: text("Four astronauts flew Artemis II around the Moon", titleMeaning),
    people: records(
      { name: filled("Reid Wiseman"), role: text(""), detail: text(""), picture: picture() },
      [
        { name: "Reid Wiseman", role: "Commander", detail: "Former chief of NASA’s Astronaut Office" },
        { name: "Victor Glover", role: "Pilot", detail: "Pilot of SpaceX Crew-1, 168 days in space" },
        { name: "Christina Koch", role: "Mission specialist", detail: "Longest single flight by a woman, 328 days" },
        { name: "Jeremy Hansen", role: "Mission specialist", detail: "First Canadian to lead a NASA astronaut class" },
      ],
      { min: 1, max: teamRules.listed },
    ),
    face: choice(personFaces, "bust"),
  },
  savedDefaults: { face: "initials" },
  variants: [],
  build: ({ title, people, face }, kit) => {
    const members = membersOf(people)
    const columns = members.length <= teamRules.oneRow ? members.length : Math.ceil(members.length / 2)
    const rows = Math.ceil(members.length / columns)
    const size = rows === 1 ? "large" : "medium"
    const keys = keysOf(members.map(({ name }) => name))
    return columnFrame(
      "Team grid",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.section}" },
      [
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
        gridFrame(
          "People",
          {
            sizing: { w: "fill", h: "hug" },
            columns: Array.from({ length: columns }, () => ({ fr: 1 })),
            rows: Array.from({ length: rows }, () => "hug" as const),
            gap: "{gap.section}",
          },
          members.map((member, at) => personOf(kit, member, keys[at]!, at, columns, size, face)),
        ),
      ],
    )
  },
  advice: "Show fewer people, or shorten their roles and details.",
})
