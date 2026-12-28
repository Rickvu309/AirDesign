import { describe, expect, it } from "vitest"
import { sharedOut } from "./lengths"
import { secondsApart } from "./seconds-apart"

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
