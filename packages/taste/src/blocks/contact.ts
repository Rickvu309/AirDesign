import type { Theme, TreeNode, Variables } from "@airdesign/doom"

import { BlockPropertyError, blockRules, type Entry, filled, keysOf, picture, records, text } from "../block-props.js"
import type { Child } from "../block-tree.js"
import type { Kit } from "../parts/definition.js"
import { defineBlock } from "./definition.js"
import { laidOut } from "./laid-out.js"

export const contactRules = blockRules({ most: 12, fewColumns: 3, manyColumns: 4, manyFrom: 7 })

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const faceSizes = ["large", "medium", "small"] as const

const refuse = (note: string): never => {
  throw new BlockPropertyError("people", `contact: ${note}`)
}

type Person = {
  readonly name: string
  readonly role: string
  readonly lines: readonly string[]
  readonly picture: string
}

function personOf(entry: Entry, at: number): Person {
  const name = (entry.name ?? "").trim()
  if (name === "") refuse(`give every person a name; person ${String(at + 1)} has none.`)
  const lines = [entry.phone, entry.email].map((line) => (line ?? "").trim()).filter((line) => line !== "")
  if (lines.length === 0)
    refuse(
      `give ${name} a phone number or an email address. A person no one can reach does not belong on a contact slide.`,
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
): Child {
  const label = `Person: ${key}`
  const words: Child = {
    type: "frame",
    name: `${label} words`,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "column", gap: "{gap.related}", padding: flat, align: "top-left" },
    },
    children: [
      {
        type: "frame",
        name: `${label} who`,
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
        },
        children: [
          kit.part("header", { name: `${label} name`, text: person.name, size: "smaller" }),
          ...(person.role === ""
            ? []
            : [kit.part("label", { name: `${label} role`, text: person.role, size: "caption", emphasis: "muted" })]),
        ],
      },
      {
        type: "frame",
        name: `${label} reach`,
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
        },
        children: person.lines.map((line, index) =>
          kit.part("label", { name: `${label} line ${String(index + 1)}`, text: line, size: "caption" }),
        ),
      },
    ],
  }
  return {
    type: "frame",
    name: label,
    props: {
      cell: { row: Math.floor(at / columns), col: at % columns },
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "row", gap: "{space.400}", padding: flat, align: "top-left", wrap: true },
    },
    children: [
      kit.part("avatar", {
        name: `${label} face`,
        person: person.name,
        picture: person.picture,
        size,
        emphasis: person.picture === "" ? "muted" : "default",
      }),
      words,
    ],
  }
}

function fitContact(tree: TreeNode, theme: Theme, variables: Variables) {
  const room = Number(variables["layout.region.body.h"])
  const drawn = laidOut(tree, theme, room)
  if (drawn !== undefined && drawn.box.h > room)
    refuse(
      `these people need ${String(Math.ceil(drawn.box.h))} px and a slide's body holds ${String(Math.floor(room))} px. List fewer people, or give a team address for the rest.`,
    )
}

export const contact = defineBlock({
  name: "contact",
  need: "show",
  purpose: "Close a deck with the people to contact, each with role, phone and email.",
  guidance: `Give each person a name, a role and at least a phone number or an email address, every phone number in one style. Give picture only for a real photo of that person; others show their initials. List at most ${String(contactRules.most)} people, and nine or more only on a wide slide; for more, give the team's shared address as one entry.`,
  layout: "grid",
  minimum: blockRules({ w: 900 }),
  props: {
    people: records(
      { name: filled("Maya Chen"), role: text(""), email: text(""), phone: text(""), picture: picture() },
      [
        { name: "Maya Chen", role: "Engagement partner", phone: "+44 20 7946 0321", email: "maya@fathom.example" },
        { name: "Sam Okafor", role: "Operations lead", phone: "+44 20 7946 0784", email: "sam@fathom.example" },
        { name: "Lena Berg", role: "Finance lead", phone: "+44 20 7946 0562", email: "lena@fathom.example" },
      ],
      { min: 1, max: contactRules.most },
    ),
  },
  variants: [],
  build: ({ people }, kit) => {
    const listed = people.map(personOf)
    const columns = listed.length >= contactRules.manyFrom ? contactRules.manyColumns : contactRules.fewColumns
    const rows = Math.ceil(listed.length / columns)
    const size = faceSizes[rows - 1] ?? "small"
    return {
      type: "frame",
      name: "Contact",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: {
          mode: "grid",
          columns: Array.from({ length: columns }, () => ({ fr: 1 })),
          rows: Array.from({ length: rows }, () => "hug" as const),
          gap: "{gap.section}",
          padding: flat,
        },
      },
      children: keysOf(listed.map(({ name }) => name)).map((key, at) => card(kit, listed[at]!, key, at, columns, size)),
    }
  },
  fit: fitContact,
})
