import { blockRules, focusIn, type Item, items, text, keysOf } from "../block-props.js"
import { defineBlock } from "./define-block.js"

const slots = ["time", "lead", "purpose"] as const
type Topic = Item<"topic", (typeof slots)[number]>

const unconfirmed = "To be confirmed"
const betweenSlots = " · "
const grouping = "Group the topics into three to five sections and list the sub-topics on each section divider."

const given = (item: Topic, slot: (typeof slots)[number]) => (item[slot] ?? "").trim()
const isMeeting = (topics: readonly Topic[]) => topics.some((item) => slots.some((slot) => given(item, slot) !== ""))

const detailOf = (item: Topic, meeting: boolean) =>
  meeting ? slots.map((slot) => given(item, slot) || unconfirmed).join(betweenSlots) : ""

export const agenda = defineBlock({
  name: "agenda",
  need: "plan",
  purpose: "Say what the meeting or the deck covers.",
  guidance:
    "Name each item as the section or discussion it introduces, in the order it comes, two to seven items. For a meeting, give each item its time, who leads it and what it is for, such as Decision or Information; for a deck, leave those empty. Set focus to the topic the next section covers and repeat the agenda before each section.",
  layout: "sequence",
  minimum: blockRules({ w: 624 }),
  props: {
    items: items(
      ["topic"],
      [
        { topic: "Nordic pilot results", time: "20 min", lead: "Ana", purpose: "Information" },
        { topic: "Benelux launch and store plan", time: "25 min", lead: "Jonas", purpose: "Information" },
        { topic: "Germany entry decision", time: "30 min", lead: "Lea", purpose: "Decision" },
        { topic: "Germany hiring plan", time: "15 min", lead: "Jonas", purpose: "Discussion" },
      ],
      { min: 2, max: 7 },
      [...slots],
      grouping,
    ),
    focus: text("Germany entry decision", 'the topic the next section covers, or "" to leave every item plain'),
  },
  variants: [],
  build: ({ items: topics, focus }, kit) => {
    const lit = focusIn(
      "agenda",
      focus,
      topics.map(({ topic }) => topic),
    )
    const meeting = isMeeting(topics)
    const keys = keysOf(topics.map(({ topic }) => topic))
    return {
      type: "frame",
      name: "Agenda",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.group}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
      },
      children: topics.map((item, at) =>
        kit.part("agenda-item", {
          name: `Item: ${keys[at]!}`,
          number: at + 1,
          topic: item.topic,
          detail: detailOf(item, meeting),
          emphasis: lit === "" ? "default" : item.topic === lit ? "emphasised" : "muted",
        }),
      ),
    }
  },
})
