import {
  itemOrder,
  type ListMarker,
  BlockPropertyError,
  choice,
  filled,
  keysOf,
  list,
  picture,
  counts,
} from "../block-props.js"
import type { LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"
import { none } from "./table.js"

const limit = counts({ most: 3, listed: 16 })
const split = "Move more needs to a findings-and-implications block."
const points = (caption: string, words: readonly string[], kit: Kit, marker: ListMarker): LayoutFrame => {
  const keys = keysOf(words)
  return {
    type: "frame",
    name: caption,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "column", gap: "{space.050}", padding: none, align: "top-left" },
    },
    children: [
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
    ],
  }
}

export const persona = defineBlock({
  name: "persona",
  need: "show",
  purpose: "Show the design needs of one typical user through a fictional person.",
  guidance:
    "Name one realistic fictional user and their role. Say what brings them to the product. Give up to three specific goals and three frustrations that would affect what you build. Add a portrait only when you have one for the persona. Use tentative for an illustrative persona. Use research-based when research supports it. Use findings-and-implications for more needs.",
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
      `one to three short goals. ${split}`,
    ),
    frustrations: list(
      filled(""),
      ["Finding a free bay by radio", "Relaying the same change to two teams"],
      limit.listed,
      `one to three short frustrations. ${split}`,
    ),
    marker: itemOrder(),
  },
  variants: [],
  build: ({ person, role, context, picture, status, goals, frustrations, marker }, kit) => {
    for (const [field, items] of Object.entries({ goals, frustrations })) {
      if (items.length === 0 || items.length > limit.most)
        throw new BlockPropertyError(field, `persona: give one to three ${field}. ${split}`)
    }
    const portrait = kit.part(
      "picture-mask",
      { name: "Portrait", shape: "circle", picture },
      {
        box: {
          x: 0,
          y: 0,
          w: "{part.avatar.size.large}",
          h: "{part.avatar.size.large}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "fixed" },
      },
    )
    return kit.part(
      "card",
      { name: "Persona", corners: "round" },
      {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.persona.w}",
          h: "{layout.region.persona.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "hug" },
        layout: {
          mode: "row",
          gap: "{gap.section}",
          padding: { t: "{inset.card}", r: "{inset.card}", b: "{inset.card}", l: "{inset.card}" },
          align: "top-left",
        },
        children: [
          portrait,
          {
            type: "frame",
            name: "Profile",
            props: {
              sizing: { w: "fill", h: "hug" },
              layout: { mode: "column", gap: "{gap.group}", padding: none, align: "top-left" },
            },
            children: [
              {
                type: "frame",
                name: "Identity",
                props: {
                  sizing: { w: "fill", h: "hug" },
                  layout: { mode: "column", gap: "{space.050}", padding: none, align: "top-left" },
                },
                children: [
                  kit.part("label", {
                    name: "Status",
                    text: status === "tentative" ? "Illustrative persona" : "Research-based persona",
                    size: "caption",
                    emphasis: "muted",
                  }),
                  kit.part("header", { name: "Name", text: person, lastWords: "together" }),
                  kit.part("label", { name: "Role", text: role, size: "small" }),
                  kit.part("label", { name: "Context", text: context, size: "minor" }),
                ],
              },
              points("Goals", goals, kit, marker),
              points("Frustrations", frustrations, kit, marker),
            ],
          },
        ],
      },
    )
  },
  advice: split,
})
