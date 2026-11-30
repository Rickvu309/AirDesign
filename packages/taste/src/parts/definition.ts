import { emphasis, emphases, filled, text } from "../block-props.js"
import { definePart } from "./define-part.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const opening = /^["'“‘«]/u
const named = /^sources?:\s*/iu

export const definition = definePart({
  name: "definition",
  group: "text",
  tier: "compound",
  props: {
    name: text("Definition"),
    term: filled("NRR"),
    spelled: text("Net revenue retention"),
    meaning: filled(
      "The share of last year’s recurring revenue that the same customers still pay a year later, after upgrades, downgrades and cancellations. Above 100% means the base grows with no new customers.",
    ),
    source: text(""),
    emphasis,
  },
  variants: emphases,
  settings: { gap: "{part.definition.gap}", spelled: "{part.definition.spelled}" },
  build: ({ name, term, spelled, meaning, source, emphasis }, settings, kit) => {
    const borrowed = source.trim()
    const words = meaning.trim()
    const said = borrowed === "" || opening.test(words) ? words : `“${words}”`
    const muted = emphasis === "muted" ? "muted" : "default"
    const termed = kit.part("header", { name: `${name} term`, text: term.trim(), emphasis, lastWords: "together" })
    const title =
      spelled.trim() === ""
        ? termed
        : {
            type: "frame" as const,
            name: `${name} title`,
            props: {
              sizing: { w: "fill", h: "hug" } as const,
              layout: { mode: "column", gap: settings.spelled, padding: flat, align: "top-left" } as const,
            },
            children: [termed, kit.part("caption", { name: `${name} spelled`, text: spelled.trim(), emphasis: muted })],
          }
    return {
      type: "frame",
      name,
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "column", gap: settings.gap, padding: flat, align: "top-left" },
      },
      children: [
        title,
        kit.part("label", { name: `${name} meaning`, text: said, emphasis: muted }),
        ...(borrowed === ""
          ? []
          : [
              kit.part("label", {
                name: `${name} source`,
                text: `Source: ${borrowed.replace(named, "")}`,
                size: "caption",
                emphasis: "muted",
              }),
            ]),
      ],
    }
  },
})
