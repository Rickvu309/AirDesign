import { BlockPropertyError, filled, focusIn, type Emphasis, type Item, items, text, keysOf } from "../block-props.js"
import { type Child, columnFrame, gridFrame, originBox, rowFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"

const slots = ["time", "lead", "purpose"] as const
type Topic = Item<"topic", (typeof slots)[number]>

const unconfirmed = "To be confirmed"
const betweenSlots = " · "
const grouping = "Group the topics into three to five sections and list the sub-topics on each section divider."
const topicLine = filled("")
const detailText = text("")

const given = (item: Topic, slot: (typeof slots)[number]) => (item[slot] ?? "").trim()
const isMeeting = (topics: readonly Topic[]) => topics.some((item) => slots.some((slot) => given(item, slot) !== ""))

function agendaItem(
  kit: Kit,
  {
    name,
    number,
    topic,
    detail,
    time,
    emphasis,
    last,
  }: {
    name: string
    number: number
    topic: string
    detail: string
    time: string
    emphasis: Emphasis
    last: boolean
  },
): Child {
  if (!topicLine.accepts(topic)) throw new BlockPropertyError("topic", `agenda-item: topic must be ${topicLine.type}`)
  if (!detailText.accepts(detail))
    throw new BlockPropertyError("detail", `agenda-item: detail must be ${detailText.type}`)
  const words = columnFrame("Words", { sizing: { w: "fill", h: "hug" } }, [
    kit.part("label", { name: "Topic", text: topic, emphasis }),
    ...(detail === "" ? [] : [kit.part("label", { name: "Detail", text: detail, size: "caption", emphasis: "muted" })]),
  ])
  const contents = rowFrame(
    name,
    {
      sizing: { w: "fill", h: "hug" },
      gap: "{part.agenda-item.gap}",
      padding: { t: "{space.125}", b: last ? 0 : "{space.125}", l: 0, r: 0 },
    },
    [
      kit.part("marker-number", { name: "Number", number, emphasis }),
      time === ""
        ? words
        : gridFrame(
            "Meeting details",
            {
              sizing: { w: "fill", h: "hug" },
              columns: [{ fr: "{layout.region.agenda.topicShare}" }, { fr: 1 }],
              rows: ["hug"],
              gap: "{space.300}",
            },
            [words, kit.part("label", { name: "Time", text: time, size: "small", align: "right", emphasis })],
          ),
    ],
  )
  return last ? contents : kit.part("row", { name }, { ...contents.props, children: contents.children })
}

export const agenda = defineBlock({
  name: "agenda",
  need: "plan",
  purpose: "Say what the meeting or the deck covers.",
  guidance:
    "Name each item as the section or discussion it introduces, in the order it comes, two to seven items. For a meeting, give each item its time, who leads it and what it is for, such as Decision or Information; for a deck, leave those empty. Set focus to the topic the next section covers and repeat the agenda before each section.",
  layout: "sequence",
  minimum: { w: "{sizing.agenda.minimum.w}" },
  fitWidth: true,
  props: {
    title: text("Agenda", 'the agenda heading, or "" to omit it'),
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
  build: ({ title, items: topics, focus }, kit, _form, width) => {
    const lit = focusIn(
      "agenda",
      focus,
      topics.map(({ topic }) => topic),
    )
    const meeting = isMeeting(topics)
    const timeColumn = meeting && (width ?? Infinity) >= kit.number("{layout.region.agenda.timeColumn.minW}")
    const fields = meeting ? (timeColumn ? slots.slice(1) : slots) : []
    const keys = keysOf(topics.map(({ topic }) => topic))
    return columnFrame("Agenda", { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" } }, [
      ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title.trim(), size: "regular" })]),
      ...topics.map((item, at) =>
        agendaItem(kit, {
          name: `Item: ${keys[at]!}`,
          number: at + 1,
          topic: item.topic,
          detail: fields.map((slot) => given(item, slot) || unconfirmed).join(betweenSlots),
          time: timeColumn ? given(item, "time") || unconfirmed : "",
          emphasis: lit === "" ? "default" : item.topic === lit ? "emphasised" : "muted",
          last: at === topics.length - 1,
        }),
      ),
    ])
  },
})
