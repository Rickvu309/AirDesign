import { afterEach, expect, it, vi } from "vitest"

const flushMedia = vi.fn()
vi.mock("@airdesign/live", () => ({ flushMedia }))

afterEach(() => {
  flushMedia.mockReset()
})

it("counts each flush that the server refused a picture in, for that deck only", async () => {
  const { flushPictures, pictureRefusals, onPictureRefused } = await import("./use-media-flush")
  const heard = vi.fn()
  const stop = onPictureRefused(heard)
  flushMedia.mockResolvedValue({ ok: true, refused: 0 })
  await flushPictures("one")
  expect(pictureRefusals("one")).toBe(0)
  flushMedia.mockResolvedValue({ ok: true, refused: 2 })
  await flushPictures("one")
  expect(pictureRefusals("one")).toBe(1)
  expect(pictureRefusals("two")).toBe(0)
  expect(heard).toHaveBeenCalledTimes(1)
  stop()
  flushMedia.mockResolvedValue({ ok: false, refused: 1 })
  await flushPictures("one")
  expect(pictureRefusals("one")).toBe(2)
  expect(heard).toHaveBeenCalledTimes(1)
})
