import { advise, BlockPropertyError, filled, items, keysOf, text, counts } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { sourceLine } from "../../../families/charts/index.js"
import { none } from "../../../families/tables/index.js"
import { columnFrame, originBox } from "../../../tree/index.js"

const limit = counts({ speakers: 2, fewest: 2, short: 6, characters: 42, listed: 16 })
const split = "Use a transcript slide or continue the exchange in another conversation block."
const refuse = (note: string): never => {
  throw new BlockPropertyError("turns", `conversation: ${note} ${split}`)
}

export const conversation = defineBlock({
  name: "conversation",
  evidence: ["A conversation in speaking order"],
  purpose: "Show a short exchange in the order people spoke.",
  guidance:
    "Give two speakers and two to six turns. Use four turns at most if a message takes two lines. Name the speaker on every turn. Give each turn a short key if it needs to retain hand edits when its words change. Name a key (or its exact words if no key) in focus to outline the turn. Use note for transcriber descriptions, omissions and redactions. State whether the exchange is illustrative or identify its source.",
  layout: "sequence",
  minimum: { w: "{sizing.conversation.minimum.w}", h: "{sizing.conversation.minimum.h}" },
  props: {
    title: filled("Bay changes come by phone"),
    source: text("", 'the source of the exchange, Illustrative when it is made up, or "" when the material names none'),
    turns: items(
      ["speaker", "words"],
      [
        { speaker: "Driver", words: "Bay 4 is occupied.\nWhere do I go?", key: "arrival" },
        {
          speaker: "Dispatch",
          words: "Bay 7. Your booking\nstill shows bay 4.",
          key: "change",
          note: "Checks the slot board",
        },
        { speaker: "Dispatch", words: "Take the east ramp.\nI’ll tell the crew.", key: "directions" },
        { speaker: "Driver", words: "On my way.\nCan you fix this?", key: "confirmation" },
      ],
      { min: 0, max: limit.listed },
      ["key", "note"],
      split,
    ),
    focus: text("change", "a turn key, its exact words if it has no key, or empty"),
  },
  variants: [],
  build: ({ title, source, turns, focus }, kit) => {
    if (turns.length === 0) refuse("Give the turns people spoke.")
    if (turns.length < limit.fewest)
      advise("turns", "block-count", "one turn is not an exchange. Give two or more, or use a customer quote.")
    if (turns.length > limit.short)
      advise(
        "turns",
        "block-count",
        `${String(turns.length)} turns are more than the ${String(limit.short)} an exchange reads well with. Keep those the point needs, or continue in another conversation block.`,
      )
    const unnamed = turns.findIndex(({ speaker }) => speaker.trim() === "")
    if (unnamed >= 0)
      refuse(
        `Name the speaker of turn ${String(unnamed + 1)}, or write a redaction marker such as [Caller] when the source withholds it.`,
      )
    const speakers = turns.map(({ speaker }) => speaker.trim())
    const voices = new Set(speakers).size
    if (voices > limit.speakers)
      advise(
        "turns",
        "block-form",
        `${String(voices)} speakers share two sides, so the exchange is harder to follow. Keep it to ${String(limit.speakers)}, or use a transcript slide.`,
      )
    if (turns.some(({ words }) => words.trim() === "")) refuse("Give each turn its spoken words or a redaction marker.")
    for (const [at, { words }] of turns.entries()) {
      const said = [...words.trim()].length
      if (said > limit.characters)
        advise(
          `turns.${String(at)}.words`,
          "block-words",
          `turn ${String(at + 1)} has ${String(said)} characters, and one reads best at ${String(limit.characters)} or fewer, about two lines. Cut it to what the point needs, or use a transcript slide.`,
        )
    }
    const identifiers = turns.map(({ words, key }) => key?.trim() || words.trim())
    const keys = keysOf(identifiers)
    const focused = identifiers.indexOf(focus.trim())
    return columnFrame(
      "Conversation",
      {
        box: originBox("{layout.region.conversation.w}", "{layout.region.conversation.h}"),
        sizing: { w: "fixed", h: "hug" },
        gap: "{space.150}",
        padding: none,
      },
      [
        columnFrame(
          "Lead",
          { sizing: { w: "fill", h: "hug", maxW: "{layout.region.transcript.w}" }, gap: "{space.100}", padding: none },
          [
            kit.part("header", { name: "Title", text: title, size: "small", lastWords: "together" }),
            ...sourceLine(kit, source),
          ],
        ),
        columnFrame(
          "Transcript",
          { sizing: { w: "fill", h: "hug", maxW: "{layout.region.transcript.w}" }, gap: "{space.100}", padding: none },
          turns.map(({ words, note }, at) =>
            columnFrame(
              `Position: ${keys[at]!}`,
              {
                sizing: { w: "fill", h: "hug" },
                padding: none,
                align: speakers[at] === speakers[0] ? "top-left" : "top-right",
              },
              [
                kit.part(
                  "card",
                  { name: `Turn: ${keys[at]!}`, corners: "round", emphasis: at === focused ? "emphasised" : "default" },
                  {
                    sizing: { w: "fill", h: "hug", maxW: "{layout.region.turn.w}" },
                    layout: {
                      mode: "column",
                      gap: 0,
                      padding: { t: "{space.050}", b: "{space.050}", l: "{space.250}", r: "{space.250}" },
                      align: "top-left",
                    },
                    children: [
                      kit.part("label", { name: "Speaker", text: `**${speakers[at]!}**`, size: "caption" }),
                      kit.part("label", { name: "Speech", text: words.trim(), size: "minor" }),
                      ...(note?.trim()
                        ? [
                            kit.part("label", {
                              name: "Transcriber note",
                              text: `((${note.trim()}))`,
                              size: "caption",
                              emphasis: at === focused ? "default" : "muted",
                            }),
                          ]
                        : []),
                    ],
                  },
                ),
              ],
            ),
          ),
        ),
      ],
    )
  },
  advice: split,
})
