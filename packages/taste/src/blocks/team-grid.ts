import { BlockPropertyError, type Entry, filled, keysOf, picture, records, text, counts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"

export const teamRules = counts({ fewest: 2, oneRow: 5, most: 10, listed: 16 })

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

type Member = { readonly name: string; readonly role: string; readonly detail: string; readonly picture: string }

const refuse = (note: string): never => {
  throw new BlockPropertyError("people", `team-grid: ${note}`)
}

function membersOf(people: readonly Entry[]): readonly Member[] {
  if (people.length < teamRules.fewest)
    refuse("give two people or more. One person, with room for facts, goes in a profile.")
  if (people.length > teamRules.most)
    refuse(
      `${String(people.length)} people are too many to recognise. Show the ${String(teamRules.most)} who lead, and list the rest by name in a table or the presenter notes.`,
    )
  return people.map(({ name = "", role = "", detail = "", picture = "" }, at) => {
    if (role.trim() === "")
      refuse(`give ${name.trim() || `person ${String(at + 1)}`} a role: what they do on this work.`)
    return { name: name.trim(), role: role.trim(), detail: detail.trim(), picture }
  })
}

function personOf(kit: Kit, member: Member, key: string, at: number, columns: number, size: "large" | "medium"): Child {
  const name = `Person: ${key}`
  return kit.part(
    "tile",
    { name, surface: "clear" },
    {
      cell: { row: Math.floor(at / columns), col: at % columns },
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "column", gap: "{space.300}", padding: flat, align: "top-center" },
      children: [
        kit.part("avatar", { name: `${name} photo`, person: member.name, picture: member.picture, size }),
        {
          type: "frame",
          name: `${name} words`,
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "column", gap: "{space.050}", padding: flat, align: "top-center" },
          },
          children: [
            kit.part("header", { name: `${name} name`, text: member.name, size: "smaller", align: "center" }),
            kit.part("label", {
              name: `${name} role`,
              text: member.role,
              size: "caption",
              align: "center",
            }),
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
          ],
        },
      ],
    },
  )
}

export const teamGrid = defineBlock({
  name: "team-grid",
  need: "show",
  purpose: "Introduce the people behind the work as equal photos, each with the name and role beneath.",
  guidance: `Give two to ${String(teamRules.most)} people, the lead first, then one order the audience can see (seniority, or the order of the work). Give each a role that says what they do on this work, and an optional detail that says why they suit it ("Former chief of the astronaut office"), every detail in the same form. Give picture for a real photo of that person; a person without one shows initials, so give photos for all or for none. Up to five people sit in one row, six to ten in two. One person goes in profile; more than ten in a table.`,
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
  },
  variants: [],
  build: ({ title, people }, kit) => {
    const members = membersOf(people)
    const columns = members.length <= teamRules.oneRow ? members.length : Math.ceil(members.length / 2)
    const rows = Math.ceil(members.length / columns)
    const size = rows === 1 ? "large" : "medium"
    const keys = keysOf(members.map(({ name }) => name))
    return {
      type: "frame",
      name: "Team grid",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.section}", padding: flat, align: "top-left" },
      },
      children: [
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
        {
          type: "frame",
          name: "People",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: {
              mode: "grid",
              columns: Array.from({ length: columns }, () => ({ fr: 1 })),
              rows: Array.from({ length: rows }, () => "hug" as const),
              gap: "{gap.section}",
              padding: flat,
            },
          },
          children: members.map((member, at) => personOf(kit, member, keys[at]!, at, columns, size)),
        },
      ],
    }
  },
  advice: "Show fewer people, or shorten their roles and details.",
})
