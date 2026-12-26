import { limits } from "@airdesign/doom"
import { expect, it } from "vitest"
import { screenshotBytes } from "./index.js"
import { readSlideScreenshots } from "./slide-screenshots-wire.js"

const key = "a".repeat(64)
const other = "b".repeat(64)
const data = "/9j/4AAQSkZJRgABAQ=="
const screenshots = {
  keys: [
    { slide: "s:256", key },
    { slide: "s:257", key: other },
  ],
  images: [{ slide: "s:256", key, type: "image/jpeg", data }],
}

it("reads the slide keys and the screenshots a tab reports", () => {
  expect(readSlideScreenshots(screenshots)).toEqual(screenshots)
  expect(readSlideScreenshots({ ...screenshots, images: [] })).toEqual({ ...screenshots, images: [] })
})

const moment = { beat: 0.5, things: [[0.1, 0.2, 0.3, 0.4], null], letters: [["K", 0, 0, 0.1, 0.2]] }

it("reads where the things and letters of a shot stand, and keeps a picture without places it cannot trust", () => {
  const [image] = screenshots.images
  const placed = (moments: unknown) => ({ ...screenshots, images: [{ ...image, moments }] })
  expect(readSlideScreenshots(placed([moment]))).toEqual(placed([moment]))
  for (const bad of [
    {},
    [{ ...moment, beat: "1" }],
    [{ ...moment, extra: 1 }],
    [{ ...moment, things: [[0, 0, 1]] }],
    [{ ...moment, things: [[0, 0, 1, Number.NaN]] }],
    [{ ...moment, letters: [["a long word", 0, 0, 1, 1]] }],
    [{ ...moment, letters: Array.from({ length: 101 }, () => ["K", 0, 0, 1, 1]) }],
    Array.from({ length: 25 }, () => moment),
  ])
    expect(readSlideScreenshots(placed(bad))).toEqual(screenshots)
})

it("refuses screenshots it cannot trust", () => {
  const image = screenshots.images[0]
  for (const bad of [
    { keys: screenshots.keys },
    {
      ...screenshots,
      keys: [
        { slide: "s:256", key },
        { slide: "s:256", key: other },
      ],
    },
    { ...screenshots, keys: [{ slide: "s:256", key: "short" }] },
    { ...screenshots, keys: [{ slide: "not a slide", key }] },
    { ...screenshots, images: [{ ...image, key: other }] },
    { ...screenshots, images: [{ ...image, slide: "s:999" }] },
    { ...screenshots, images: [{ ...image, type: "image/png" }] },
    { ...screenshots, images: [{ ...image, data: "not base64!" }] },
    { ...screenshots, images: [{ ...image, data: "A".repeat(screenshotBytes + 4) }] },
    { ...screenshots, images: [image, image] },
    {
      ...screenshots,
      keys: Array.from({ length: limits.slides + 1 }, (_, at) => ({ slide: `s:${String(300 + at)}`, key })),
    },
    { ...screenshots, extra: true },
  ])
    expect(readSlideScreenshots(bad)).toBeUndefined()
})
