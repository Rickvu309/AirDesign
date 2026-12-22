import { expect, it } from "vitest"
import { blockOf } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

type Entry = Readonly<Record<string, string>>
const listOf = (field: "elements" | "links") => blockOf("streaming-pipeline")!.props[field]!.default as readonly Entry[]
const [elements, links] = [listOf("elements"), listOf("links")]
const given = { elements, links, key: "session_id", retention: "7 days" }
const window = "5-minute event time by session_id"
const topicOf = (count: number) => {
  const each = Array.from({ length: count }, (_, at) => String(at + 1))
  const [producer, partition, member] = ["Producer", "Partition", "Consumer"].map(
    (type) => elements.find((part) => part.type!.includes(type)) ?? elements[0]!,
  )
  return {
    ...given,
    window,
    elements: [
      producer!,
      ...each.map((at) => ({ ...partition!, name: `part-${at}` })),
      ...each.map((at) => ({ ...member!, name: `member-${at}`, layer: "Group", type: "Member" })),
    ],
    links: [
      { from: producer!.name, to: partition!.layer, says: "Sends events", over: "Kafka" },
      ...each.map((at) => ({ from: `part-${at}`, to: `member-${at}`, says: "Reads events", over: "poll" })),
    ],
  }
}

it("draws a loose policy with notes, and refuses too many partitions in px", () => {
  expect(notedDraw("streaming-pipeline", {}).notes).toEqual([])
  for (const [props, field, code, note] of [
    [topicOf(1), "elements", "block-form", "1 partition is fewer"],
    [{ ...given, window: "5-minute event time" }, "window", "block-form", "record key session_id"],
    [{ ...given, window: "5 minutes by session_id" }, "window", "block-form", "time basis"],
    [{ ...given, checkpoint: "Every minute", window }, "checkpoint", "block-form", "state and the offsets"],
  ] as const) {
    const drawn = notedDraw("streaming-pipeline", props)
    expect(drawn, note).toMatchObject({ refused: undefined, problems: [] })
    expect(drawn.notes).toContainEqual({ field, code, note: expect.stringContaining(note) })
  }
  expect(notedDraw("streaming-pipeline", { ...given, window, links: links.slice(1) }).refused).toMatch(
    /link the producer/,
  )
  const six = notedDraw("streaming-pipeline", topicOf(6))
  expect(six.notes).toContainEqual(
    expect.objectContaining({ code: "block-count", note: expect.stringContaining("6 partitions") }),
  )
  expect(six.refused).toMatch(/^elements: .*\d+ px more height/)
})
