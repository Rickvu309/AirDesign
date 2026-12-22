import {
  itemOrder,
  type ListMarker,
  advise,
  BlockPropertyError,
  filled,
  keysOf,
  text,
  counts,
  quote,
} from "../../../tree/index.js"
import { type Child, columnFrame, noPadding, originBox } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ setupSentences: 2, points: 3 })
const inside = { t: "{inset.text}", r: "{inset.text}", b: "{inset.text}", l: "{inset.text}" } as const
const framework = /^(situation|complication|resolution|s|c|r)\s*[:.]?$/iu

type Form = "across" | "down"
type Part = { readonly property: string; readonly label: string; readonly words: string; readonly lead: boolean }

const linesOf = (said: string) =>
  said
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")
const sentencesIn = (said: string) => said.split(/[.!?](?:\s|$)/u).filter((each) => each.trim() !== "").length

function checked(parts: readonly Part[]): readonly Part[] {
  for (const { property, label, words, lead } of parts) {
    if (words.trim() === "")
      throw new BlockPropertyError(
        property,
        `situation-complication-resolution: give the ${property}. Without all three parts this is a statement or a problem-and-solution block.`,
      )
    if (framework.test(label.trim()))
      advise(
        `${property}Label`,
        "block-form",
        `${quote(label.trim())} is the framework's name, not something the audience needs. Label the part with a plain role, such as "Today", "What has changed" or "What we propose", or with its own one-line message.`,
      )
    if (linesOf(words).length > rules.points)
      advise(
        property,
        "block-count",
        `the ${property} has ${String(linesOf(words).length)} points, more than the ${String(rules.points)} a part reads well with. Move the detail to the slides that follow.`,
      )
    if (!lead && linesOf(words).length === 1 && sentencesIn(words) > rules.setupSentences)
      advise(
        property,
        "block-words",
        `the ${property} has ${String(sentencesIn(words))} sentences, and it reads best with ${String(rules.setupSentences)}. Keep the facts the next part depends on.`,
      )
  }
  return parts
}

function wordsOf(kit: Kit, key: string, words: string, marker: ListMarker): Child {
  const lines = linesOf(words)
  return lines.length === 1
    ? kit.part("note", { name: `Text: ${key}`, text: lines[0]! })
    : kit.part("list-item", { name: `Text: ${key}`, text: lines.join("\n"), size: "small", marker })
}

const cellOf = (name: string, col: number, content: Child): Child =>
  columnFrame(name, { cell: { row: 0, col }, sizing: { w: "fill", h: "hug" } }, [content])

export const situationComplicationResolution = defineBlock({
  name: "situation-complication-resolution",
  evidence: ["A problem and a proposed solution"],
  purpose: "Open an argument: where we are, what has changed, what we propose.",
  guidance:
    "Write the situation as facts the audience already accepts, with no recommendation in it; the complication as what changed or is at risk, the reason to act now; and the resolution as an action someone can take. Keep the first two to two sentences each; the resolution carries the most words and the accent. Label the parts with plain roles or their own one-line messages, never Situation, Complication and Resolution. Up to three short points, one a line, may stand in for a part's sentences. The parts run left to right from 1248 px and top to bottom in narrower boxes.",
  layout: "sequence",
  minimum: {
    across: { w: "{sizing.situationComplicationResolution.minimum.across.w}" },
    down: { w: "{sizing.situationComplicationResolution.minimum.down.w}" },
  },
  forms: ["across", "down"],
  props: {
    situationLabel: filled("Today", "the first part's label: a plain role or its one-line message"),
    situation: text(
      "Our 40 stores earn 70% of group profit. Store sales have grown about 2% a year since 2021.",
      "the facts the audience already accepts, or up to three short points, one a line",
    ),
    complicationLabel: filled("What has changed", "the second part's label"),
    complication: text(
      "Online orders grew 38% last year, and two rivals now deliver the same day. Store visits fell 6% in the year to June.",
      "what changed or is at risk, or up to three short points, one a line",
    ),
    resolutionLabel: filled("What we propose", "the third part's label"),
    resolution: text(
      "Turn 12 city stores into delivery hubs by the end of 2027, paid for by closing our 5 weakest sites, so that same-day delivery reaches 80% of our customers.",
      "the action to take, or up to three short points, one a line",
    ),
    marker: itemOrder(),
  },
  variants: [],
  build: (props, kit, form: Form) => {
    const { marker } = props
    const parts = checked([
      { property: "situation", label: props.situationLabel, words: props.situation, lead: false },
      { property: "complication", label: props.complicationLabel, words: props.complication, lead: false },
      { property: "resolution", label: props.resolutionLabel, words: props.resolution, lead: true },
    ])
    const keys = keysOf(parts.map(({ property }) => property[0]!.toUpperCase() + property.slice(1)))
    const boxes = parts.map(({ label, words, lead }, at): Child => {
      const key = keys[at]!
      const title = { name: `Label: ${key}`, text: label.trim(), lastWords: "together" }
      const named =
        form === "across"
          ? kit.part("header", { ...title, size: "smaller" })
          : kit.part("label", { ...title, size: "subheading" })
      const said = wordsOf(kit, key, words, marker)
      return kit.part(
        "titled-box",
        { name: `Part: ${key}`, title: label, treatment: "inset", emphasis: lead ? "emphasised" : "default" },
        form === "across"
          ? {
              cell: { row: 0, col: at * 2 },
              sizing: { w: "fill", h: "fill" },
              layout: { mode: "column", gap: "{space.150}", padding: inside, align: "top-left" },
              children: [named, said],
            }
          : {
              sizing: { w: "fill", h: "hug" },
              layout: {
                mode: "grid",
                columns: [
                  { fr: "{layout.region.situationComplicationResolution.labelShare}" },
                  { fr: "{layout.region.situationComplicationResolution.textShare}" },
                ],
                rows: ["hug"],
                gap: "{gap.group}",
                padding: inside,
              },
              children: [cellOf(`Role: ${key}`, 0, named), cellOf(`Words: ${key}`, 1, said)],
            },
      )
    })
    const joins =
      form === "across"
        ? keys.slice(1).map((key, at) =>
            kit.part("arrow", {
              name: `Then: ${keys[at]!} to ${key}`,
              from: `Part: ${keys[at]!}`,
              to: `Part: ${key}`,
              ends: "clear",
            }),
          )
        : []
    return {
      type: "frame",
      name: "Situation, complication, resolution",
      props: {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        layout:
          form === "across"
            ? {
                mode: "grid",
                columns: [
                  { fr: 1 },
                  { fr: "{layout.region.situationComplicationResolution.gutterShare}" },
                  { fr: 1 },
                  { fr: "{layout.region.situationComplicationResolution.gutterShare}" },
                  { fr: 1 },
                ],
                rows: ["hug"],
                gap: 0,
                padding: noPadding,
              }
            : { mode: "column", gap: "{gap.group}", padding: noPadding, align: "top-left" },
      },
      children: [...boxes, ...joins],
    }
  },
})
