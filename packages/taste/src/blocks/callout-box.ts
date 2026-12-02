import { itemOrder, BlockPropertyError, filled, text, counts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ words: 50, points: 3 })
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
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
  need: "state",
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
    if (lines.length > rules.points || wordsIn(note) > rules.words)
      throw new BlockPropertyError(
        "note",
        "callout-box: a callout holds up to three short sentences or points, fifty words at most. Move the detail to a footnote, the speaker notes or an appendix slide.",
      )
    const said: Child =
      lines.length === 1
        ? kit.part("note", { name: "Note", text: lines[0]! })
        : kit.part("list-item", { name: "Note", text: lines.join("\n"), size: "small", marker })
    const words: Child = {
      type: "frame",
      name: "Words",
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "column", gap: "{space.100}", padding: flat, align: "top-left" },
      },
      children: [kit.part("label", { name: "Kind", text: label.trim(), size: "subheading" }), said],
    }
    return kit.part(
      "titled-box",
      { name: "Callout box", title: label, treatment: "inset" },
      {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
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
