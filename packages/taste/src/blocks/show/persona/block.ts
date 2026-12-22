import {
  itemOrder,
  type ListMarker,
  advise,
  BlockPropertyError,
  choice,
  filled,
  keysOf,
  list,
  picture,
  counts,
} from "../../../tree/index.js"
import { type LayoutFrame, columnFrame, originBox, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { personFaces, personMark } from "../../../families/peeps/index.js"
import { none } from "../../../families/tables/index.js"

const limit = counts({ most: 3, listed: 16 })
const split = "Move more needs to a findings-and-implications block."
const points = (caption: string, words: readonly string[], kit: Kit, marker: ListMarker): LayoutFrame => {
  const keys = keysOf(words)
  return columnFrame(caption, { sizing: { w: "fill", h: "hug" }, gap: "{space.050}", padding: none }, [
    kit.part("header", { name: `${caption} heading`, text: caption, size: "smaller" }),
    ...words.map((text, at) =>
      kit.part("list-item", {
        name: `Need: ${keys[at]!}`,
        text,
        size: "small",
        lastWords: "together",
        marker,
        startAt: at + 1,
      }),
    ),
  ])
}

export const persona = defineBlock({
  name: "persona",
  evidence: ["Stakeholder influence or a representative user's needs"],
  purpose: "Show the design needs of one typical user through a fictional person.",
  guidance:
    'Name one realistic fictional user and their role. Say what brings them to the product. Give up to three specific goals and three frustrations that would affect what you build. Give picture only for a real portrait; without one, the person shows a drawn bust. Set face to "initials" to show initials instead of the drawn bust. A picture stays the photo. Use tentative for an illustrative persona. Use research-based when research supports it. Use findings-and-implications for more needs.',
  layout: "grid",
  minimum: { w: "{sizing.persona.minimum.w}", h: "{sizing.persona.minimum.h}" },
  props: {
    person: filled("Mara Ortiz"),
    role: filled("Warehouse dispatcher"),
    context: filled("Mara uses the dock scheduler on every shift as part of her job."),
    picture: picture(),
    status: choice(["tentative", "research-based"], "tentative"),
    goals: list(
      filled(""),
      ["See which bays are free", "Send drivers a new bay before arrival"],
      limit.listed,
      `one or more short goals, up to ${String(limit.most)} reading best. ${split}`,
    ),
    frustrations: list(
      filled(""),
      ["Finding a free bay by radio", "Relaying the same change to two teams"],
      limit.listed,
      `one or more short frustrations, up to ${String(limit.most)} reading best. ${split}`,
    ),
    marker: itemOrder(),
    face: choice(personFaces, "bust"),
  },
  savedDefaults: { face: "initials" },
  variants: [],
  build: ({ person, role, context, picture, status, goals, frustrations, marker, face }, kit) => {
    for (const [field, items] of Object.entries({ goals, frustrations })) {
      if (items.length === 0) throw new BlockPropertyError(field, `persona: give one to three ${field}.`)
      if (items.length > limit.most)
        advise(
          field,
          "block-count",
          `${String(items.length)} ${field} are more than the ${String(limit.most)} a persona reads well with. Keep those that change what you build. ${split}`,
        )
    }
    const long = Math.max(goals.length, frustrations.length) > limit.most
    const needs = () => [points("Goals", goals, kit, marker), points("Frustrations", frustrations, kit, marker)]
    const portrait = personMark(
      kit,
      "Portrait",
      person,
      "large",
      picture,
      face,
      picture === "" ? undefined : "portrait",
    )
    return kit.part(
      "card",
      { name: "Persona", corners: "round" },
      {
        box: originBox(long ? "{layout.region.statement.w}" : "{layout.region.persona.w}", "{layout.region.persona.h}"),
        sizing: { w: "fixed", h: "hug" },
        layout: {
          mode: "row",
          gap: "{gap.section}",
          padding: { t: "{inset.card}", r: "{inset.card}", b: "{inset.card}", l: "{inset.card}" },
          align: "top-left",
        },
        children: [
          portrait,
          columnFrame("Profile", { sizing: { w: "fill", h: "hug" }, gap: "{gap.group}", padding: none }, [
            columnFrame("Identity", { sizing: { w: "fill", h: "hug" }, gap: "{space.050}", padding: none }, [
              kit.part("tag", {
                name: "Status",
                text: status === "tentative" ? "Illustrative persona" : "Research-based persona",
                appearance: "inline",
                emphasis: "muted",
              }),
              kit.part("header", { name: "Name", text: person, lastWords: "together" }),
              kit.part("label", { name: "Role", text: role, size: "small" }),
              kit.part("label", { name: "Context", text: context, size: "minor" }),
            ]),
            ...(long
              ? [rowFrame("Needs", { sizing: { w: "fill", h: "hug" }, gap: "{gap.section}", padding: none }, needs())]
              : needs()),
          ]),
        ],
      },
    )
  },
  advice: split,
})
