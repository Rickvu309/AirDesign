import type { ShotTimes } from "@airdesign/film/layers"
import { describe, expect, it } from "vitest"
import { happeningsIn } from "./happenings"
import { sharedOut } from "./lengths"
import { secondsApart } from "./seconds-apart"

type Moment = ShotTimes["moments"][number]
const moment = (kind: Moment["kind"], at: number, name: string, weight = 1): Moment => ({
  ...{ at, seen: at + 1, kind, name, weight },
})
const at = (beat: number) => beat * 50

describe("the words under a shot", () => {
  it("shows the ones that matter most where there is room, in the order they happen", () => {
    const all = [
      moment("moves", 0, "Tree"),
      moment("pressed", 0.5, "Save", 9),
      moment("comes", 4, "List", 3),
      moment("moves", 4.5, "Row"),
    ]
    expect(happeningsIn(all, 400, at).map(({ words }) => words)).toEqual([
      "Tree moves",
      "Save pressed",
      "List comes in",
    ])
    expect(happeningsIn(all, 240, at).map(({ words }) => words)).toEqual(["Save pressed", "List comes in"])
    expect(happeningsIn(all, 40, at)).toEqual([])
    const more = [...all, moment("comes", 14, "Card", 2), moment("comes", 20, "Total", 0.5)]
    expect(happeningsIn(more, 1400, at).map(({ words }) => words)).toEqual([
      "Save pressed",
      "List comes in",
      "Card comes in",
    ])
  })

  it("quotes short words, takes Aira's letter off a name, and says nothing about a thing without either", () => {
    const quoted = { ...moment("counts", 0, "Hours"), said: "8  hours" }
    const long = { ...moment("comes", 3, "Headline B"), said: "Know where the shade falls before you plant" }
    const { name: _, ...nameless } = moment("moves", 7, "")
    expect(happeningsIn([quoted, long, nameless], 900, at).map(({ words }) => words)).toEqual([
      "“8 hours” counts",
      "Headline comes in",
    ])
  })
})

it("gives letters that are twice as wide twice the room, and never lets words leave their shot", () => {
  const [wide] = happeningsIn([moment("moves", 0, "新しいカード")], 120, at)
  expect(wide!.left + wide!.long).toBeLessThanOrEqual(120)
  expect(happeningsIn([moment("moves", 0, "新しいカード")], 90, at)).toEqual([])
})

it("names the camera only when nothing else happens", () => {
  const [nearer, list] = [moment("closer", 0, "Menu", 0), moment("comes", 6, "List", 0.4)]
  expect(happeningsIn([nearer, list], 900, at).map(({ words }) => words)).toEqual(["List comes in"])
  expect(happeningsIn([nearer], 900, at).map(({ words }) => words)).toEqual(["Closer on Menu"])
})

describe("one length for the whole video", () => {
  const rooms = [
    { beats: 6, made: 6, still: 2, least: 3 },
    { beats: 8, made: 8, still: 0, least: 6 },
  ]
  const total = (all: readonly number[]) => all.reduce((sum, each) => sum + each, 0)

  it("takes the still moments of every shot before it makes anything faster", () => {
    expect(sharedOut(rooms, 12)).toEqual([4, 8])
    expect(sharedOut(rooms, 9)).toEqual([3, 6])
  })

  it("lands on the length that was asked for, in half beats, and never under a shot's limit", () => {
    for (let wanted = 9; wanted <= 21; wanted += 0.5) {
      const lengths = sharedOut(rooms, wanted)
      expect(total(lengths)).toBe(wanted)
      expect(lengths.every((each, index) => Number.isInteger(each * 2) && each >= rooms[index]!.least)).toBe(true)
    }
  })
})

it("goes back over the lengths the shots were made with, in both directions", () => {
  const short = [
    { beats: 5, made: 8, still: 0, least: 5 },
    { beats: 2.5, made: 8, still: 0, least: 2.5 },
    { beats: 4, made: 4, still: 1, least: 2 },
  ]
  expect(sharedOut(short, 20)).toEqual([8, 8, 4])
  expect(sharedOut(short, 15)[2]).toBe(4)
  const long = short.map((room) => ({ ...room, beats: room.made * 1.5, still: 5, least: 2 }))
  expect(sharedOut(long, 20)).toEqual([8, 8, 4])
  expect(sharedOut(short, 40)).toEqual([16, 16, 8])
})

it("never cuts a shot that is already longer than others may get", () => {
  expect(sharedOut([{ beats: 100, made: 100, still: 20, least: 72.5 }], 95)).toEqual([95])
  expect(
    sharedOut(
      [
        { beats: 60, made: 60, still: 0, least: 60 },
        { beats: 10, made: 10, still: 0, least: 10 },
      ],
      80,
    ),
  ).toEqual([64, 16])
  expect(sharedOut([{ beats: 100, made: 100, still: 0, least: 100 }], 150)).toEqual([100])
})

it("numbers fewer seconds when they are narrow", () => {
  expect([88, 28, 6, 0.1].map(secondsApart)).toEqual([1, 2, 10, 600])
})
