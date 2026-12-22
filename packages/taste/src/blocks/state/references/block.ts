import { advise, BlockPropertyError, keysOf, list, text, whole, counts } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { type Child, columnFrame, originBox, rowFrame } from "../../../tree/index.js"

const limits = counts({ entries: 12, wrapped: 7, line: 45, characters: 90, lastNumber: 99 })
const continued = "Continue numbering in a references block on the next slide."

const citationColumn = (name: string, citations: readonly Child[]): Child =>
  columnFrame(name, { sizing: { w: "fill", h: "hug" }, gap: "{gap.related}" }, citations)

export const references = defineBlock({
  name: "references",
  evidence: ["A source passage, citations or a required notice"],
  purpose: "List the sources a deck cites in citation order.",
  guidance:
    "List works in the order they are first cited. Match the Arabic numbers used in the deck. Use a consistent citation format for each source type and give enough detail to find each work. For journal articles give authors, title, journal, date, volume and pages or article number. Start a continuation at its first citation number. Flag an unidentified work for confirmation.",
  layout: "sequence",
  minimum: { w: "{sizing.references.minimum.w}", h: "{sizing.references.minimum.h}" },
  props: {
    startAt: whole(1, limits.lastNumber),
    entries: list(
      text(""),
      [
        "Knuth DE. Literate programming.\nComput J. 1984;27(2):97-111.",
        "Hoare CAR. Quicksort.\nComput J. 1962;5(1):10-6.",
        "Tukey JW. The future of data analysis.\nAnn Math Stat. 1962;33(1):1-67.",
        "Lamport L. Paxos made simple.\nACM SIGACT News. 2001;32(4):51-58.",
        "Harel D. On visual formalisms.\nCommun ACM. 1988;31(5):514-30.",
        "Knuth DE. The complexity of songs.\nACM SIGACT News. 1977;9(2):17-24.",
        "Hoare CAR. Proof of a program: FIND.\nCommun ACM. 1971;14(1):39-45.",
      ],
      limits.lastNumber,
      `citations, 1 to ${String(limits.entries)} on a slide reading best, each about two lines. Keep the last citation number within ${String(limits.lastNumber)}. Shorten long locators and continue on the next slide with the next citation number in startAt`,
    ),
  },
  variants: [],
  advice: continued,
  build: ({ entries, startAt }, kit) => {
    if (entries.length === 0) throw new BlockPropertyError("entries", "references: add at least one citation.")
    if (startAt + entries.length - 1 > limits.lastNumber)
      throw new BlockPropertyError(
        "entries",
        `references: citations are numbered from 1 to ${String(limits.lastNumber)}, and these run to ${String(startAt + entries.length - 1)}. Lower startAt or list fewer.`,
      )
    if (entries.length > limits.entries)
      advise(
        "entries",
        "block-count",
        `${String(entries.length)} citations are more than the ${String(limits.entries)} a slide reads well with. ${continued}`,
      )
    entries.forEach((entry, at) => {
      const characters = [...entry.trim()].length
      if (characters > limits.characters)
        advise(
          `entries.${String(at)}`,
          "block-words",
          `entry ${String(at + 1)} has ${String(characters)} characters, and one reads best at ${String(limits.characters)} or fewer, about two lines. Use a compact locator and keep the work identifiable.`,
        )
    })
    const keys = keysOf(entries)
    const heading = kit.part("label", { name: "Bibliography heading", text: "References", size: "small" })
    const citations = entries.map((entry, index) => {
      const number = startAt + index
      const key = keys[index]!
      return rowFrame(`Citation: ${key}`, { sizing: { w: "fill", h: "hug" } }, [
        kit.part(
          "marker-number",
          { name: `Citation number: ${key}`, number, emphasis: "muted", treatment: "citation" },
          {
            box: originBox("{sizing.references.indent}", 0),
            sizing: { w: "fixed", h: "hug" },
          },
        ),
        kit.part("list-item", {
          name: `Citation text: ${key}`,
          presentation: "plain",
          size: "note",
          text: entry.trim() === "" ? "Citation to confirm" : entry,
        }),
      ])
    })
    const wraps = entries.some((entry) => entry.includes("\n") || [...entry.trim()].length > limits.line)
    const split = citations.length > (wraps ? limits.wrapped : limits.entries)
    const half = Math.ceil(citations.length / 2)
    return columnFrame(
      "References",
      {
        box: originBox("{layout.region.references.w}", "{layout.region.references.h}"),
        sizing: { w: "fixed", h: "hug" },
      },
      [
        columnFrame(
          "Bibliography",
          {
            sizing: { w: "fill", h: "hug", ...(split ? {} : { maxW: "{sizing.references.column}" as const }) },
            gap: "{space.350}",
          },
          [
            heading,
            ...(split
              ? [
                  rowFrame("Columns", { sizing: { w: "fill", h: "hug" }, gap: "{gap.section}" }, [
                    citationColumn("Citations", citations.slice(0, half)),
                    citationColumn("Later citations", citations.slice(half)),
                  ]),
                ]
              : [citationColumn("Citations", citations)]),
          ],
        ),
      ],
    )
  },
})
