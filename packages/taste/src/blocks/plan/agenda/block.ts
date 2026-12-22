import {
  advise,
  BlockPropertyError,
  counts,
  filled,
  focusIn,
  type Emphasis,
  type Item,
  items,
  text,
  keysOf,
} from "../../../tree/index.js"
import { type LayoutFrame, columnFrame, originBox, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { plainAccent } from "../../../families/labels/index.js"

const slots = ["time", "lead", "purpose"] as const
type Topic = Item<"topic", (typeof slots)[number]>

const agendaRules = counts({ fewest: 2, most: 7, listed: 12 })
const betweenSlots = ", "
const grouping = "Group the topics into three to five sections and list the sub-topics on each section divider."
const topicLine = filled("")
const detailText = text("")

const given = (item: Topic, slot: (typeof slots)[number]) => (item[slot] ?? "").trim()
const isMeeting = (topics: readonly Topic[]) => topics.some((item) => slots.some((slot) => given(item, slot) !== ""))

const detailOf = (item: Topic, meeting: boolean) =>
  meeting
    ? slots
        .map((slot) => given(item, slot))
        .filter((said) => said !== "")
        .join(betweenSlots)
    : ""

function agendaItem(
  kit: Kit,
  {
    name,
    number,
    topic,
    detail,
    emphasis,
  }: {
    name: string
    number: number
    topic: string
    detail: string
    emphasis: Emphasis
  },
): LayoutFrame {
  if (!topicLine.accepts(topic)) throw new BlockPropertyError("topic", `agenda-item: topic must be ${topicLine.type}`)
  if (!detailText.accepts(detail))
    throw new BlockPropertyError("detail", `agenda-item: detail must be ${detailText.type}`)
  return rowFrame(name, { sizing: { w: "fill", h: "hug" }, gap: "{part.agenda-item.gap}" }, [
    kit.part("marker-number", { name: "Number", number, emphasis }),
    columnFrame("Words", { sizing: { w: "fill", h: "hug" } }, [
      emphasis === "emphasised"
        ? plainAccent(kit.part("label", { name: "Topic", text: topic, emphasis }), topic)
        : kit.part("label", { name: "Topic", text: topic, emphasis }),
      ...(detail.trim() === ""
        ? []
        : [kit.part("label", { name: "Detail", text: detail, size: "caption", emphasis: "muted" })]),
    ]),
  ])
}

export const agenda = defineBlock({
  name: "agenda",
  evidence: ["Meeting topics, timing or questions"],
  purpose: "Say what the meeting or the deck covers.",
  guidance:
    "Name each item as the section or discussion it introduces, in the order it comes, two to seven items. For a meeting, give each item its time, who leads it and what it is for, such as Decision or Information, and leave one empty while it is not known; for a deck, leave those empty. Set focus to the topic the next section covers and repeat the agenda before each section.",
  layout: "sequence",
  minimum: { w: "{sizing.agenda.minimum.w}" },
  props: {
    items: items(
      ["topic"],
      [
        { topic: "Nordic pilot results", time: "20 min", lead: "Ana", purpose: "Information" },
        { topic: "Benelux launch and store plan", time: "25 min", lead: "Jonas", purpose: "Information" },
        { topic: "Germany entry decision", time: "30 min", lead: "Lea", purpose: "Decision" },
        { topic: "Germany hiring plan", time: "15 min", lead: "Jonas", purpose: "Discussion" },
      ],
      { min: 1, max: agendaRules.listed },
      [...slots],
      grouping,
    ),
    focus: text("Germany entry decision", 'the topic the next section covers, or "" to leave every item plain'),
  },
  variants: [],
  build: ({ items: topics, focus }, kit) => {
    if (topics.length < agendaRules.fewest)
      advise(
        "items",
        "block-count",
        "One item is a topic, not an agenda. Add the other items, or name it in the title.",
      )
    if (topics.length > agendaRules.most)
      advise(
        "items",
        "block-count",
        `${String(topics.length)} items are more than the ${String(agendaRules.most)} an agenda reads well with. ${grouping}`,
      )
    const lit = focusIn(
      "agenda",
      focus,
      topics.map(({ topic }) => topic),
    )
    const meeting = isMeeting(topics)
    const keys = keysOf(topics.map(({ topic }) => topic))
    return columnFrame(
      "Agenda",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.group}" },
      topics.map((item, at) =>
        agendaItem(kit, {
          name: `Item: ${keys[at]!}`,
          number: at + 1,
          topic: item.topic,
          detail: detailOf(item, meeting),
          emphasis: lit === "" ? "default" : item.topic === lit ? "emphasised" : "muted",
        }),
      ),
    )
  },
})
