import { advise, filled, text, counts } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { columnFrame, noPadding, originBox } from "../../../tree/index.js"

const rules = counts({ words: 42 })
const sentence = /^["'“‘«]?\p{Lu}[\s\S]*[.!]["'”’»]?$/u
const opening = /^["'“‘«]/u
const sourcePrefix = /^sources?:\s*/iu

const wordsIn = (said: string) => said.split(/\s+/).filter((word) => word !== "").length

export const definition = defineBlock({
  name: "definition",
  evidence: ["Terms to introduce or a question that checks understanding"],
  purpose: "Introduce a word the deck relies on.",
  guidance:
    'Give the term, its parts spelled out when it is an acronym, and its meaning in one or two plain sentences of about forty words or fewer that say what kind of thing it is and what sets it apart, without repeating the term. Quote a borrowed meaning word for word and name its source; leave source "" for your own working definition, which the block marks as one. For many terms use a glossary.',
  layout: "sequence",
  minimum: {
    "side-by-side": { w: "{sizing.definition.sideBySide.minimum.w}" },
    stacked: { w: "{sizing.definition.minimum.w}" },
  },
  props: {
    term: filled("NRR", "the term"),
    spelled: text("Net revenue retention", 'the acronym\'s parts spelled out, or ""'),
    meaning: filled(
      "It measures how much of last year’s recurring revenue the same customers still pay a year later, after upgrades, downgrades and cancellations. Above 100%, the base grows with no new customers.",
      "one or two complete sentences",
    ),
    source: text(
      "",
      'the outside body, standard or author the meaning is quoted from, or "" for your own working definition',
    ),
  },
  variants: [],
  forms: ["side-by-side", "stacked"],
  build: ({ term, spelled, meaning, source }, kit, form) => {
    const said = meaning.trim()
    if (!sentence.test(said))
      advise(
        "meaning",
        "block-form",
        "the meaning is not a complete sentence. Write one or two, starting with a capital and ending with a full stop.",
      )
    if (wordsIn(said) > rules.words)
      advise(
        "meaning",
        "block-words",
        `the meaning has ${String(wordsIn(said))} words, and a definition reads best at about 40 or fewer. Keep what kind of thing it is and what sets it apart, and move examples to the presenter notes or the next slide.`,
      )
    const borrowed = source.trim().replace(sourcePrefix, "")
    const working = () =>
      kit.part("label", { name: "Working", text: "Our working definition", size: "caption", emphasis: "muted" })
    if (form === "stacked")
      return columnFrame(
        "Definition",
        { box: originBox("{layout.region.reading.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{space.200}" },
        [
          kit.part("definition", { name: "Defined", term, spelled, meaning: said, source }),
          ...(borrowed === "" ? [working()] : []),
        ],
      )
    const quoted = borrowed === "" || opening.test(said) ? said : `“${said}”`
    return kit.part(
      "card",
      { name: "Definition" },
      {
        box: originBox("{layout.region.definition.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        layout: {
          mode: "grid",
          columns: [{ fr: "{layout.region.definition.termShare}" }, { fr: "{layout.region.definition.meaningShare}" }],
          rows: ["hug"],
          gap: "{space.500}",
          padding: { t: "{space.500}", b: "{space.500}", l: "{space.500}", r: "{space.500}" },
        },
        children: [
          columnFrame(
            "Defined title",
            { cell: { row: 0, col: 0 }, sizing: { w: "fill", h: "hug" }, gap: "{space.050}" },
            [
              kit.part("header", { name: "Defined term", text: term.trim(), lastWords: "together" }),
              ...(spelled.trim() === ""
                ? []
                : [kit.part("caption", { name: "Defined spelled", text: spelled.trim() })]),
            ],
          ),
          columnFrame(
            "Meaning",
            {
              cell: { row: 0, col: 1 },
              sizing: { w: "fill", h: "hug" },
              gap: "{space.200}",
              padding: { ...noPadding, t: "{space.150}" },
            },
            [
              kit.part("label", { name: "Defined meaning", text: quoted, size: "body2" }),
              borrowed === "" ? working() : kit.part("source-line", { name: "Defined source", text: borrowed }),
            ],
          ),
        ],
      },
    )
  },
})
