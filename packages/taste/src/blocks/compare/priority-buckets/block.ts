import {
  advise,
  itemOrder,
  type ListMarker,
  BlockPropertyError,
  filled,
  gridMost,
  keysOf,
  list,
  counts,
} from "../../../tree/index.js"
import { type Child, noPadding, originBox, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ mostPerBucket: 8 })
const stacked = (gap: `{${string}}`) => ({ mode: "column", gap, padding: noPadding, align: "top-left" }) as const
const quoted = (said: string) => JSON.stringify(said)

const buckets = [
  { prop: "must", title: "Must have" },
  { prop: "should", title: "Should have" },
  { prop: "could", title: "Could have" },
  { prop: "wont", title: "Won’t have" },
] as const

const itemsList = (fallback: readonly string[], meaning: string) =>
  list(filled(""), fallback, gridMost.rows, `a list of ${meaning}, up to ${String(rules.mostPerBucket)} reading best`)

function bucketOf(kit: Kit, title: string, said: readonly string[], prop: string, marker: ListMarker): Child {
  const keys = keysOf(said)
  const content: readonly Child[] =
    said.length === 0
      ? [kit.part("note", { name: "Empty", text: "None", emphasis: "muted" })]
      : said.map((words, at) =>
          kit.part("list-item", { name: `Item: ${keys[at]!}`, text: words, size: "small", marker, startAt: at + 1 }),
        )
  return kit.part(
    "titled-box",
    { name: `Bucket: ${prop}`, title, emphasis: prop === "must" ? "emphasised" : "default" },
    {
      sizing: { w: "fill", h: "fill" },
      children: [
        {
          type: "frame",
          name: "Items",
          props: { sizing: { w: "fill", h: "hug" }, layout: stacked("{space.100}") },
          children: content,
        },
      ],
    },
  )
}

export const priorityBuckets = defineBlock({
  name: "priority-buckets",
  evidence: ["Actions, owners or scope priorities"],
  purpose: "Sort one scope into Must, Should, Could and Won't have.",
  guidance:
    "Every item of one release or period goes in exactly one bucket: must for what the release is not worth shipping without, should for what hurts to leave out, could for what goes first when time runs short, and wont for what is out of scope this time. Name the release or period the priorities hold for in scope, which the block writes above the buckets. An empty bucket reads None. Keep everything out of Must that the release can ship without; a scope that is all Must ranks nothing. List an item whose priority is not agreed yet in undecided, never in a bucket. Up to eight items a bucket; for work sorted by time horizon use now next later, for work by state use kanban.",
  layout: "grid",
  minimum: { w: "{sizing.priorityBuckets.minimum.w}" },
  props: {
    scope: filled(
      "Priorities for the first release of online booking",
      "the release or period the priorities hold for",
    ),
    must: itemsList(["Online booking", "Card payments", "Email receipts"], "items the release must have"),
    should: itemsList(["Text reminders", "Staff calendar sync"], "items the release should have"),
    could: itemsList(["Gift vouchers", "Loyalty points"], "items the release could have"),
    wont: itemsList(["Mobile app", "Pricing in euros"], "items out of scope this time"),
    undecided: itemsList([], "items whose priority is not agreed yet, listed under the buckets"),
    marker: itemOrder(),
  },
  variants: [],
  build: ({ scope, undecided, marker, ...given }, kit) => {
    const placed = buckets.flatMap(({ prop, title }) => given[prop].map((item) => ({ item: item.trim(), prop, title })))
    const twice = placed.find(({ item }, at) => placed.findIndex((other) => other.item === item) !== at)
    if (twice !== undefined) {
      const { title } = placed.find(({ item }) => item === twice.item)!
      const where = title === twice.title ? `twice in ${title}` : `in ${title} and in ${twice.title}`
      throw new BlockPropertyError(
        twice.prop,
        `priority-buckets: ${quoted(twice.item)} is ${where}. Put each item in exactly one bucket.`,
      )
    }
    if (placed.length === 0)
      throw new BlockPropertyError("must", "priority-buckets: give at least one item in a bucket.")
    if (given.must.length > 0 && given.should.length === 0 && given.could.length === 0)
      advise(
        "must",
        "block-form",
        "every item in scope is a Must have, so the buckets rank nothing. Break the items down, or move the ones the release can ship without to should and could.",
      )
    for (const [prop, said] of [
      ...buckets.map(({ prop }) => [prop, given[prop]] as const),
      ["undecided", undecided] as const,
    ])
      if (said.length > rules.mostPerBucket)
        advise(
          prop,
          "block-count",
          `${String(said.length)} items are more than the ${String(rules.mostPerBucket)} a bucket reads well with. Group them into named themes, or move the detail to a backup slide.`,
        )
    const pending = undecided.map((item) => item.trim())
    const stray = pending.find((item) => placed.some((each) => each.item === item))
    if (stray !== undefined)
      throw new BlockPropertyError(
        "undecided",
        `priority-buckets: ${quoted(stray)} is undecided and in a bucket. An item without an agreed priority stays out of the buckets.`,
      )
    return {
      type: "frame",
      name: "Priority buckets",
      props: {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        layout: stacked("{gap.group}"),
      },
      children: [
        kit.part("label", { name: "Scope", text: scope, size: "small", emphasis: "muted" }),
        rowFrame(
          "Buckets",
          { sizing: { w: "fill", h: "hug" }, gap: "{gap.group}" },
          buckets.map(({ prop, title }) => bucketOf(kit, title, given[prop], prop, marker)),
        ),
        ...(pending.length === 0
          ? []
          : [
              kit.part("note", {
                name: "Undecided",
                text: `To be prioritised: ${pending.join(", ")}`,
                emphasis: "muted",
              }),
            ]),
      ],
    }
  },
  advice: "Group the fullest bucket's items into named themes, or move the detail to a backup slide.",
})
