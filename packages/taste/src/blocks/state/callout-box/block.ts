import { itemOrder, advise, BlockPropertyError, filled, text, counts } from "../../../tree/index.js"
import { type Child, columnFrame, originBox } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ words: 50, points: 3 })
const iconName = /^([a-z0-9-]+\/)?[a-z0-9-]{1,60}$/u
const around = { t: "{space.300}", r: "{space.300}", b: "{space.300}", l: "{space.300}" } as const

const wordsIn = (said: string) => said.split(/\s+/).filter((word) => word !== "").length
const linesOf = (said: string) =>
  said
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")

export const calloutBox = defineBlock({
  name: "callout-box",
  evidence: ["Assumptions or a caveat that qualifies the decision"],
  purpose: "Flag a caveat or a key fact beside the content it qualifies.",
  guidance:
    'Place one callout box on a slide, next to the content it qualifies; a box alone on a slide is a statement. Open with the kind of note, such as Note, Caveat or Important, then the note in up to three short sentences or three points, one a line, fifty words at most. Keep a number inside its sentence; a number that is the slide\'s message belongs in the kpi block. An icon is optional: give one Lucide name, such as triangle-alert, or "" for none.',
  layout: "sequence",
  minimum: { w: "{sizing.calloutBox.minimum.w}" },
  props: {
    label: filled("Caveat", "the word that says what kind of note this is, such as Note, Caveat or Important"),
    note: text(
      "Q4 26 is an estimate from October and November sales. Every quarter leaves out the Lyon store, sold in March 2025.",
      "the note: up to three short sentences, or up to three points, one a line",
    ),
    icon: {
      type: 'a Lucide icon name, such as triangle-alert, or "" for none',
      default: "",
      accepts: (value: unknown): value is string => typeof value === "string" && (value === "" || iconName.test(value)),
    },
    marker: itemOrder(),
  },
  variants: [],
  build: ({ label, note, icon: symbol, marker }, kit) => {
    const lines = linesOf(note)
    if (lines.length === 0)
      throw new BlockPropertyError(
        "note",
        "callout-box: give the note its words. A box with only its label says nothing.",
      )
    if (lines.length > rules.points)
      advise(
        "note",
        "block-count",
        `${String(lines.length)} points are more than the ${String(rules.points)} a callout reads well with. Keep the ones that qualify the content, and move the rest to a footnote, the presenter notes or an appendix slide.`,
      )
    if (wordsIn(note) > rules.words)
      advise(
        "note",
        "block-words",
        `the note has ${String(wordsIn(note))} words, and a callout reads best at ${String(rules.words)} or fewer. Move the detail to a footnote, the presenter notes or an appendix slide.`,
      )
    const said: Child =
      lines.length === 1
        ? kit.part("note", { name: "Note", text: lines[0]! })
        : kit.part("list-item", { name: "Note", text: lines.join("\n"), size: "small", marker })
    const words: Child = columnFrame("Words", { sizing: { w: "fill", h: "hug" }, gap: "{space.100}" }, [
      kit.part("label", { name: "Kind", text: label.trim(), size: "subheading" }),
      said,
    ])
    return kit.part(
      "titled-box",
      { name: "Callout box", title: label, treatment: "inset" },
      {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "row", gap: "{space.200}", padding: around, align: "top-left" },
        children: [
          ...(symbol.trim() === ""
            ? []
            : [kit.part("icon-badge", { name: "Icon", icon: symbol.trim(), size: "small" })]),
          words,
        ],
      },
    )
  },
})
