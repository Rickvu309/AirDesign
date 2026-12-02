import { BlockPropertyError, filled, items, keysOf, text, counts } from "../block-props.js"
import { defineBlock, type Laid } from "./define-block.js"
import { none } from "./table.js"

const limit = counts({ speakers: 2, fewest: 2, short: 6, wrapped: 4, lines: 2, listed: 16 })
const split = "Use a transcript slide or continue the exchange in another conversation block."
const refuse = (note: string): never => {
  throw new BlockPropertyError("turns", `conversation: ${note} ${split}`)
}

function fitTurns({ drawn }: Laid) {
  const turns = drawn.children[1]?.children ?? []
  const lengths = turns.map(({ children }) => children[0]?.children[1]?.text?.lines.length ?? 0)
  if (lengths.some((lines) => lines > limit.lines)) refuse("A turn can take up to two lines.")
  if (turns.length > limit.wrapped && lengths.some((lines) => lines > 1))
    refuse("Keep to four turns when a message needs two lines.")
}

export const conversation = defineBlock({
  name: "conversation",
  need: "show",
  purpose: "Show a short exchange in the order people spoke.",
  guidance:
    "Give two speakers and two to six turns. Use four turns at most if a message takes two lines. Name the speaker on every turn. Give each turn a short key if it needs to retain hand edits when its words change. Name a key (or its exact words if no key) in focus to outline the turn. Use note for transcriber descriptions, omissions and redactions. State whether the exchange is illustrative or identify its source.",
  layout: "sequence",
  minimum: { w: "{sizing.conversation.minimum.w}", h: "{sizing.conversation.minimum.h}" },
  props: {
    title: filled("Bay changes come by phone"),
    source: filled("Illustrative dispatch call"),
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
  fit: fitTurns,
  build: ({ title, source, turns, focus }, kit) => {
    if (turns.length < limit.fewest || turns.length > limit.short) refuse("Show two to six turns.")
    const speakers = turns.map(({ speaker }) => speaker.trim() || "Speaker unknown")
    if (new Set(speakers).size > limit.speakers) refuse("Show up to two speakers.")
    if (turns.some(({ words }) => words.trim() === "")) refuse("Give each turn its spoken words or a redaction marker.")
    const identifiers = turns.map(({ words, key }) => key?.trim() || words.trim())
    const keys = keysOf(identifiers)
    const focused = identifiers.indexOf(focus.trim())
    return {
      type: "frame",
      name: "Conversation",
      props: {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.conversation.w}",
          h: "{layout.region.conversation.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{space.150}", padding: none, align: "top-left" },
      },
      children: [
        {
          type: "frame",
          name: "Lead",
          props: {
            sizing: { w: "fill", h: "hug", maxW: "{layout.region.transcript.w}" },
            layout: { mode: "column", gap: "{space.100}", padding: none, align: "top-left" },
          },
          children: [
            kit.part("header", { name: "Title", text: title, size: "small", lastWords: "together" }),
            kit.part("label", { name: "Source", text: source, size: "caption", emphasis: "muted" }),
          ],
        },
        {
          type: "frame",
          name: "Transcript",
          props: {
            sizing: { w: "fill", h: "hug", maxW: "{layout.region.transcript.w}" },
            layout: { mode: "column", gap: "{space.100}", padding: none, align: "top-left" },
          },
          children: turns.map(({ words, note }, at) => ({
            type: "frame",
            name: `Position: ${keys[at]!}`,
            props: {
              sizing: { w: "fill", h: "hug" },
              layout: {
                mode: "column",
                gap: 0,
                padding: none,
                align: speakers[at] === speakers[0] ? "top-left" : "top-right",
              },
            },
            children: [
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
                            emphasis: "muted",
                          }),
                        ]
                      : []),
                  ],
                },
              ),
            ],
          })),
        },
      ],
    }
  },
  advice: split,
})
