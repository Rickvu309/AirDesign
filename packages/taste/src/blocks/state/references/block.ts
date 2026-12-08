import { BlockPropertyError, keysOf, list, text, whole, counts } from "../../../block-props.js"
import { defineBlock } from "../../define-block.js"
import { columnFrame, originBox, rowFrame } from "../../../block-tree.js"

const limits = counts({ entries: 12, wrapped: 7, lines: 2, lastNumber: 99 })
const split = "Continue numbering in a references block on the next slide."

export const references = defineBlock({
  name: "references",
  need: "state",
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
      `1 to ${String(limits.entries)} citations per slide. Use up to ${String(limits.wrapped)} if any wraps. Use at most two lines per citation and keep the last citation number within ${String(limits.lastNumber)}. Shorten long locators and continue on the next slide with the next citation number in startAt`,
    ),
  },
  variants: [],
  advice: split,
  fit: ({ drawn }) => {
    const rows = drawn.children[0]?.children[1]?.children ?? []
    const lines = rows.map((row) => row.children[1]?.text?.lines.length ?? 0)
    const long = lines.findIndex((count) => count > limits.lines)
    if (long !== -1)
      throw new BlockPropertyError(
        "entries",
        `references: entry ${String(long + 1)} takes more than two lines. Use a compact locator and keep the work identifiable.`,
      )
    if (rows.length > limits.wrapped && lines.some((count) => count > 1))
      throw new BlockPropertyError("entries", `references: use up to seven entries when any wraps. ${split}`)
  },
  build: ({ entries, startAt }, kit) => {
    if (entries.length === 0) throw new BlockPropertyError("entries", "references: add at least one citation.")
    if (entries.length > limits.entries || startAt + entries.length - 1 > limits.lastNumber)
      throw new BlockPropertyError("entries", `references: use up to 12 citations numbered within 1–99. ${split}`)
    const keys = keysOf(entries)
    return columnFrame(
      "References",
      {
        box: originBox("{layout.region.references.w}", "{layout.region.references.h}"),
        sizing: { w: "fixed", h: "hug" },
      },
      [
        columnFrame(
          "Bibliography",
          { sizing: { w: "fill", h: "hug", maxW: "{sizing.references.column}" }, gap: "{space.350}" },
          [
            kit.part("label", { name: "Bibliography heading", text: "References", size: "small" }),
            columnFrame(
              "Citations",
              { sizing: { w: "fill", h: "hug" }, gap: "{gap.related}" },
              entries.map((entry, index) => {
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
              }),
            ),
          ],
        ),
      ],
    )
  },
})
